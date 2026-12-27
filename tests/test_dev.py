"""Dev mode in Python: picks, queue and the agents' command. Every name and text here is invented."""
import base64
import contextlib
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from ant_farm import __main__ as window
from ant_farm import dev, dev_control

ROOT = Path(__file__).resolve().parents[1]
HOSTILE = '");alert(1)//</script>\u2028\' `${1}` \\'
CODE = {"branch": "feat/door", "commit": "abc1234", "changed": False, "built": None, "problem": None}


class Page:
    """Stands in for the window: keeps the scripts, and answers as the page would."""

    def __init__(self, answer=None) -> None:
        self.scripts, self.answer = [], answer
        self.events = SimpleNamespace(loaded=threading.Event())
        self.events.loaded.set()

    def run_js(self, script: str) -> None:
        self.scripts.append(script)
        if self.answer:
            command = self.command()
            dev.answer(command["id"], self.answer(command), ROOT)

    def command(self) -> dict:
        return json.loads(base64.b64decode(re.search(r'"([A-Za-z0-9+/=]+)"', self.scripts[-1])[1]))


class Shared(unittest.TestCase):
    """Gives each test a folder of its own in place of the real one."""

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name) / "shared"
        for patch in (mock.patch.dict(os.environ, {"ANT_FARM_SHARED": str(self.folder)}),
                      mock.patch.object(window, "LOOK_S", 0.02), mock.patch.object(dev, "code", return_value=CODE)):
            patch.start()
            self.addCleanup(patch.stop)

    def write(self, name: str, text: str) -> Path:
        path = self.folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        return path

    def open_window(self, page: Page, pid: int | None = None) -> Path:
        """Listens as an open window does, until the test ends."""
        folder = self.folder / "windows" / str(pid or os.getpid())
        closed = threading.Event()
        listener = threading.Thread(target=window.listen, args=(page, folder, Path("C:/work/demo.local.json"), closed))
        listener.start()
        self.addCleanup(listener.join)
        self.addCleanup(closed.set)
        while not (folder / "window.json").exists():
            time.sleep(0.01)
        return folder

    def control(self, *args: str) -> tuple[int, str, str]:
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = dev_control.main(list(args))
        return code, out.getvalue(), err.getvalue()


