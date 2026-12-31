"""The app's own failures, kept once each and without a word of a followed project. Every name here is invented."""
import contextlib
import inspect
import io
import json
import threading
import time
import unittest
from unittest import mock

from ant_farm import __main__ as window
from ant_farm import acts, dev, failures, ideas, kept, land, records, replay
from test_dev import Page, Shared
from test_github import page

PRIVATE = "Zebra Bakery"
PLACE = "ant_farm/board.py:1 _fetch"


class Failures(Shared):
    def setUp(self):
        super().setUp()
        self.path = self.folder / "failures.json"
        config = self.write("demo.local.json", json.dumps({"projects": [
            {"name": PRIVATE, "repo": "example-org/bakery", "root": str(self.folder / PRIVATE), "labels": {"waits": "waits", "ready": "ready", "goal": "epic"}}]}))
        for patch in (mock.patch.object(failures, "_config", None), mock.patch.object(failures, "PAUSE_S", 0), mock.patch.object(threading, "excepthook", lambda _: None)):
            patch.start()
            self.addCleanup(patch.stop)
        failures.start(config)
        self.addCleanup(self.settle)
        self.api = window.Api(config)

    def settle(self) -> None:
        while failures._writing:
            time.sleep(0.01)

    def kept(self) -> list[tuple]:
        self.settle()
        return [(entry["place"].split(":")[0], entry["kind"], entry["count"]) for entry in failures.every()]

    def said(self) -> io.StringIO:
        out = contextlib.redirect_stderr(io.StringIO())
        self.addCleanup(out.__exit__, None, None, None)
        return out.__enter__()

    def test_two_alike_are_one_entry_and_another_place_or_kind_is_not(self):
        with mock.patch.object(failures, "datetime", wraps=failures.datetime) as clock:
            for minute in (1, 2):
                clock.now.return_value = failures.datetime(2030, 1, 8, 10, minute, tzinfo=failures.timezone.utc)
                failures.note(PLACE, "KeyError")
                self.settle()
        failures.note(PLACE, "TypeError")
        failures.note("ant_farm/board.py:2 _list", "KeyError")
        self.assertCountEqual(self.kept(), [("ant_farm/board.py", "KeyError", 2), ("ant_farm/board.py", "TypeError", 1), ("ant_farm/board.py", "KeyError", 1)])
        twice = next(entry for entry in failures.every() if entry["count"] == 2)
        self.assertEqual((twice.keys(), twice["first"], twice["last"]), (failures.FIELDS, "2030-01-08T10:01:00+00:00", "2030-01-08T10:02:00+00:00"))

    def test_many_threads_at_once_lose_none(self):
        threads = [threading.Thread(target=lambda: [failures.note(PLACE, "KeyError") for _ in range(20)]) for _ in range(8)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        self.assertEqual(self.kept(), [("ant_farm/board.py", "KeyError", 160)])

    def test_what_reaches_the_edge_of_the_bridge_is_kept_without_its_message(self):
        with mock.patch.object(window.reports, "every", side_effect=KeyError(f"C:/work/{PRIVATE}/a.txt")), self.assertRaises(KeyError):
            self.api.researches({"project": 0})
        with self.assertRaises(ValueError):
            self.api.open_link({"url": f"https://example.org/{PRIVATE}"})
        self.assertCountEqual(self.kept(), [("ant_farm/__main__.py", "KeyError", 1), ("ant_farm/__main__.py", "ValueError", 1)])
        text = self.path.read_text(encoding="utf-8")
        for private in (PRIVATE, "bakery", "example", "C:", "work"):
            self.assertNotIn(private, text)
        self.assertIn("researches", text)

    def test_a_text_that_is_given_is_not_kept_either(self):
        failures.note(f"C:/work/{PRIVATE}/a.py:3", PRIVATE, expected=0, came=PRIVATE, lines=[PRIVATE, PLACE])
        self.settle()
        entry = failures.every()[0]
        self.assertEqual([entry[name] for name in ("place", "kind", "expected", "came", "lines")], [failures.OUTSIDE, "unknown", 0, "12 characters", [PLACE]])

    def test_pywebview_still_reads_the_methods_of_the_page(self):
        for name in ("read", "settings", "note_failure"):
            method = getattr(self.api, name)
            self.assertTrue(inspect.ismethod(method))
            self.assertEqual((method.__name__, inspect.getfullargspec(method).args), (name, ["self", "asked"]))

    def test_one_that_ends_a_thread_and_one_that_is_only_printed(self):
        thread = threading.Thread(target=acts._age, args=(None,))
        thread.start()
        thread.join()
        said, closed = self.said(), mock.Mock(wait=mock.Mock(side_effect=[False, True]))
        with mock.patch.object(acts, "_load", side_effect=KeyError(PRIVATE)):
            acts.tend([], closed)
        page = Page()
        folder = self.open_window(page)
        with mock.patch("ant_farm.dev.take", side_effect=KeyError(PRIVATE)):
            (folder / "a.command.json").write_text("{}", encoding="utf-8")
            while "A command of an agent failed" not in said.getvalue():
                time.sleep(0.01)
            (folder / "a.command.json").unlink()
        found = self.kept()
        self.assertEqual({(place, kind) for place, kind, _ in found}, {("ant_farm/acts.py", "TypeError"), ("ant_farm/acts.py", "KeyError"), ("ant_farm/__main__.py", "KeyError")})

    def test_one_that_a_thread_of_the_board_says_on_the_screen(self):
        project = self.api._projects[0]
        for error in (KeyError("data"), RuntimeError("gh exited with 1: error connecting to api.github.com")):
            with mock.patch.object(window.github, "fetch", side_effect=error):
                project._fetch()
            self.assertTrue(project.failed)
        self.assertEqual(self.kept(), [("ant_farm/board.py", "KeyError", 1)])

    def test_an_expected_one_is_not_kept(self):
        for exc in (RuntimeError("gh exited with 1: error connecting to api.github.com"), RuntimeError("gh exited with 1: API rate limit exceeded"),
                    RuntimeError('gh exited with 1: Post "https://api.github.com/graphql": net/http: TLS handshake timeout'),
                    RuntimeError("gh exited with 1: read tcp 192.0.2.1:5000->192.0.2.2:443: wsarecv: An existing connection was forcibly closed by the remote host."),
                    RuntimeError("gh timed out after 20 s"), RuntimeError("C:\\x\\claude.exe timed out after 60 s"), PermissionError(13, "in use")):
            failures.caught(exc)
        self.api.note_failure({"place": "assets/index-a1.js:1:2", "kind": "Error", "message": "ResizeObserver loop completed with undelivered notifications."})
        self.assertEqual(self.kept(), [])
        failures.caught(RuntimeError("git timed out after 60 s"))
        failures.caught(FileNotFoundError(2, "gone"))
        self.assertCountEqual([(kind, count) for _, kind, count in self.kept()], [("RuntimeError", 1), ("FileNotFoundError", 1)])

    def test_github_that_fails_for_a_moment_is_not_kept_and_what_it_refuses_is(self):
        for said in ("HTTP 502: Bad Gateway (https://api.github.com/graphql)", "{\n}\ngh: Server Error (HTTP 503)"):
            failures.caught(RuntimeError(f"gh exited with 1: {said}"))
        self.assertEqual(self.kept(), [])
        for wrong in ("gh exited with 1: gh: Not Found (HTTP 404)", "git exited with 128: HTTP 502"):
            failures.caught(RuntimeError(wrong))
        self.assertEqual([(kind, count) for _, kind, count in self.kept()], [("RuntimeError", 2)])

    def test_a_refused_idea_is_not_kept_and_a_broken_file_of_ideas_is(self):
        tell = lambda text: self.api.tell_idea({"project": 0, "text": text})
        with self.assertRaisesRegex(ValueError, "1 to 2000 characters"):
            tell("x" * 2500)
        with self.assertRaisesRegex(ValueError, "No idea"):
            self.api.put_away_idea({"id": "gone"})
        with mock.patch.object(kept, "SIZE", 300), self.assertRaisesRegex(ValueError, "would pass its limit"):
            tell("x" * 300)
        self.assertEqual(self.kept(), [])
        idea = tell("Sell snow")
        self.write("ideas.json", json.dumps([idea | {"text": "x" * (ideas.TEXT + 1)}]))  # the same rule, and here it is a broken file
        with self.assertRaisesRegex(ValueError, "left as it is"):
            tell("Sell sand")
        self.assertEqual(self.kept(), [("ant_farm/ideas.py", "ValueError", 1)])

    def test_a_project_that_git_cannot_read_yet_is_not_kept_and_another_error_there_is(self):
        parts = self.api._projects[0].parts
        parts._asked = None, dict
        parts._look()
        self.assertEqual(parts.why, "The folder of the project does not exist")
        parts.root = str(self.folder)
        for said, why in (("fatal: ambiguous argument: unknown revision", "does not know origin/HEAD"), ("fatal: not a git repository", "is not a git repository")):
            with mock.patch.object(parts, "_git", side_effect=RuntimeError(f"git exited with 128: {said}")):
                parts._look()
            self.assertIn(why, parts.why)
        self.assertEqual(self.kept(), [])
        for wrong in (RuntimeError("git exited with 128: fatal: bad object"), KeyError(PRIVATE)):
            with mock.patch.object(parts, "_git", side_effect=wrong):
                parts._look()
        self.assertCountEqual(self.kept(), [("ant_farm/parts.py", "RuntimeError", 1), ("ant_farm/parts.py", "KeyError", 1)])

    def test_a_look_at_github_without_a_local_git_is_not_kept_and_another_error_of_git_is(self):
        project, run, answer = self.api._projects[0], window.github.run, json.dumps({"data": {"repository": page()}})
        answers = lambda git: mock.patch.object(window.github, "run", lambda command: git(command) if command[0] == "git" else answer)
        project.look_at_parts = lambda: None  # it reads beside, and has its test above
        for root, why in ((self.folder / "gone", "does not exist"), (self.folder, "is not a git repository")):
            project.config["root"] = str(root)
            with answers(run):
                project._fetch()
            self.assertIn(why, project.failed["why"])
        self.assertEqual(self.kept(), [])
        with answers(mock.Mock(side_effect=RuntimeError("git exited with 128: fatal: bad object"))):
            project._fetch()
        self.assertEqual(self.kept(), [("ant_farm/github.py", "RuntimeError", 1)])

    def test_a_replay_without_a_driver_is_not_kept(self):
        with self.assertRaisesRegex(ValueError, "no driver"):
            self.api.replay_start({"issue": 1})
        self.assertEqual(self.kept(), [])

    def test_a_log_with_nothing_to_replay_is_refused_as_foreseen(self):
        with self.assertRaisesRegex(failures.Foreseen, "no lines to replay"):
            replay.Replay(self.write("run.log", ""), 1, 20)

    def test_each_broken_file_of_ours_is_an_entry_of_its_own(self):
        self.write("acts.json", "{")
        self.write("picks.json", "{")
        for read in (acts._load, acts._load, dev.picks):
            try:
                read()
            except ValueError as exc:
                failures.caught(exc)
        self.assertCountEqual(self.kept(), [("ant_farm/acts.py", "ValueError", 2), ("ant_farm/dev.py", "ValueError", 1)])

    def test_one_that_the_land_leaves_out_and_one_of_a_command_of_an_agent(self):
        now = failures.datetime.now().astimezone()
        with mock.patch.object(records, "caps", side_effect=TypeError(PRIVATE)):
            self.assertIsNone(land.every(self.api._projects, now)["projects"][0]["limited"])
        land.every(self.api._projects, now)  # no kept rows: nothing is wrong
        folder = self.write("windows/1/1-1.command.json", "{").parent  # a wrong command is the agent's
        self.write("windows/1/2-1.command.json", '{"do": "enter"}')
        dev.take(folder, mock.Mock(run_js=mock.Mock(side_effect=KeyError(PRIVATE))))
        self.assertCountEqual(self.kept(), [("ant_farm/land.py", "TypeError", 1), ("ant_farm/dev.py", "KeyError", 1)])

    def test_many_in_a_row_are_few_writes(self):
        with mock.patch.object(failures, "PAUSE_S", 0.3), mock.patch.object(failures, "_keep", wraps=failures._keep) as keep:
            for _ in range(20):
                failures.note(PLACE, "KeyError")
                time.sleep(0.005)
            self.assertEqual(self.kept(), [("ant_farm/board.py", "KeyError", 20)])
        self.assertLess(keep.call_count, 10)

    def test_the_page_tells_its_own(self):
        for _ in range(2):
            self.api.note_failure({"place": "assets/index-a1.js:1:2", "kind": "TypeError", "message": PRIVATE})
        self.assertEqual(self.kept(), [("assets/index-a1.js", "TypeError", 2)])
        self.assertNotIn(PRIVATE, self.path.read_text(encoding="utf-8"))

    def test_a_broken_file_stays_until_the_person_deletes_it(self):
        said = self.said()
        for text in ("", "[{", "{}", '[{"place": "a"}]'):
            self.write("failures.json", text)
            failures.note(PLACE, "KeyError")
            self.settle()
            self.assertEqual(self.path.read_text(encoding="utf-8"), text)
        self.assertEqual(len(said.getvalue().splitlines()), 4)
        self.api.delete_failures({})
        self.assertFalse(self.path.exists())
        self.api.delete_failures({})  # nothing is there, and nothing is wrong

    def test_turned_off_keeps_nothing_and_so_does_a_choice_that_cannot_be_read(self):
        said = self.said()
        self.api.save_settings({"failures": False})
        failures.note(PLACE, "KeyError")
        self.assertEqual((self.kept(), said.getvalue()), ([], ""))
        settings = self.write("settings.local.json", "{")
        failures.note(PLACE, "KeyError")
        self.assertEqual(self.kept(), [])
        settings.unlink()
        failures.note(PLACE, "KeyError")
        self.assertEqual(len(self.kept()), 1)

    def test_a_note_never_raises_nor_waits_for_the_file(self):
        said = self.said()
        with kept.alone():  # as an act that fails while it holds the file
            began = time.monotonic()
            failures.note(PLACE, "KeyError")
            self.assertLess(time.monotonic() - began, 1)
        self.assertEqual(len(self.kept()), 1)
        failures.note(None, None)
        with mock.patch("os.replace", side_effect=OSError("disk")):
            failures.note(PLACE, "KeyError")
            self.settle()
        self.assertEqual(len(said.getvalue().splitlines()), 2)

    def test_over_the_limit_the_oldest_that_are_closed_go_first(self):
        failures.note(PLACE, "KeyError")
        self.settle()
        one, line = failures.every()[0], f"ant_farm/{'x' * 50}:123456789:123456789 {'y' * 40}"  # as long as one can be
        self.assertTrue(failures._PLACE.fullmatch(line))
        entries = [one | {"place": f"ant_farm/{n:050}:123456789:123456789 {'y' * 40}", "kind": "K" * 40, "expected": 0.1234567890123456, "came": 0.1234567890123456, "last": f"2020-01-08T10:{n // 60:02}:{n % 60:02}+00:00", "lines": [line] * failures.LINES,
                          "closed": "2020-01-09T10:00:00+00:00" if n in (150, 199) else None} for n in range(failures.LIMIT)]
        for left in ({150}, {150, 199}, {150, 199, 0}):  # two are closed, so the third is only old
            kept.write(self.path, entries)
            for n in range(len(left)):
                failures.note(f"ant_farm/board.py:{n + 1} new", "KeyError")
            self.settle()
            found = {entry["place"] for entry in failures.every()}
            self.assertEqual(len(found), failures.LIMIT)
            self.assertEqual({n for n, entry in enumerate(entries) if entry["place"] not in found}, left)

    def test_the_command_lists_them_and_changes_nothing(self):
        def run(*args: str) -> str:
            with contextlib.redirect_stdout(io.StringIO()) as out, mock.patch("sys.argv", ["failures", *args]):
                failures.main()
            return out.getvalue()

        self.assertEqual((run().strip(), json.loads(run("--json"))), ("No failure is kept.", []))
        failures.note(PLACE, "KeyError")
        self.settle()
        before = self.path.read_bytes()
        self.assertIn(f"1x KeyError at {PLACE}, first 20", run())
        self.assertEqual(json.loads(run("--json")), json.loads(before))
        self.write("failures.json", "{")
        with self.assertRaisesRegex(SystemExit, "left as it is"):
            run()


if __name__ == "__main__":
    unittest.main()