class Picks(Shared):
    def test_a_pick_is_saved_changed_and_taken_back(self):
        api = window.Api(Path("none.json"))
        self.assertEqual(api.dev_picks({}), {})
        api.dev_pick({"prototype": "door-color", "variant": "blue", "comment": HOSTILE})
        pick = api.dev_picks({})["door-color"]
        self.assertEqual((pick["variant"], pick["comment"], pick["by"], pick["branch"]), ("blue", HOSTILE, "owner", "feat/door"))
        api.dev_pick({"prototype": "bell", "variant": "loud", "comment": ""})
        self.assertEqual(api.dev_pick({"prototype": "door-color", "variant": "red"})["door-color"]["variant"], "red")
        self.assertEqual(list(api.dev_pick({"prototype": "door-color", "variant": None})), ["bell"])
        self.assertEqual([path.name for path in self.folder.iterdir()], ["picks.json"])

    def test_a_broken_file_is_reported_and_stays(self):
        good = {"variant": "blue", "comment": "", "picked_at": "2030-01-01T10:00:00+00:00", "by": "owner", "branch": None}
        for text in ("", '{"door-color": {"vari', "[]", '{"door-color": "blue"}', "[" * 100_000, '{"a": NaN}',
                     json.dumps({"door-color": good | {"by": "someone"}}), json.dumps({"door-color": good | {"variant": 1}}),
                     json.dumps({"door-color": good | {"picked_at": "today"}}), json.dumps({"door-color": good | {"run": "x"}}),
                     json.dumps({"door-color": good | {"comment": "x" * 5000}}), " " * (dev.SIZE + 1)):
            path = self.write("picks.json", text)
            with self.subTest(text[:60]):
                with self.assertRaisesRegex(ValueError, "picks.json"):
                    dev.save_pick("bell", "loud", "", "owner", ROOT)
                self.assertEqual(path.read_text(encoding="utf-8"), text)

    def test_a_write_that_fails_leaves_the_file_before_it(self):
        dev.save_pick("bell", "loud", "", "owner", ROOT)
        before = (self.folder / "picks.json").read_bytes()
        with mock.patch("os.replace", side_effect=OSError("disk")), self.assertRaises(OSError):
            dev.save_pick("bell", "quiet", "", "owner", ROOT)
        for wrong in ({"variant": "x" * 5000}, {"variant": ""}, {"variant": 3}, {"comment": "x" * 5000}):
            with self.assertRaises(ValueError):
                dev.save_pick(**{"prototype": "bell", "variant": "quiet", "comment": "", "by": "owner", "root": ROOT} | wrong)
        self.assertEqual((self.folder / "picks.json").read_bytes(), before)
        self.assertEqual([path.name for path in self.folder.iterdir()], ["picks.json"])

    def test_picks_made_at_once_are_all_kept(self):
        threads = [threading.Thread(target=dev.save_pick, args=(f"door-{n}", "blue", "", "owner", ROOT)) for n in range(12)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        self.assertEqual(len(dev.picks()), 12)


class Queue(Shared):
    ITEMS = [{"id": "door", "title": "The color of the door", "prototype": "door-color", "state": "building"},
             {"id": "bell", "title": HOSTILE, "note": "After the door.", "state": "next"}]

    def test_the_order_and_the_states_come_back(self):
        dev.save_queue([{key: item[key] for key in item if item[key] != "next"} for item in self.ITEMS])
        self.assertEqual(dev.queue(), self.ITEMS)
        dev.set_state("bell", "building")
        self.assertEqual([item["state"] for item in window.Api(Path("none.json")).dev_queue({})], ["building", "building"])

    def test_a_wrong_item_leaves_the_file_as_it_was(self):
        dev.save_queue(self.ITEMS)
        door = self.ITEMS[0]
        for wrong in ({}, ["door"], [{"id": "door"}], [door, door], [door | {"state": "decided"}], [door | {"title": " "}],
                      [door | {"title": 3}], [door | {"command": "x"}], [door | {"note": "x" * 5000}],
                      [door | {"id": str(n)} for n in range(101)]):
            with self.subTest(str(wrong)[:60]), self.assertRaises(ValueError):
                dev.save_queue(wrong)
        with self.assertRaisesRegex(ValueError, "door, bell"):
            dev.set_state("window", "next")
        with self.assertRaises(ValueError):
            dev.set_state("bell", "decided")
        self.assertEqual(dev.queue(), self.ITEMS)

    def test_a_broken_file_is_never_replaced(self):
        path = self.write("queue.json", '{"items": [')
        for change in (lambda: dev.save_queue(self.ITEMS), lambda: dev.set_state("bell", "next"), dev.queue):
            with self.assertRaisesRegex(ValueError, "queue.json"):
                change()
        self.assertEqual(path.read_text(encoding="utf-8"), '{"items": [')


class Command(Shared):
    def test_a_hostile_text_reaches_the_page_only_encoded(self):
        page = Page(lambda command: {"ok": True, "shows": {"page": "decisions"}})
        self.open_window(page)
        code, out, _ = self.control("show", HOSTILE, "--state", "stale")
        self.assertEqual((code, json.loads(out)), (0, {"shows": {"page": "decisions"}}))
        command = page.command()
        self.assertRegex(command.pop("id"), r"^\d+-\d+$")
        self.assertEqual(command, {"do": "show", "page": HOSTILE, "state": "stale"})
        self.assertNotIn("alert", page.scripts[0])
        self.assertEqual(re.sub(r'"[A-Za-z0-9+/=]+"', '"%s"', page.scripts[0], count=1), dev.TO_PAGE)

    def test_side_by_side_is_an_empty_enlarge(self):
        page = Page(lambda command: {"ok": True, "shows": None})
        self.open_window(page)
        self.control("show", "door-color", "--side-by-side")
        self.assertIsNone(page.command()["enlarge"])
        self.control("show", "door-color", "--enlarge", "2")
        self.assertEqual(page.command()["enlarge"], "2")
        self.control("show")
        self.assertEqual(set(page.command()), {"id", "do"})

    def test_a_command_of_another_shape_is_refused_before_the_page(self):
        page = Page()
        self.open_window(page)
        for wrong in ([], {}, {"do": "run"}, {"do": ["show"]}, {"do": "show", "script": "x"}, {"do": "show", "page": 3},
                      {"do": "show", "page": None}, {"do": "show", "page": "x" * 5000}, {"do": "pick", "prototype": "bell"}):
            with self.subTest(str(wrong)[:60]):
                self.assertFalse(dev.ask(os.getpid(), wrong)["ok"])
        self.assertEqual(page.scripts, [])

    def test_a_pick_for_the_owner_says_that_an_agent_wrote_it(self):
        page = Page(lambda command: {"ok": True, "pick": {"prototype": "door-color", "variant": "blue"}})
        self.open_window(page)
        code, out, _ = self.control("pick", "door", "1", "--comment", "as said on the call")
        self.assertEqual((code, json.loads(out)["pick"]["variant"]), (0, "blue"))
        code, out, _ = self.control("picks")
        pick = json.loads(out)["door-color"]
        self.assertEqual((pick["by"], pick["variant"], pick["comment"]), ("agent", "blue", "as said on the call"))

    def test_a_pick_that_cannot_be_kept_is_no_success(self):
        self.write("picks.json", "{")
        self.open_window(Page(lambda command: {"ok": True, "pick": {"prototype": "door-color", "variant": "blue"}}))
        code, out, err = self.control("pick", "door", "1")
        self.assertEqual((code, out), (1, ""))
        self.assertIn("picks.json", err)

    def test_what_the_page_refuses_is_the_answer(self):
        self.open_window(Page(lambda command: {"ok": False, "error": "There is no option 9."}))
        self.assertEqual(self.control("pick", "door", "9"), (1, "", "There is no option 9.\n"))
        self.assertEqual(self.control("picks")[1], "{}\n")

    def test_the_status_says_the_window_and_its_code_with_or_without_the_page(self):
        answer = {"ok": True, "shows": {"dev": False}}
        folder = self.open_window(Page(lambda command: answer))
        code, out, _ = self.control("status")
        self.assertEqual((code, json.loads(out)), (0, {
            "window": {"pid": os.getpid(), "root": str(ROOT), "config": str(Path("C:/work/demo.local.json"))},
            "code": CODE, "shows": {"dev": False}}))
        answer = {"ok": False, "error": "The page is loading."}
        code, out, _ = self.control("status")
        self.assertEqual((code, json.loads(out)["code"], json.loads(out)["problem"]), (0, CODE, "The page is loading."))
        self.assertEqual([path.name for path in folder.iterdir()], ["window.json"])

    def test_a_command_not_taken_in_time_is_taken_back(self):
        folder = self.write(f"windows/{os.getpid()}/window.json", '{"root": "C:/work", "config": "C:/work/a.json"}').parent
        with mock.patch.object(dev, "TAKE_S", 0.1):
            code, _, err = self.control("enter")
        self.assertEqual(code, 1)
        self.assertIn("did not take", err)
        self.assertEqual([path.name for path in folder.iterdir()], ["window.json"])

    def test_a_page_that_says_nothing_is_an_error(self):
        self.open_window(Page())
        with mock.patch.object(dev, "ANSWER_S", 1):
            code, _, err = self.control("enter")
        self.assertEqual(code, 1)
        self.assertIn("did not answer", err)

    def test_a_page_that_cannot_be_reached_is_an_error(self):
        page = Page()
        page.run_js = mock.Mock(side_effect=RuntimeError("closing"))
        self.open_window(page)
        self.assertIn("closing", self.control("leave")[2])

    def test_an_answer_nobody_asked_for_writes_nothing(self):
        with self.assertRaises(ValueError):
            window.Api(Path("none.json")).dev_answer({"id": "../picks", "answer": {"ok": True}})
        self.assertFalse(self.folder.exists())

    def test_the_record_of_a_window_that_was_killed_is_removed_and_said(self):
        done = subprocess.Popen([sys.executable, "-c", ""])
        done.wait()
        record = self.write(f"windows/{done.pid}/window.json", '{"root": "C:/work", "config": "C:/work/a.json"}')
        code, _, err = self.control("status")
        self.assertEqual(code, 1)
        self.assertIn("No window", err)
        self.assertIn(str(done.pid), err)
        self.assertFalse(record.parent.exists())

    def test_two_windows_need_a_pid(self):
        here = Page(lambda command: {"ok": True, "shows": None})
        self.open_window(here)
        self.write(f"windows/{os.getppid()}/window.json", '{"root": "C:/work", "config": "C:/work/a.json"}')
        code, _, err = self.control("enter")
        self.assertEqual((code, here.scripts), (1, []))
        self.assertIn(f"{os.getppid()}", err)
        self.assertEqual(self.control("enter", "--pid", str(os.getpid()))[0], 0)
        self.assertEqual(self.control("enter", "--pid", "1")[0], 1)

    def test_waiting_ends_with_the_next_pick(self):
        dev.save_pick("bell", "loud", "", "owner", ROOT)
        picking = threading.Timer(0.3, dev.save_pick, ("door-color", "blue", "", "owner", ROOT))
        picking.start()
        code, out, _ = self.control("picks", "--wait")
        picking.join()
        self.assertEqual((code, set(json.loads(out))), (0, {"bell", "door-color"}))

    def test_it_runs_by_its_path_from_any_folder_with_no_window(self):
        self.write("items.json", "\ufeff" + json.dumps([{"id": "door", "title": "The color of the door"}]))
        run = lambda *args: subprocess.run([sys.executable, str(ROOT / "ant_farm/dev_control.py"), *args], cwd=self.folder,
                                           capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(run("picks").stdout, "{}\n")
        done = run("queue", "--set", "items.json")
        self.assertEqual((done.returncode, json.loads(done.stdout)[0]["state"]), (0, "next"), done.stderr)
        self.assertEqual(json.loads(run("queue", "--state", "door", "building").stdout)[0]["state"], "building")
        done = run("queue", "--set", "missing.json")
        self.assertEqual((done.returncode, "Traceback" in done.stderr), (1, False), done.stderr)


class Off(Shared):
    def test_dev_code_is_loaded_by_the_first_command_and_not_before(self):
        script = """
import os, sys, threading, time
from pathlib import Path
from types import SimpleNamespace
from ant_farm import __main__ as window, shared
folder, closed, loaded = shared() / "windows" / str(os.getpid()), threading.Event(), threading.Event()
loaded.set()
page = SimpleNamespace(events=SimpleNamespace(loaded=loaded), run_js=lambda script: None)
threading.Thread(target=window.listen, args=(page, folder, Path("a.json"), closed)).start()
time.sleep(1.2)
before = "ant_farm.dev" in sys.modules
(folder / "1-1.command.json").write_text('{"do": "enter"}')
time.sleep(1.2)
closed.set()
print(before, "ant_farm.dev" in sys.modules)
"""
        done = subprocess.run([sys.executable, "-c", script], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(done.stdout, "False True\n", done.stderr)


class Code(unittest.TestCase):
    def test_what_git_says_of_the_code(self):
        said = "# branch.oid 0123456789ab\n# branch.head feat/door\n# branch.ab +0 -0\n"
        with mock.patch.object(dev, "run", return_value=said):
            found = dev.code(ROOT)
            self.assertEqual((found["branch"], found["commit"], found["changed"], found["problem"]), ("feat/door", "0123456", False, None))
        with mock.patch.object(dev, "run", return_value="# branch.oid (initial)\n# branch.head (detached)\n? new.py\n"):
            found = dev.code(ROOT)
            self.assertEqual((found["branch"], found["commit"], found["changed"]), (None, None, True))
        with mock.patch.object(dev, "run", side_effect=FileNotFoundError("no git")):
            self.assertIn("no git", dev.code(ROOT)["problem"])


if __name__ == "__main__":
    unittest.main()
