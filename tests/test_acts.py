"""What the person does from the window, with an invented GitHub and an invented driver that is a real process. Nothing here
leaves this computer, and every name, number and text is invented."""
import contextlib
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import unittest
import warnings
from datetime import datetime, timedelta
from pathlib import Path
from unittest import mock

from ant_farm import __main__ as window
from ant_farm import acts, asking, github, kept, records, reports, settings
from ant_farm.board import Project
from test_land import COUNT, TEXT, misfits
from test_records import Demo

ROOT = Path(__file__).resolve().parents[1]
BACK_S = acts.BACK_S
HEAD, OTHER = "a1" * 20, "b2" * 20
QUESTION = {"text": "Which color?", "options": [{"name": "Blue", "meaning": "As the house"}, {"name": "Red", "meaning": "It stands out"}],
            "recommended": "Blue", "why": None}
# What an act that opened a driver that is a real process may answer: on a slow computer the driver is the faster one.
GOES = (("sent", "starting"), ("sent", "waits_receipt"), ("done", None))
# Takes the lock, writes its log and answers its commands, as the driver of a project does. It works until there is a file `end` or `end-<issue>`.
DRIVER = r"""
import ctypes, json, os, sys, time
from pathlib import Path
issue, logs = int(sys.argv[1]), Path("logs")
log = logs / "runs" / str(issue) / "run.log"
log.parent.mkdir(parents=True, exist_ok=True)
def say(text):
    with open(log, "a") as file: file.write(time.strftime("%H:%M:%S ") + text + "\n")
def receive(kind):
    for path in (logs / "commands/inbox").glob("*Z-????????.json"):
        try: command = json.loads(path.read_text())
        except OSError: continue  # of another run, which just took it
        if (command["kind"], command["issue"]) == (kind, issue):
            why = Path("why").read_text() if Path("why").exists() else ""
            receipt = logs / "commands/receipts" / path.name
            receipt.parent.mkdir(exist_ok=True)
            receipt.with_suffix(".new").write_text(json.dumps(command | {"result": "refused" if why else "done", "why": why}))
            os.replace(receipt.with_suffix(".new"), receipt)
            while path.exists():
                try: path.unlink()
                except PermissionError: time.sleep(0.01)  # another run reads it
            return True
with open("opened.txt", "a") as file:
    file.write(json.dumps({"issue": issue, "pid": os.getpid(), "folder": os.getcwd(), "browser": "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS" in os.environ,
                           "console": bool(ctypes.windll.user32.IsWindowVisible(ctypes.windll.kernel32.GetConsoleWindow()))}) + "\n")
say(time.strftime("--- %Y-%m-%d, issue #") + str(issue))
say("stage 1 started: Check the machine")
print("a word of the driver", flush=True)
if Path("refuse").exists():
    say("refused: " + (Path("refuse").read_text() or "the disk is full"))
    sys.exit(2)
mine = logs / f"{os.getpid()}.new"
mine.write_text(json.dumps({"pid": os.getpid(), "issue": issue}))
for name in ("run.lock", "run-2.lock", "run-3.lock"):
    try: lock = mine.rename(logs / name)
    except FileExistsError: continue
    break
receive("answer")
say("stage 4 started: Author session")
until = time.time() + 20
while not Path("end").exists() and not Path(f"end-{issue}").exists() and not receive("stop") and time.time() < until: time.sleep(0.02)
lock.unlink()
"""


class GitHub:
    """Answers in place of `gh`, and keeps what it was asked."""

    def __init__(self) -> None:
        self.issues, self.prs, self.comments, self.sent, self.broken = {}, {}, [], [], set()
        self.filed = []  # each issue that was made, as `filed` in ant_farm/github.py reads it

    def issue(self, number: int, *labels: str, **more) -> None:
        self.issues[number] = {"number": number, "title": f"Paint door {number}", "state": "OPEN", "labels": list(labels), "blocked": [],
                               "since": "2030-01-01T10:00:00Z"} | more

    def pr(self, number: int, **more) -> None:
        self.prs[number] = {"title": "Doors are blue", "state": "OPEN", "headRefOid": HEAD, "isCrossRepository": False, "checks": "SUCCESS"} | more

    def run(self, command: list[str], timeout: float = 20, said: str | None = None) -> str:
        what = command[2]
        if what in self.broken:
            raise RuntimeError("gh timed out after 20 s")
        if what == "create":
            self.sent.append(tuple(command[2:]))
            self.filed.append({"number": 50 + len(self.filed), "body": said, "authorAssociation": "OWNER"})
            if "create after" in self.broken:
                raise RuntimeError("gh timed out after 20 s")
            return f"https://github.com/demo/demo/issues/{self.filed[-1]['number']}\n"
        if "--slurp" in command:
            return json.dumps([{"data": {"repository": {"list": {"nodes": [one]}}}} for one in self.filed])
        if what == "graphql":
            return json.dumps({"data": {"repository": self.look(command[4])}})
        assert command[4:6] == ["--repo", "demo/demo"], command
        number = int(command[3])
        if what == "view":
            return "\n".join(self.comments)
        self.sent.append((what, number, *command[6:]))
        if what == "comment":
            self.comments.append(said)
            self.issues[number].setdefault("said", []).append(said)
        else:
            self.issues[number]["labels"].remove(command[7])
        if f"{what} after" in self.broken:  # GitHub did it, and nobody heard
            raise RuntimeError("gh timed out after 20 s")
        return ""

    def look(self, query: str) -> dict:
        issue = self.issues.get(int(re.search(r"issue\(number: (\d+)\)", query)[1]))
        if not issue:
            raise RuntimeError("gh exited with 1: gh: Could not resolve to an Issue with the number of 9.")
        found = {"nameWithOwner": "Demo/demo", "issue": issue | {  # the config writes it in small letters, and GitHub takes both
            "labels": {"nodes": [{"name": name} for name in issue["labels"]]},
            "blockedBy": {"nodes": [{"number": other, "state": "OPEN"} for other in issue["blocked"]]},
            "timelineItems": {"nodes": [{"createdAt": issue["since"], "label": {"name": "mine"}}]},
            "comments": {"nodes": [{"createdAt": "2030-01-01T11:00:00Z", "lastEditedAt": None, "body": text, "authorAssociation": "OWNER", "author": None} for text in issue.get("said", ())]},
            "closers": {"nodes": [{"state": state, "repository": {"nameWithOwner": repo}} for state, repo in issue.get("closers", ())]}}}
        if pr := re.search(r"pullRequest\(number: (\d+)\)", query):
            pr = self.prs[int(pr[1])]
            found["pr"] = pr | {"commits": {"nodes": [{"commit": {
                "oid": pr["headRefOid"], "statusCheckRollup": pr["checks"] and {"state": pr["checks"]}}}]}}
        return found


class Acts(Demo):
    def setUp(self):
        super().setUp()
        self.shared = self.root / "shared"
        self.shared.mkdir()
        self.gh, self.asked = GitHub(), []
        (self.root / "driver.py").write_text(DRIVER, encoding="utf-8")
        self.config = self.root / "demo.local.json"
        self.config.write_text(json.dumps({"projects": [self.with_driver(self.root), self.with_driver(self.root / "blog", "Blog")]}), encoding="utf-8")
        (self.root / "blog/logs").mkdir(parents=True)
        for patch in (mock.patch.dict(os.environ, {"ANT_FARM_SHARED": str(self.shared), "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS": "--x"}),
                      mock.patch.object(github, "run", self.gh.run), mock.patch.object(acts, "BACK_S", 0), mock.patch.object(Project, "look_at_github"), mock.patch.object(Project, "look_at_parts"),
                      mock.patch.object(acts, "yes", lambda words: self.asked.append(words) or True)):
            patch.start()
            self.addCleanup(patch.stop)
        self.addCleanup(self.end)
        warnings.filterwarnings("ignore", "subprocess .* is still running", ResourceWarning)  # a driver is meant to go on
        self.api = window.Api(self.config)
        self.assertIsNone(self.api._problem)

    def with_driver(self, root: Path, name: str = "Demo") -> dict:
        return self.project.config | {"name": name, "root": str(root), "driver": [sys.executable, str(self.root / "driver.py"), "{issue}"],
                                      "publishes": {"size:s": "Não publica nada.", "size:l": "Publica uma versão."}}

    def act(self, kind: str, issue: int = 1, project: int = 0, api=None, **more) -> tuple:
        """The state, and the code of `why`. An answer brings the `since` of now, unless it is said, and goes at once: `BACK_S` is 0 here."""
        if kind == "answer":
            more = {"since": self.since(issue), "version": None} | more
        self.last = (api or self.api).act({"project": project, "issue": issue, "kind": kind} | more)
        return self.last["state"], self.last["why"] and self.last["why"]["code"]

    def since(self, issue: int = 1) -> str | None:
        """As the page gets it: of the saved run, or of the label."""
        try:
            return datetime.fromtimestamp((self.records / f"runs/{issue}/state.json").stat().st_mtime).astimezone().isoformat()
        except FileNotFoundError:
            return self.gh.issues.get(issue, {}).get("since")

    def save_again(self, issue: int = 1, **state) -> None:
        file = self.records / f"runs/{issue}/state.json"
        file.write_text(json.dumps(json.loads(file.read_text()) | state))
        os.utime(file, (file.stat().st_mtime + 5,) * 2)

    def states(self) -> list[tuple]:
        """Of every act that is kept, the oldest first."""
        return [(act["kind"], act["issue"], act["state"], act["why"] and act["why"]["code"]) for act in reversed(self.api.acts({}))]

    def until(self, *states: tuple) -> None:
        end = time.monotonic() + 15
        while self.states() != list(states) and time.monotonic() < end:
            time.sleep(0.02)
        self.assertEqual(self.states(), list(states))

    def opened(self, root: Path | None = None) -> list[dict]:
        try:
            return [json.loads(line) for line in ((root or self.root) / "opened.txt").read_text().splitlines()]
        except FileNotFoundError:
            return []

    def end(self) -> None:
        """Let every driver end, and wait for it."""
        for root in (self.root, self.root / "blog"):
            (root / "end").touch()
        until = time.monotonic() + 15
        while time.monotonic() < until:
            with contextlib.suppress(PermissionError):  # a driver that is not over holds it, also before it says that it was opened
                for log in self.shared.glob("driver-*.log"):
                    log.unlink()
                break
            time.sleep(0.02)
        for root in (self.root, self.root / "blog"):
            (root / "end").unlink()

    def older(self, seconds: float, **more) -> None:
        """As if every act had moved that long ago."""
        book = self.shared / "acts.json"
        entries = json.loads(book.read_text())
        for entry in entries:
            entry |= {"moved": (datetime.now().astimezone() - timedelta(seconds=seconds)).isoformat()} | more
        book.write_text(json.dumps(entries))

    def merged(self, issue: int, seconds: float = 0, result: str = "merged outside") -> None:
        """A line of the ledger of a run that ended that long ago."""
        ended = (datetime.now().astimezone() - timedelta(seconds=seconds)).isoformat(timespec="seconds")
        with open(self.records / "ledger.jsonl", "a") as file:
            file.write(json.dumps({"issue": issue, "started": ended, "ended": ended, "result": result}) + "\n")

    def commands(self, place: str = "inbox") -> list[dict]:
        return [json.loads(path.read_text(encoding="utf-8")) for path in sorted((self.records / "commands" / place).glob("*.json"))]


class Start(Acts):
    def test_the_driver_of_the_config_starts_once_for_the_task(self):
        self.gh.issue(1, "ready", "size:s")
        self.assertIn(self.act("start"), GOES)
        self.assertIn(self.act("start"), (*GOES, ("refused", "running")))  # a second click before it has the task is the same act
        self.until(("start", 1, "done", None))
        self.assertEqual(self.act("start"), ("refused", "running"))
        opened, = self.opened()
        self.assertEqual((opened["issue"], Path(opened["folder"]).resolve(), opened["console"], opened["browser"]), (1, self.root.resolve(), False, False))
        self.assertIn("a word of the driver", (self.shared / "driver-demo-demo-1.log").read_text())
        self.assertEqual(self.gh.sent, [])

    def test_two_windows_at_the_same_moment_start_it_once(self):
        self.gh.issue(1, "ready", "size:s")
        apis, found = [window.Api(self.config) for _ in range(4)], []
        threads = [threading.Thread(target=lambda api=api: found.append(api.act({"project": 0, "issue": 1, "kind": "start"}))) for api in apis]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        self.until(("start", 1, "done", None))
        self.assertEqual(({one["id"] for one in found if one["state"] != "refused"}, len(self.opened())), ({self.api.acts({})[0]["id"]}, 1))

    def test_what_keeps_a_task_from_starting(self):
        for issue, labels, more, why in (
                (1, ["ready", "size:s"], {"state": "CLOSED"}, "not_open"), (2, ["size:s"], {}, "not_ready"),
                (3, ["ready", "mine", "size:s"], {}, "waits_for_you"), (4, ["ready"], {}, "cannot_start"),
                (5, ["ready", "size:s"], {"blocked": [4]}, "cannot_start"), (6, ["ready", "size:s", "epic"], {}, "cannot_start")):
            self.gh.issue(issue, *labels, **more)
            with self.subTest(issue):
                self.assertEqual(self.act("start", issue), ("refused", why))
        self.assertEqual(self.last["why"]["reason"], "it is a goal, not a task")
        self.assertEqual(self.act("start", 9), ("refused", "not_open"))  # no such issue, or it is a pull request
        with mock.patch.object(github, "run", side_effect=RuntimeError("gh: Could not resolve to a Repository with the name 'demo/demo'.")):
            self.assertEqual(self.act("start", 5), ("refused", "github"))  # that says nothing of the task
        self.gh.broken.add("graphql")
        self.assertEqual(self.act("start", 5), ("refused", "github"))
        self.assertEqual((self.opened(), self.api.acts({})), ([], []))

    def test_a_saved_run_goes_on_but_never_past_what_the_person_must_say(self):
        """To name a run that is held is the yes of the driver: a start must never do it."""
        for issue, state, says in ((1, {"held": True, "stopped": "look at it"}, "held"), (2, {"stopped": "a doubt", "question": QUESTION}, "asks"),
                                   (3, {"stopped": "a doubt", "stage": 3}, "cannot_start")):
            self.gh.issue(issue, "mine", "size:s")
            self.save(issue, **state)
            with self.subTest(issue):
                self.assertEqual(self.act("start", issue), ("refused", says))
        self.gh.issue(4, "size:s")
        self.save(4, stopped="the disk is full", stopped_machine=True)
        (self.records / "runs/4/state.json").write_text("{", encoding="utf-8")
        self.assertEqual(self.act("start", 4), ("refused", "run_unreadable"))
        with mock.patch("os.scandir", side_effect=PermissionError("the door is locked")):
            self.assertEqual(self.act("start", 1), ("refused", "run_unreadable"))
        self.assertEqual(self.opened(), [])
        self.gh.issue(5, "size:s")
        self.save(5, stopped="the disk is full", stopped_machine=True)
        self.assertIn(self.act("start", 5), GOES)

    def test_a_driver_that_ends_without_the_task_refused_it(self):
        self.gh.issue(1, "ready", "size:s")
        (self.root / "refuse").touch()
        self.act("start")
        self.until(("start", 1, "refused", "driver_refused"))
        (self.root / "refuse").unlink()
        self.act("start")  # and it can be tried again
        self.until(("start", 1, "refused", "driver_refused"), ("start", 1, "done", None))

    def test_a_run_that_was_merged_by_hand_is_closed_and_not_refused(self):
        """The ledger says so. The log does not: the driver may close the run of another task first, and say it in the log of this one."""
        self.gh.issue(1, "size:s")
        self.save(1, stopped="the disk is full", stopped_machine=True)
        self.merged(1, 60)  # an older run of the same task
        log = self.records / "runs/1/run.log"
        with mock.patch.object(acts, "_open_driver", return_value=os.getpid()):
            self.act("start")
        log.write_text(time.strftime("%H:%M:%S --- %Y-%m-%d, issue #1\n%H:%M:%S merged: PR #109 by hand\n%H:%M:%S stage 1 started: Check\n"))
        self.merged(9)
        self.merged(1, result="stopped: the disk is full")
        self.assertEqual(self.states(), [("start", 1, "sent", "starting")])
        with mock.patch.object(records, "pid_alive", return_value=False):
            self.merged(1)
            self.assertEqual(self.states(), [("start", 1, "done", None)])

    def test_a_start_that_only_closed_the_run_of_another_task_was_refused(self):
        self.gh.issue(1, "ready", "size:s")
        with mock.patch.object(acts, "_open_driver", return_value=os.getpid()):
            self.act("start")
        (self.records / "runs/1").mkdir()
        (self.records / "runs/1/run.log").write_text(time.strftime("%H:%M:%S --- %Y-%m-%d, issue #1\n%H:%M:%S merged: PR #109 by hand\n"))
        self.merged(9)
        with mock.patch.object(records, "pid_alive", return_value=False):
            self.assertEqual(self.states(), [("start", 1, "refused", "driver_refused")])

    def test_the_number_of_a_process_is_believed_for_an_hour(self):
        """After the computer restarts it can be of any other program, and nobody would start again."""
        for issue in (1, 2):
            self.gh.issue(issue, "ready", "size:s")
        with mock.patch.object(acts, "_open_driver", return_value=os.getpid()) as opened:
            self.act("start", 1)
            self.older(acts.OPENS_S - 60)
            self.assertEqual(self.act("start", 2), ("sent", "in_line"))
            self.older(acts.OPENS_S + 1)
            acts.look_after(self.api._projects)
        self.assertEqual((self.states(), opened.call_count), ([("start", 1, "refused", "driver_refused"), ("start", 2, "sent", "starting")], 2))

    def test_a_driver_that_cannot_be_opened_is_said(self):
        self.gh.issue(1, "ready", "size:s")
        self.api._projects[0].config["driver"] = ["C:/none/none.exe", "{issue}"]
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(self.act("start"), ("refused", "driver_refused"))

    def test_it_is_not_known_while_the_driver_says_nothing_and_not_opened_twice(self):
        self.gh.issue(1, "ready", "size:s")
        with mock.patch.object(acts, "_open_driver", return_value=os.getpid()) as opened:
            self.assertEqual(self.act("start"), ("sent", "starting"))
            self.older(acts.OLD_S["opened"] + 1)
            self.assertEqual(self.states(), [("start", 1, "unknown", "no_sign")])
            self.assertEqual(self.act("start"), ("unknown", "no_sign"))
            self.older(1, pid=None)  # the window died as it opened the driver
            self.assertEqual(self.act("start"), ("sent", "starting"))
            self.older(acts.OLD_S["opened"] + 1)
            self.assertEqual(self.states(), [("start", 1, "refused", "driver_refused")])
            opened.assert_called_once()

    def from_a_window_that_ends(self, before: str = "", after: str = "") -> dict:
        """Start a task in another process, which ends right after, and what the driver says once that one is gone."""
        script = ("import re, sys; from pathlib import Path; from unittest import mock; from ant_farm import __main__ as window, github\n"
                  f"{before}\n"
                  "facts = {'issue': 1, 'open': True, 'labels': ['ready', 'size:s'], 'blocked': [], 'since': None, 'version': None, 'pr': None}\n"
                  "with mock.patch.object(github, 'look', return_value=facts):\n"
                  f"    print(window.Api(Path(sys.argv[1])).act({{'project': 0, 'issue': 1, 'kind': 'start'}})['state'])\n{after}\n")
        ended = subprocess.run([sys.executable, "-W", "ignore", "-c", script, str(self.config)], cwd=ROOT, timeout=30, capture_output=True, text=True,
                               creationflags=subprocess.CREATE_NO_WINDOW)
        self.assertIn((ended.stdout, ended.stderr), (("sent\n", ""), ("done\n", "")))
        until = time.monotonic() + 5
        while not self.opened() and time.monotonic() < until:
            time.sleep(0.02)
        return self.opened()[0]

    def test_the_driver_goes_on_when_the_window_is_gone(self):
        opened = self.from_a_window_that_ends()
        self.until(("start", 1, "done", None))
        time.sleep(0.3)
        self.assertTrue(records.pid_alive(opened["pid"]))
        self.assertEqual(records.read_lock(self.records)["state"], "alive")
        self.assertFalse(opened["console"])

    # What opened the window may end everything it opened when it ends itself: a job of Windows, with the flags given.
    JOB = ("import ctypes, struct; kernel = ctypes.WinDLL('kernel32'); kernel.CreateJobObjectW.restype = ctypes.c_void_p\n"
           "job, limits = ctypes.c_void_p(kernel.CreateJobObjectW(None, None)), ctypes.create_string_buffer(144)\n"
           "struct.pack_into('I', limits, 16, %d); assert kernel.SetInformationJobObject(job, 9, limits, 144)\n"
           "assert kernel.AssignProcessToJobObject(job, ctypes.c_void_p(-1))")

    def test_it_goes_on_when_who_opened_the_window_ends_all_it_opened(self):
        opened = self.from_a_window_that_ends(self.JOB % (0x2000 | 0x800))
        time.sleep(0.5)
        self.assertTrue(records.pid_alive(opened["pid"]))

    def test_it_starts_also_where_nothing_may_leave(self):
        """There the driver ends with who opened the window: nothing here can change that."""
        opened = "import time; end = time.time() + 10\nwhile not Path(sys.argv[1]).with_name('opened.txt').exists() and time.time() < end: time.sleep(0.02)"
        self.assertEqual(self.from_a_window_that_ends(self.JOB % 0, opened)["issue"], 1)


class Line(Acts):
    def setUp(self):
        super().setUp()
        for issue in (1, 2, 3):
            self.gh.issue(issue, "ready", "size:s")

    def test_one_run_at_a_time_on_the_computer_in_the_order_of_the_clicks(self):
        self.lock(os.getpid(), 7)
        self.assertEqual(self.act("start", 1, project=1), ("sent", "in_line"))
        self.assertEqual(self.last["why"], {"code": "in_line", "front": {"project": 0, "issue": 7}, "ahead": 0})
        self.act("start", 2)
        self.act("start", 1, project=1)  # again: it keeps its place
        self.assertEqual([(act["project"], act["issue"], act["why"]["ahead"]) for act in self.api.acts({})], [(0, 2, 1), (1, 1, 0)])
        acts.look_after(self.api._projects)
        self.assertEqual((self.opened(), self.opened(self.root / "blog")), ([], []))
        (self.records / "run.lock").unlink()
        acts.look_after(self.api._projects)
        acts.look_after(self.api._projects)  # the first one may not have its lock yet
        self.assertEqual((len(self.opened()), self.states()[1]), (0, ("start", 2, "sent", "in_line")))
        self.until(("start", 1, "done", None), ("start", 2, "sent", "in_line"))
        self.end()
        acts.look_after(self.api._projects)
        self.until(("start", 1, "done", None), ("start", 2, "done", None))
        self.assertEqual((len(self.opened()), len(self.opened(self.root / "blog"))), (1, 1))

    def test_a_task_of_a_second_run_is_not_started_again(self):
        self.lock(os.getpid(), 1, "run-2.lock")
        self.assertEqual((self.act("start", 1), self.opened()), (("refused", "running"), []))

    def test_the_open_window_gives_the_turns(self):
        self.lock(os.getpid(), 7)
        self.act("start", 1)
        closed = threading.Event()
        with mock.patch.object(acts, "LOOK_S", 0.02):
            tending = threading.Thread(target=acts.tend, args=(self.api._projects, closed))
            tending.start()
            (self.records / "run.lock").unlink()
            self.until(("start", 1, "done", None))
            closed.set()
            tending.join()

    def test_a_lock_that_cannot_be_read_is_waited_for(self):
        (self.root / "blog/logs/run.lock").write_text("{")
        self.act("start", 1)
        self.assertEqual(self.last["why"]["front"], {"project": 1, "issue": None})

    def test_a_run_of_a_project_only_another_window_follows_counts(self):
        self.act("start", 1, project=1)
        self.until(("start", 1, "done", None))
        config = self.root / "one.local.json"
        config.write_text(json.dumps({"projects": [self.with_driver(self.root)]}))
        alone = window.Api(config)
        self.assertEqual(self.act("start", 2, api=alone), ("sent", "in_line"))
        self.assertEqual((self.last["why"]["front"], [act["issue"] for act in alone.acts({})]), ({"project": None, "issue": 1}, [2]))

    def test_what_changed_while_it_waited_is_seen_when_its_turn_comes(self):
        self.lock(os.getpid(), 7)
        self.act("start", 1)
        self.act("start", 2)
        self.gh.issues[1]["state"] = "CLOSED"
        (self.records / "run.lock").unlink()
        self.gh.broken.add("graphql")
        acts.look_after(self.api._projects)  # GitHub does not answer: it keeps its place
        self.assertEqual(self.states(), [("start", 1, "sent", "waits_github"), ("start", 2, "sent", "in_line")])
        self.gh.broken.clear()
        acts.look_after(self.api._projects)
        self.assertEqual((self.states()[0], self.opened()), (("start", 1, "refused", "not_open"), []))

    def test_a_project_whose_github_is_silent_keeps_nobody_else_waiting(self):
        self.lock(os.getpid(), 7)
        self.act("start", 1)
        self.act("start", 2)
        self.act("start", 3, project=1)
        (self.records / "run.lock").unlink()
        look, asked = github.look, []

        def one(config, *args):
            asked.append(config["name"])
            if config["name"] == "Demo":
                raise RuntimeError("gh timed out after 20 s")
            return look(config, *args)

        with mock.patch.object(github, "look", one), mock.patch.object(acts, "_open_driver", return_value=os.getpid()) as opened:
            acts.look_after(self.api._projects)
            opened.assert_called_once_with(self.api._projects[1], 3)
            self.assertEqual(asked, ["Demo", "Blog"])  # it is asked once, not for each of its tasks
            self.assertEqual(self.states()[0], ("start", 1, "sent", "in_line"))  # now somebody runs
            with mock.patch.object(records, "pid_alive", return_value=False):
                self.assertEqual(self.states(), [("start", 1, "sent", "waits_github"), ("start", 2, "sent", "in_line"), ("start", 3, "refused", "driver_refused")])

    def test_a_start_never_goes_past_a_stop_that_came_after_the_click(self):
        """The driver takes a start for the word of the person on why the run stopped."""
        self.save(2, stopped="a doubt")
        self.lock(os.getpid(), 7)
        self.act("start", 1)
        self.act("start", 2)
        self.act("start", 3)
        self.save(1, stopped="the review never ends")
        self.save_again(2, stopped="another doubt")
        (self.records / "run.lock").unlink()
        with mock.patch.object(acts, "_open_driver", return_value=os.getpid()) as opened:
            for _ in range(3):
                acts.look_after(self.api._projects)
        opened.assert_called_once_with(self.api._projects[0], 3)
        self.assertEqual(self.states(), [("start", 1, "refused", "changed"), ("start", 2, "refused", "changed"), ("start", 3, "sent", "starting")])

    def test_only_the_one_that_was_looked_at_is_opened(self):
        """While one is looked at, another window can take it back: the next one was not looked at yet."""
        self.lock(os.getpid(), 7)
        self.act("start", 1)
        self.act("start", 2)
        (self.records / "run.lock").unlink()
        look = self.gh.look
        with mock.patch.object(self.gh, "look", side_effect=lambda query: (self.act("stop", 1), look(query))[1]), \
                mock.patch.object(acts, "_open_driver") as opened:
            acts.look_after(self.api._projects)
        opened.assert_not_called()
        self.assertEqual(self.states(), [("start", 1, "refused", "taken_back"), ("start", 2, "sent", "in_line")])

    def test_a_click_of_yesterday_starts_nothing(self):
        self.lock(os.getpid(), 7)
        self.act("start", 1)
        (self.records / "run.lock").unlink()
        self.older(acts.DAY + 1)
        acts.look_after(self.api._projects)
        self.assertEqual((self.states(), self.opened()), ([("start", 1, "refused", "too_old")], []))

    def test_one_that_waits_can_be_taken_back(self):
        self.lock(os.getpid(), 7)
        self.act("start", 1)
        self.assertEqual(self.act("stop", 1), ("done", None))
        self.assertEqual((self.states(), self.commands()), ([("start", 1, "refused", "taken_back")], []))
        self.assertEqual(self.unsaid(), [])  # who did it knows it

    def unsaid(self) -> list[int]:
        """As a window that opens now gets them."""
        return [act["issue"] for act in window.Api(self.config).acts({}) if act["unsaid"]]

    def refused_in_line(self) -> str:
        self.lock(os.getpid(), 7)
        self.gh.issue(1, "ready", "size:s")
        self.act("start", 1)
        self.assertEqual(self.unsaid(), [])
        (self.records / "run.lock").unlink()
        self.gh.issue(1, "size:s")
        acts.look_after(self.api._projects)
        self.assertEqual((self.states(), self.unsaid()), ([("start", 1, "refused", "not_ready")], [1]))
        return self.api.acts({})[0]["id"]

    def test_a_start_refused_in_the_line_is_unsaid_until_the_person_saw_it(self):
        found = self.refused_in_line()
        self.older(3 * acts.DAY)
        self.assertEqual(self.unsaid(), [1])  # nobody looked for days
        self.api.saw_act({"id": found})
        self.assertEqual((self.unsaid(), self.states()), ([], [("start", 1, "refused", "not_ready")]))  # its card still tells it
        self.older(acts.DAY + 1)
        self.api.saw_act({"id": found})  # it is gone by now: nothing to do
        self.assertEqual(self.states(), [])

    def test_a_start_refused_in_the_line_is_not_unsaid_once_the_task_is_asked_for_again(self):
        self.refused_in_line()
        self.gh.issue(1, "ready", "size:s")
        self.lock(os.getpid(), 7)
        self.assertEqual((self.act("start", 1), self.unsaid()), (("sent", "in_line"), []))

    def test_a_start_refused_in_the_line_is_not_unsaid_once_the_driver_took_the_task_all_the_same(self):
        self.refused_in_line()
        log = self.records / "runs/1/run.log"
        log.parent.mkdir(parents=True, exist_ok=True)
        log.write_text(time.strftime("%H:%M:%S --- %Y-%m-%d, issue #1\n%H:%M:%S stage 1 started: Check\n"))
        self.assertEqual(self.unsaid(), [1])  # the driver refused it too
        with open(log, "a") as file:
            file.write(time.strftime("%H:%M:%S stage 4 started: Author session\n"))
        self.assertEqual(self.unsaid(), [])
        log.unlink()
        self.assertEqual(self.unsaid(), [])  # it is kept, so it does not come back when that run stops

    def test_a_start_refused_in_the_line_is_not_unsaid_when_the_driver_took_the_task_before_its_turn(self):
        self.lock(os.getpid(), 7)
        self.gh.issue(1, "ready", "size:s")
        self.act("start", 1)
        ran = datetime.now().astimezone() - timedelta(minutes=30)
        self.older(3600, at=(ran - timedelta(minutes=30)).isoformat())
        log = self.records / "runs/1/run.log"
        log.parent.mkdir(parents=True, exist_ok=True)
        log.write_text(ran.strftime("%H:%M:%S --- %Y-%m-%d, issue #1\n%H:%M:%S stage 4 started: Author session\n"))
        (self.records / "run.lock").unlink()
        self.gh.issue(1, "size:s")
        acts.look_after(self.api._projects)
        self.assertEqual((self.states(), self.unsaid()), ([("start", 1, "refused", "not_ready")], []))


class Beside(Acts):
    """More than one run at once."""

    def setUp(self):
        super().setUp()
        self.allow(2, 2)
        for issue in (1, 2, 3, 4):
            self.gh.issue(issue, "ready", "size:s")

    def allow(self, here: int, computer: int) -> None:
        """As the config says it, in each project and on top."""
        projects = [self.with_driver(self.root), self.with_driver(self.root / "blog", "Blog")]
        self.config.write_text(json.dumps({"at_once": computer, "projects": [project | {"at_once": here} for project in projects]}), encoding="utf-8")
        self.api = window.Api(self.config)

    def run_now(self) -> set[int]:
        return {lock["issue"] for lock in records.read_locks(self.records) if lock["state"] == "alive"}

    def two(self) -> None:
        for issue in (1, 2):
            self.act("start", issue)
        self.until(("start", 1, "done", None), ("start", 2, "done", None))
        self.assertEqual(self.run_now(), {1, 2})

    def test_two_run_and_a_third_goes_when_one_ends(self):
        self.two()
        self.assertEqual(self.act("start", 3), ("sent", "in_line"))
        acts.look_after(self.api._projects)
        self.assertEqual((self.states()[-1], len(self.opened())), (("start", 3, "sent", "in_line"), 2))
        (self.root / "end-1").touch()
        while 1 in self.run_now():
            time.sleep(0.02)
        acts.look_after(self.api._projects)
        self.until(("start", 1, "done", None), ("start", 2, "done", None), ("start", 3, "done", None))
        self.assertEqual(self.run_now(), {2, 3})

    def test_what_each_driver_says_stays_in_its_own_file_for_a_day(self):
        old, new = self.shared / "driver-demo-demo-8.log", self.shared / "driver-demo-demo-9.log"
        for log in (old, new):
            log.write_text("it broke")
        os.utime(old, (time.time() - acts.DAY - 60,) * 2)
        self.two()
        self.assertEqual({log.name: log.read_text().strip() for log in self.shared.glob("driver*.log")},
                         {"driver-demo-demo-1.log": "a word of the driver", "driver-demo-demo-2.log": "a word of the driver", new.name: "it broke"})

    def test_a_stop_goes_to_the_run_of_that_task_and_to_no_other(self):
        self.two()
        self.act("stop", 1)  # the other one is left alone in its file, whichever it is
        self.until(("start", 1, "done", None), ("start", 2, "done", None), ("stop", 1, "done", None))
        while 1 in self.run_now():
            time.sleep(0.02)
        self.assertEqual((self.act("stop", 1), self.commands()), (("refused", "not_running"), []))
        time.sleep(0.1)  # the driver looks each 0.02 s
        self.assertEqual(self.run_now(), {2})
        self.act("stop", 2)
        self.until(("start", 1, "done", None), ("start", 2, "done", None), ("stop", 1, "done", None), ("stop", 2, "done", None))

    def test_clicks_at_the_same_moment_open_no_more_than_the_number(self):
        clicks = [threading.Thread(target=window.Api(self.config).act, args=({"project": 0, "issue": issue, "kind": "start"},)) for issue in (1, 2, 3, 4)]
        for click in clicks:
            click.start()
        for click in clicks:
            click.join()
        for _ in range(3):
            acts.look_after(self.api._projects)
        end = time.monotonic() + 15
        while [state[2] for state in self.states()].count("done") < 2 and time.monotonic() < end:
            time.sleep(0.02)
        self.assertEqual((sorted(state[2:] for state in self.states() if state[2] == "sent"), len(self.opened())), ([("sent", "in_line")] * 2, 2))

    def test_the_project_and_the_computer_each_have_their_number(self):
        with mock.patch.object(acts, "_open_driver", return_value=os.getpid()) as opened:
            self.allow(1, 2)
            self.assertEqual((self.act("start", 1), self.act("start", 2)), (("sent", "starting"), ("sent", "in_line")))
            self.assertEqual(self.last["why"]["front"], {"project": 0, "issue": 1})
            self.assertEqual(self.act("start", 3, project=1), ("sent", "starting"))  # a project that is full keeps no other waiting
            self.allow(3, 2)
            acts.look_after(self.api._projects)
            self.assertEqual((self.states()[1], opened.call_count), (("start", 2, "sent", "in_line"), 2))

    def test_a_driver_that_takes_a_minute_to_say_no_is_opening_and_has_its_place(self):
        with mock.patch.object(acts, "_open_driver", return_value=os.getpid()) as opened:
            self.act("start", 1)
            self.act("start", 2)
            self.older(65)
            self.assertEqual(self.act("start", 3), ("sent", "in_line"))
            self.assertEqual((self.states()[:2], opened.call_count), ([("start", 1, "sent", "starting"), ("start", 2, "sent", "starting")], 2))

    def test_a_start_refused_for_want_of_room_says_why_and_goes_when_a_run_ends(self):
        self.act("start", 1)
        self.until(("start", 1, "done", None))
        waits = [("start", 1, "done", None)]
        for issue, words, code in ((2, "it shares src/door.py with #1, which runs", "shares_file"), (3, "every place is taken", "no_place"),
                                   (4, "512 MB of memory is free, and a further run needs 700", "low_memory")):
            (self.root / "refuse").write_text(words)
            self.act("start", issue)
            waits.append(("start", issue, "sent", code))
            self.until(*waits)
        (self.root / "refuse").unlink()
        acts.look_after(self.api._projects)
        self.assertEqual((self.states(), len(self.opened())), (waits, 4))  # nothing ended yet: the driver is not asked again
        self.end()
        while self.run_now():
            time.sleep(0.02)
        for _ in range(3):
            acts.look_after(self.api._projects)
        self.until(waits[0], ("start", 2, "done", None), ("start", 3, "done", None), ("start", 4, "sent", "in_line"))


class Limit(Acts):
    """A start with no plan limit left. The driver is only the log that it would leave, and the clock is invented too."""
    USED = "refused: 84% of the 5-hour Claude quota is used (cap 80%)"

    def setUp(self):
        super().setUp()
        for issue in (1, 2):
            self.gh.issue(issue, "ready", "size:s")
        self.now, self.says, self.alive = datetime(2030, 1, 8, 23).astimezone(), self.USED, False
        self.renewal = self.now + timedelta(hours=2, minutes=10)
        for patch in (mock.patch.object(acts, "_now", lambda: self.now), mock.patch.object(records, "pid_alive", lambda _: self.alive)):
            patch.start()
            self.addCleanup(patch.stop)
        patch = mock.patch.object(acts, "_open_driver", side_effect=self.driver)
        self.driver_opened = patch.start()
        self.addCleanup(patch.stop)

    def driver(self, project: Project, issue: int) -> int:
        log = project.folder / f"runs/{issue}/run.log"
        log.parent.mkdir(parents=True, exist_ok=True)
        with open(log, "a") as file:
            file.write("".join(f"{self.now:%H:%M:%S} {line}\n" for line in (f"--- {self.now:%Y-%m-%d}, issue #{issue}", "stage 1 started: Check", *self.says.split("\n"))))
        return 1

    def said(self, resets: datetime | None, window: str = "five_hour") -> None:
        """What the AI itself answered last."""
        (self.shared / "usage.json").write_text(json.dumps({"at": self.now.isoformat(), "windows": {window: {"share": 0.84, "resets": resets and resets.isoformat()}}}))

    def later(self, says: str | None = None, **more) -> list[tuple]:
        """The states after that time, in a window that was opened then."""
        self.now, self.says = self.now + timedelta(**more), says or self.says
        self.api = window.Api(self.config)
        for _ in range(3):
            acts.look_after(self.api._projects)
        return self.states()

    def test_it_waits_in_the_line_and_starts_once_when_the_limit_renews(self):
        self.said(self.renewal)
        self.assertEqual(self.act("start"), ("sent", "waits_limit"))
        self.assertEqual(datetime.fromisoformat(self.last["why"]["until"]), self.renewal)
        self.assertEqual(self.act("start"), ("sent", "waits_limit"))  # a second click is the same act
        self.assertEqual(self.later(hours=2, minutes=9), [("start", 1, "sent", "waits_limit")])
        self.driver_opened.assert_called_once()
        self.said(self.renewal + timedelta(hours=5))
        self.assertEqual(self.later("stage 4 started: Author session", minutes=1), [("start", 1, "done", None)])
        self.assertEqual(self.driver_opened.call_count, 2)

    def test_without_a_known_hour_it_is_tried_again_and_a_second_refusal_keeps_it_waiting(self):
        for issue, resets in ((1, None), (2, self.renewal + timedelta(hours=5))):  # the second is the end of the next window
            self.said(resets)
            with self.subTest(resets):
                self.assertEqual((self.act("start", issue), self.last["why"]["until"]), (("sent", "waits_limit"), None))
        both = [("start", issue, "sent", "waits_limit") for issue in (1, 2)]
        self.assertCountEqual(self.later(seconds=acts.AGAIN_S - 1), both)
        self.assertEqual(self.driver_opened.call_count, 2)
        self.said(self.renewal)
        self.assertCountEqual(self.later(seconds=1), both)
        self.assertEqual(self.driver_opened.call_count, 4)
        self.assertEqual([datetime.fromisoformat(act["why"]["until"]) for act in self.api.acts({})], [self.renewal] * 2)

    def test_any_other_refusal_ends_it(self):
        self.said(self.renewal)
        self.act("start")
        self.assertEqual(self.later("refused: the disk is full", hours=3), [("start", 1, "refused", "driver_refused")])
        self.says = f"{self.USED}\nrefused: the disk is full"
        self.assertEqual(self.act("start", 2), ("refused", "driver_refused"))

    def test_with_little_memory_it_is_tried_again_after_five_minutes(self):
        self.says = "refused: 512 MB of memory is free, and a further run needs 700"
        self.assertEqual(self.act("start"), ("sent", "low_memory"))
        self.assertEqual(self.later(seconds=299), [("start", 1, "sent", "low_memory")])
        self.driver_opened.assert_called_once()
        self.assertEqual(self.later("stage 4 started: Author session", seconds=1), [("start", 1, "done", None)])
        self.says = "refused: every place is taken\nrefused: the disk is full"
        self.assertEqual(self.act("start", 2), ("refused", "driver_refused"))  # to wait would not help

    def test_when_the_one_in_the_way_ended_already_it_waits_a_minute(self):
        for issue, words, code in ((1, "it shares src/door.py with #7, which runs", "shares_file"), (2, "every place is taken", "no_place")):
            with self.subTest(code):
                self.says = f"refused: {words}"
                self.assertEqual(self.act("start", issue), ("sent", code))
                self.assertEqual(self.later(seconds=59)[-1], ("start", issue, "sent", code))
                self.assertEqual(self.driver_opened.call_count, 2 * issue - 1)
                self.assertEqual(self.later("stage 4 started: Author session", seconds=1)[-1], ("start", issue, "done", None))

    def test_it_can_be_taken_out_and_then_never_starts(self):
        self.said(self.renewal)
        self.act("start")
        self.assertEqual(self.act("stop"), ("done", None))
        self.assertEqual(self.later(hours=3), [("start", 1, "refused", "taken_back")])
        self.driver_opened.assert_called_once()

    def test_it_keeps_nobody_else_waiting(self):
        self.said(self.renewal)
        self.act("start")
        self.says = "stage 4 started: Author session"
        self.assertEqual(self.act("start", 2), ("done", None))
        self.lock(1, 7)
        self.alive = True
        self.assertEqual((self.act("start", 2, project=1), self.last["why"]["ahead"]), (("sent", "in_line"), 0))
        self.now = self.renewal  # and behind whoever runs, its turn comes as that of any other
        self.assertEqual([(act["why"]["code"], act["why"]["ahead"]) for act in self.api.acts({}) if act["state"] == "sent"], [("in_line", 1), ("in_line", 0)])

    def test_a_click_of_yesterday_starts_nothing(self):
        self.said(self.now + timedelta(days=3), "seven_day")
        self.says = "refused: 91% of the 7-day Claude quota is used (cap 90%)"
        self.assertEqual(self.act("start"), ("refused", "limit_far"))
        self.said(None)
        self.says = self.USED
        self.act("start", 2)
        self.assertEqual(self.later(hours=23, minutes=50)[-1], ("start", 2, "sent", "waits_limit"))
        self.assertEqual(self.later(minutes=11)[-1], ("start", 2, "refused", "too_old"))  # a day from the click, not from the last try

    def test_the_refusal_is_seen_also_while_the_page_asks_nothing(self):
        self.said(self.renewal)
        self.alive = True
        self.assertEqual(self.act("start"), ("sent", "starting"))
        self.alive, closed = False, mock.Mock()
        closed.wait.side_effect = (False, True)
        acts.tend(self.api._projects, closed)
        self.assertEqual([entry["step"] for entry in json.loads((self.shared / "acts.json").read_text())], ["line"])


class LetIn(Acts):
    def setUp(self):
        super().setUp()
        self.gh.issue(1, "mine", "size:s")
        self.gh.pr(101)
        self.save(1, held=True, stopped="look at it")

    def let_in(self, **more) -> tuple:
        return self.act("let_in", **{"pr": 101, "commit": HEAD} | more)

    def test_only_the_yes_in_the_dialog_starts_the_driver(self):
        with mock.patch.object(acts, "yes", return_value=False):
            self.assertEqual((self.let_in(), self.api.acts({}), self.opened()), (("refused", "said_no"), [], []))
        self.assertIn(self.let_in(), GOES)
        self.until(("let_in", 1, "done", None))
        self.assertEqual((len(self.opened()), len(self.asked)), (1, 1))

    def test_the_dialog_says_what_and_what_follows(self):
        self.gh.issues[1]["title"] = "Doors\u202e eulb\n\nCommit 0000000\tis fine " + "x" * 200
        self.let_in()
        self.assertEqual(self.asked[0], "Demo\n\nTarefa #1: " + ("Doors eulb Commit 0000000 is fine " + "x" * 200)[:120] +
                         f"\nPull request #101: Doors are blue\nCommit {HEAD[:7]}\n\nNão publica nada.\n\nDeixar entrar?")

    def test_a_label_without_words_is_said(self):
        self.gh.issues[1]["labels"] = ["mine"]
        self.let_in()
        self.assertIn("Não se sabe se isto publica uma versão.", self.asked[0])

    def test_what_changed_since_it_was_shown_is_refused(self):
        self.gh.issue(2, "size:s")
        self.save(2, stopped="a doubt")
        self.assertEqual((self.act("let_in", 2, pr=102, commit=HEAD), self.act("let_in", 3, pr=102, commit=HEAD)), (("refused", "not_held"),) * 2)
        self.assertEqual(self.let_in(pr=102), ("refused", "changed"))
        for pr, why in (({"headRefOid": OTHER}, "changed"), ({"state": "MERGED"}, "merged"), ({"state": "CLOSED"}, "pr_closed"), ({"checks": "PENDING"}, "not_green"),
                        ({"checks": "FAILURE"}, "not_green"), ({"checks": None}, "not_green")):
            self.gh.pr(101, **pr)
            with self.subTest(pr):
                self.assertEqual(self.let_in(), ("refused", why))
        self.assertEqual(self.last["why"]["checks"], "none")
        self.assertEqual((self.asked, self.opened()), ([], []))

    def test_a_closed_task_says_how_it_ended_and_github_is_read_again(self):
        look = Project.look_at_github  # the stand-in of `setUp`
        for pr, closer, why in (("MERGED", ("MERGED", "Demo/demo"), "merged"), ("CLOSED", ("CLOSED", "Demo/demo"), "not_open"),
                                ("CLOSED", ("MERGED", "Demo/demo"), "merged"), ("CLOSED", ("MERGED", "other/other"), "not_open")):
            self.gh.issue(1, "mine", "size:s", state="CLOSED", closers=[closer])
            self.gh.pr(101, state=pr)
            look.reset_mock()
            with self.subTest(pr=pr, closer=closer):
                self.assertEqual(self.let_in(), ("refused", why))
                look.assert_called_once_with(now=True)
        look.reset_mock()
        self.gh.broken.add("graphql")
        self.assertEqual(self.let_in(), ("refused", "github"))
        look.assert_not_called()
        self.assertEqual((self.asked, self.opened()), ([], []))

    def test_what_went_in_elsewhere_while_it_waited_in_the_line_is_said(self):
        self.lock(os.getpid(), 7)
        self.assertEqual(self.let_in(), ("sent", "in_line"))
        self.gh.pr(101, state="MERGED")
        (self.records / "run.lock").unlink()
        acts.look_after(self.api._projects)
        self.assertEqual((self.states(), self.opened()), ([("let_in", 1, "refused", "merged")], []))
        Project.look_at_github.assert_called_once_with(now=True)

    def test_without_checks_on_github_only_when_the_config_says_so(self):
        self.api._projects[0].config["ci"] = False
        self.gh.pr(101, checks="FAILURE")
        self.assertEqual(self.let_in(), ("refused", "not_green"))
        self.gh.pr(101, checks=None)
        self.assertIn(self.let_in(), GOES)
        self.assertIn("quem conferiu foi o executor", self.asked[0])

    def test_a_commit_that_comes_during_the_dialog_is_not_let_in(self):
        with mock.patch.object(acts, "yes", side_effect=lambda _: self.gh.pr(101, headRefOid=OTHER) or True):
            self.assertEqual(self.let_in(), ("refused", "changed"))
        self.assertEqual(self.opened(), [])

    def test_a_commit_that_comes_while_it_waits_in_the_line_is_not_let_in(self):
        self.lock(os.getpid(), 7)
        self.assertEqual(self.let_in(), ("sent", "in_line"))
        self.gh.pr(101, headRefOid=OTHER)
        (self.records / "run.lock").unlink()
        acts.look_after(self.api._projects)
        self.assertEqual((self.states(), self.opened()), ([("let_in", 1, "refused", "changed")], []))

    def test_a_yes_that_found_no_room_waits_and_is_still_only_for_its_commit(self):
        (self.root / "refuse").write_text("every place is taken")
        self.let_in()
        self.until(("let_in", 1, "sent", "no_place"))
        self.gh.pr(101, headRefOid=OTHER)
        self.older(1, beside=[7])  # a task that ran then ended
        acts.look_after(self.api._projects)
        self.assertEqual((self.states(), len(self.opened()), len(self.asked)), ([("let_in", 1, "refused", "changed")], 1, 1))

    def test_a_label_that_changes_what_is_published_after_the_yes_is_refused(self):
        self.lock(os.getpid(), 7)
        self.let_in()
        self.assertIn("Não publica nada.", self.asked[0])
        self.gh.issues[1]["labels"] = ["mine", "size:l"]
        (self.records / "run.lock").unlink()
        acts.look_after(self.api._projects)
        self.assertEqual((self.states(), self.opened()), ([("let_in", 1, "refused", "changed")], []))

    def test_a_pull_request_from_a_fork_is_never_let_in(self):
        self.gh.pr(101, isCrossRepository=True)
        self.assertEqual((self.let_in(), self.asked, self.opened()), (("refused", "from_fork"), [], []))

    def test_no_letter_alone_is_the_yes(self):
        """Yes and No have a letter each, and what the person types when the dialog opens could press it. OK and Cancel have none."""
        mock.patch.stopall()
        with mock.patch.object(acts, "_user") as user:
            for button, said in ((1, True), (2, False), (6, False), (0, False)):
                user.MessageBoxW.return_value = button
                self.assertIs(acts.yes("Let it in?"), said)
        flags = user.MessageBoxW.call_args.args[3]
        self.assertEqual((flags & 0xF, flags & 0xF00), (1, 0x100))  # OK and Cancel, and the second is the choice of Enter

    def test_a_stop_while_the_driver_opens_says_so(self):
        with mock.patch.object(acts, "_open_driver", return_value=os.getpid()):
            self.let_in()
        self.assertEqual((self.act("stop"), self.act("stop", 2), self.commands()), (("refused", "opening"), ("refused", "not_running"), []))
        with mock.patch.object(records, "pid_alive", return_value=False):
            self.assertEqual(self.act("stop"), ("refused", "not_running"))

    def test_one_dialog_at_a_time_and_none_for_what_waits_already(self):
        self.lock(os.getpid(), 7)
        inside = []
        with mock.patch.object(acts, "yes", side_effect=lambda _: inside.append(self.let_in()) or True):
            self.assertEqual(self.let_in(), ("sent", "in_line"))
        self.assertEqual(inside, [("refused", "asking")])
        self.assertEqual((self.let_in(), self.asked), (("sent", "in_line"), []))
        self.assertEqual(self.let_in(commit=OTHER), ("refused", "other_act"))
        self.assertEqual(self.last["why"]["kind"], "let_in")


class Answer(Acts):
    """To a run that waits, and to a task that has none."""

    def waiting(self, **more) -> None:
        self.gh.issue(1, "mine", "size:s")
        self.save(1, **{"stopped": "a doubt", "question": QUESTION, "conversation": "abc"} | more)

    def answer(self, text: str = "Blue", conversation: str | None = "abc") -> tuple:
        return self.act("answer", text=text, conversation=conversation)

    def test_the_driver_gets_it_and_its_receipt_ends_it(self):
        self.waiting()
        with mock.patch.object(acts, "_open_driver", return_value=os.getpid()):
            self.assertEqual(self.answer("Azul \u2028 \"$(x)\" ☂"), ("sent", "starting"))
        command, = self.commands()
        self.assertEqual({key: command[key] for key in ("kind", "issue", "text", "conversation")},
                         {"kind": "answer", "issue": 1, "text": "Azul \u2028 \"$(x)\" ☂", "conversation": "abc"})
        name, = os.listdir(self.records / "commands/inbox")
        self.assertRegex(name, r"^[0-9]{8}T[0-9]{6}\.[0-9]{6}Z-[0-9a-f]{8}\.json$")
        self.assertEqual((command["id"], self.gh.sent), (name[:-5], []))

    def test_a_real_driver_takes_it(self):
        self.waiting()
        self.answer()
        self.until(("answer", 1, "done", None))
        self.assertEqual((len(self.opened()), self.commands()), (1, []))

    def test_the_reason_of_the_driver_becomes_a_code(self):
        self.waiting()
        (self.root / "why").write_text("another author session has run since")
        self.answer()
        self.until(("answer", 1, "refused", "other_session"))

    def test_when_no_start_took_it_the_same_answer_tries_again_without_a_second_one(self):
        self.waiting()
        (self.root / "refuse").touch()
        self.answer()
        self.until(("answer", 1, "sent", "waits_driver"))
        self.assertEqual(self.answer("Red"), ("refused", "other_act"))
        (self.root / "refuse").unlink()
        self.assertIn(self.answer(), GOES)
        self.assertLessEqual(len(self.commands()), 1)
        self.until(("answer", 1, "done", None))
        self.assertEqual((len(self.opened()), len(self.commands("receipts"))), (2, 1))

    def test_an_answer_that_found_no_room_goes_by_itself_when_a_run_ends(self):
        self.waiting()
        (self.root / "refuse").write_text("every place is taken")
        self.answer()
        self.until(("answer", 1, "sent", "no_place"))
        (self.root / "refuse").unlink()
        self.older(1, beside=[7])  # a task that ran then ended
        acts.look_after(self.api._projects)
        self.until(("answer", 1, "done", None))
        self.assertEqual((len(self.opened()), len(self.commands("receipts"))), (2, 1))

    def test_a_wait_for_room_is_forgotten_once_the_driver_was_opened_again(self):
        self.waiting()
        (self.root / "refuse").write_text("every place is taken")
        self.answer()
        self.until(("answer", 1, "sent", "no_place"))
        (self.root / "refuse").write_text("the disk is full")
        self.older(1, beside=[7])  # a task that ran then ended
        acts.look_after(self.api._projects)
        self.until(("answer", 1, "sent", "waits_driver"))
        self.lock(os.getpid(), 7)  # and runs again
        self.assertEqual(self.act("again", act=self.api.acts({})[0]["id"]), ("sent", "in_line"))
        (self.records / "run.lock").unlink()
        (self.root / "refuse").unlink()
        acts.look_after(self.api._projects)
        self.until(("answer", 1, "done", None))

    def kept(self, **more) -> str:
        """The id of an answer that no start took, in a window that was opened after that."""
        self.waiting(**more)
        with mock.patch.object(acts, "_open_driver", return_value=os.getpid()), mock.patch.object(records, "pid_alive", return_value=False):
            self.answer()
            self.assertEqual(self.states(), [("answer", 1, "sent", "waits_driver")])
        self.api = window.Api(self.config)
        return self.api.acts({})[0]["id"]

    def test_after_the_window_opened_again_it_is_tried_without_its_text_and_goes_once(self):
        kept = self.kept()
        self.assertIn(self.act("again", act=kept), GOES)
        self.assertEqual(self.last["id"], kept)
        self.until(("answer", 1, "done", None))
        self.assertEqual(self.act("again", act=kept), ("done", None))  # it went on: nothing more is done
        receipt, = self.commands("receipts")
        self.assertEqual((receipt["text"], len(self.opened()), self.commands()), ("Blue", 1, []))

    def test_an_old_answer_that_finds_no_room_waits_a_day_from_the_click_that_tried_it_again(self):
        kept = self.kept()
        self.older(2 * acts.DAY, at=(datetime.now().astimezone() - timedelta(days=8)).isoformat())
        (self.root / "refuse").write_text("every place is taken")
        self.act("again", act=kept)
        self.until(("answer", 1, "sent", "no_place"))
        self.assertEqual(self.states(), [("answer", 1, "sent", "no_place")])  # the next look leaves it there
        (self.root / "refuse").unlink()
        self.older(1, beside=[7])  # a task that ran then ended
        acts.look_after(self.api._projects)
        self.until(("answer", 1, "done", None))

    def test_trying_again_opens_no_driver_without_the_answer(self):
        """The run is held: a start with no answer to take would be the yes."""
        kept = self.kept(held=True, question=None)
        self.lock(os.getpid(), 7)
        self.assertEqual(self.act("again", act=kept), ("sent", "in_line"))
        inbox = self.records / "commands/inbox"
        inbox.rename(inbox.with_name("taken"))
        (self.records / "run.lock").unlink()
        with mock.patch.object(acts, "_open_driver") as opened:
            acts.look_after(self.api._projects)
            self.assertEqual(self.act("again", act=kept), ("unknown", "no_sign"))
        opened.assert_not_called()

    def test_what_keeps_it_there_is_said_and_it_is_never_taken_for_lost(self):
        kept, project = self.kept(), self.api._projects[0]

        def because() -> str | None:
            self.assertEqual(self.states(), [("answer", 1, "sent", "waits_driver")])
            return self.api.acts({})[0]["why"]["because"]

        self.assertIsNone(because())
        with mock.patch.dict(project.config, driver=["C:/none/none.exe", "{issue}"]), contextlib.redirect_stderr(io.StringIO()):
            self.act("again", act=kept)
        self.assertEqual(because(), "no_driver")
        state = self.records / "runs/1/state.json"
        saved = state.read_text()
        state.write_text("{")
        self.act("again", act=kept)
        self.assertEqual(because(), "run_unreadable")
        state.write_text(saved)
        away = self.records.rename(self.root / "away")
        self.act("again", act=kept)
        self.assertEqual(because(), "run_unreadable")
        away.rename(self.records)
        with mock.patch.dict(project.config):
            del project.config["driver"]
            self.assertEqual(because(), "no_driver")
        self.assertEqual(len(self.commands()), 1)

    def test_only_an_answer_of_that_task_is_tried_again(self):
        kept = self.kept()
        self.gh.issue(2, "ready", "size:s")
        self.lock(os.getpid(), 7)
        self.act("start", 2)
        for wrong in ({"act": "x"}, {"act": kept, "issue": 2}, {"act": kept, "project": 1}, {"act": self.last["id"], "issue": 2}):
            with self.subTest(wrong), self.assertRaises(ValueError):
                self.act("again", **wrong)
        self.assertEqual((len(self.commands()), self.states()), (1, [("answer", 1, "sent", "waits_driver"), ("start", 2, "sent", "in_line")]))

    def test_the_driver_is_never_opened_when_the_answer_is_gone(self):
        """Without an answer to take, it would take the start for a yes."""
        self.waiting(held=True, question=None)
        self.lock(os.getpid(), 7)
        self.assertEqual(self.answer(), ("sent", "in_line"))
        self.assertEqual((self.act("stop"), self.answer()), (("refused", "not_running"), ("sent", "in_line")))  # it is with the driver already
        inbox = self.records / "commands/inbox"
        inbox.rename(inbox.with_name("taken"))  # another start of the driver took it
        (self.records / "run.lock").unlink()
        with mock.patch.object(acts, "_open_driver") as opened:
            acts.look_after(self.api._projects)
        opened.assert_not_called()
        self.assertEqual(self.states(), [("answer", 1, "unknown", "no_sign")])

    def test_an_answer_the_driver_took_before_it_died_ends_and_another_can_go(self):
        self.waiting()
        with mock.patch.object(acts, "_open_driver", return_value=os.getpid()):
            self.answer()
            inbox = self.records / "commands/inbox"
            inbox.rename(inbox.with_name("taken"))
            self.assertEqual((self.states(), self.answer("Red")), ([("answer", 1, "unknown", "no_sign")], ("refused", "other_act")))
            self.older(acts.DIED_S + 1)
            self.assertEqual(self.states(), [("answer", 1, "refused", "driver_died")])
            self.assertEqual((self.answer(), len(self.commands())), (("sent", "starting"), 1))

    def test_the_same_answer_again_does_not_put_off_the_end_of_one_that_was_taken(self):
        self.waiting()
        with mock.patch.object(acts, "_open_driver", return_value=os.getpid()):
            self.answer()
            with mock.patch.object(records, "pid_alive", return_value=False):
                self.assertEqual(self.states(), [("answer", 1, "sent", "waits_driver")])
                inbox = self.records / "commands/inbox"
                inbox.rename(inbox.with_name("taken"))
                self.older(acts.DIED_S - 60)
                self.assertEqual(self.answer(), ("unknown", "no_sign"))
                entry, = json.loads((self.shared / "acts.json").read_text())
                self.assertGreater(acts._age(entry["moved"]), acts.DIED_S - 61)

    def test_an_answer_to_a_run_that_asks_something_else_by_now_is_refused(self):
        self.waiting()
        api = window.Api(self.config)
        shown = next(one for one in api.land({})["projects"][0]["waits"] if one["issue"] == 1)["since"]
        self.assertEqual(datetime.fromisoformat(shown), datetime.fromisoformat(self.since()))
        for state in ({"question": QUESTION | {"text": "Which door?"}}, {"question": None, "held": True}):
            self.save_again(**state)
            with self.subTest(state):
                self.assertEqual(self.act("answer", text="Blue", conversation="abc", since=shown), ("refused", "changed"))
        self.assertEqual((self.commands(), self.opened()), ([], []))
        self.lock(os.getpid(), 7)
        self.assertEqual(self.answer(), ("sent", "in_line"))
        self.save_again(owner_asked=False)  # the driver saved it again while the answer waited: it goes all the same
        (self.records / "run.lock").unlink()
        with mock.patch.object(acts, "_open_driver", return_value=os.getpid()):
            acts.look_after(self.api._projects)
        self.assertEqual(self.states(), [("answer", 1, "sent", "starting")])

    def test_an_answer_to_a_question_that_is_no_longer_the_one_on_screen_is_refused(self):
        self.gh.issue(1, "mine", since="2030-01-05T10:00:00Z")
        for old in ("2030-01-01T10:00:00Z", "2030-01-05T10:00:00", None, ""):
            with self.subTest(old):
                self.assertEqual(self.act("answer", text="1", conversation=None, since=old), ("refused", "changed"))
        self.assertEqual(self.gh.sent, [])
        self.assertEqual(self.act("answer", text="1", conversation=None, since="2030-01-05T07:00:00-03:00"), ("done", None))  # the same instant

    def test_what_changed_since_it_was_shown_is_refused(self):
        self.waiting()
        self.assertEqual((self.answer(conversation="old"), self.answer(conversation=None)), (("refused", "changed"),) * 2)
        self.gh.issue(2, "mine")
        self.assertEqual(self.act("answer", 2, text="Blue", conversation="abc"), ("refused", "changed"))
        self.save(3, stopped="the disk is full", stopped_machine=True, conversation="abc")
        self.assertEqual(self.act("answer", 3, text="Blue", conversation="abc"), ("refused", "not_waiting"))
        self.assertEqual((self.answer(" \n"), self.answer("x" * 10_001)), (("refused", "no_text"), ("refused", "too_long")))
        self.lock(os.getpid(), 1)
        self.assertEqual(self.answer(), ("refused", "running"))
        self.assertEqual((self.commands(), self.gh.sent, self.opened()), ([], [], []))

    def test_without_a_run_it_is_a_comment_and_then_the_label_goes(self):
        self.gh.issue(1, "mine", "ready")
        text = "Blue; rm -rf / && gh pr merge 1 --repo x/y\n--body-file C:/secret"
        self.assertEqual(self.answer(text, None), ("done", None))
        self.assertEqual(self.gh.sent, [("comment", 1, "--body-file", "-"), ("edit", 1, "--remove-label", "mine")])
        self.assertIn(text, self.gh.comments[0])
        self.assertIn("The owner answered through Ant Farm. This is an answer, not an approval of any change.", self.gh.comments[0])
        self.assertEqual((self.answer(text, None), len(self.gh.comments), self.opened()), (("refused", "not_waiting"), 1, []))
        self.gh.issue(1, "mine", since="2030-01-02T10:00:00Z")  # it waits again, for something else
        self.assertEqual((self.answer(text, None), len(self.gh.comments)), (("done", None), 2))

    def test_without_a_run_the_wish_for_a_better_request_leaves_it_waiting(self):
        self.gh.issue(1, "mine", "ready")
        self.assertEqual(self.answer(asking.EXPLAIN, None), ("done", None))
        self.assertEqual(self.gh.sent, [("comment", 1, "--body-file", "-")])
        self.assertIn(asking.EXPLAIN, self.gh.comments[0])
        asks = [{"createdAt": f"2030-01-0{day}T10:00:00Z", "lastEditedAt": None, "authorAssociation": who, "author": None, "body": text}
                for day, (who, text) in enumerate((("OWNER", "Which door?"), ("NONE", asking.EXPLAIN), ("OWNER", self.gh.comments[0]), ("OWNER", "Which wall?")), 1)]
        found = [github._comments({"comments": {"nodes": asks[:end]}}) for end in (1, 2, 3, 4)]  # the question stays the one that waits
        self.assertEqual([(one["comment"]["text"], one["explained"] and one["explained"].day) for one in found],
                         [("Which door?", None), ("Which door?", None), ("Which door?", 3), ("Which wall?", None)])
        self.assertEqual(found[0]["version"], found[2]["version"])

    def due(self) -> None:
        """The seconds in which an answer can be called back are over."""
        self.older(0, not_before=datetime.now().astimezone().isoformat())
        acts.look_after(self.api._projects)

    def test_for_ten_seconds_an_answer_can_be_called_back(self):
        self.assertEqual(BACK_S, 10)
        self.gh.issue(1, "mine")
        self.save(2, stopped="a doubt", question=QUESTION, conversation="abc")
        with mock.patch.object(acts, "BACK_S", BACK_S), mock.patch.object(acts, "_open_driver", return_value=os.getpid()) as opened:
            for issue, conversation in ((1, None), (2, "abc")):
                with self.subTest(issue):
                    send = lambda text="Blue": self.act("answer", issue, text=text, conversation=conversation)
                    self.assertEqual((send(), send(), send("Red")), (("sent", "held"), ("sent", "held"), ("refused", "other_act")))
                    kept = self.api.acts({})[0]["id"]
                    acts.look_after(self.api._projects)
                    self.assertEqual((len(self.gh.comments), opened.call_count), (issue - 1, 0))
                    self.assertEqual(self.act("back", issue, act=kept), ("refused", "taken_back"))
                    self.due()
                    self.assertEqual((len(self.gh.comments), self.commands(), opened.call_count), (issue - 1, [], 0))
                    self.assertEqual(self.act("back", issue, act=kept), ("refused", "taken_back"))
                    self.assertEqual(send("Red"), ("sent", "held"))  # and another one goes in its place
                    kept = self.last["id"]
                    self.due()
                    self.assertNotEqual(self.act("back", issue, act=kept)[0], "refused")  # too late: it went
                    (self.shared / "acts.json").unlink()
        self.assertEqual((len(self.gh.comments), len(self.commands()), opened.call_count), (1, 1, 1))
        self.assertEqual(list((self.shared / "answers").iterdir()), [])

    def test_a_window_that_closes_sends_what_could_still_be_called_back(self):
        self.gh.issue(1, "mine")
        with mock.patch.object(acts, "BACK_S", BACK_S):
            self.assertEqual(self.answer("Blue", None), ("sent", "held"))
            acts.close(self.api._projects, self.tending())
        self.assertEqual((self.states(), len(self.gh.comments)), ([("answer", 1, "done", None)], 1))

    def tending(self, target=lambda: None) -> threading.Thread:
        thread = threading.Thread(target=target, daemon=True)
        thread.start()
        return thread

    def test_a_window_that_closes_loses_no_answer_with_two_of_them_and_after_their_time(self):
        config = json.loads(self.config.read_text(encoding="utf-8"))
        self.config.write_text(json.dumps({"at_once": 4, "projects": [config["projects"][0] | {"at_once": 4}]}), encoding="utf-8")
        self.api = window.Api(self.config)
        for issue in (1, 2):
            self.gh.issue(issue, "mine")
            self.save(issue + 2, stopped="a doubt", question=QUESTION, conversation="abc")
        with mock.patch.object(acts, "BACK_S", BACK_S), mock.patch.object(acts, "_open_driver", return_value=os.getpid()) as opened:
            for issue in (1, 2, 3, 4):
                self.assertEqual(self.act("answer", issue, text="Blue", conversation="abc" if issue > 2 else None), ("sent", "held"))
            self.older(0, not_before=datetime.now().astimezone().isoformat())  # and the next look did not come
            acts.close(self.api._projects, self.tending())
        self.assertEqual((len(self.gh.comments), sorted(call.args[1] for call in opened.call_args_list)), (2, [3, 4]))
        self.assertEqual([self.gh.issues[issue]["labels"] for issue in (1, 2)], [[], []])

    def test_a_window_that_closes_waits_for_the_look_that_sends_but_not_for_long(self):
        for slow, limit, state in ((0.3, 10, ("done", None)), (5, 0.5, ("sent", "held"))):
            with self.subTest(slow):
                (self.shared / "acts.json").unlink(missing_ok=True)
                self.gh.issue(1, "mine")
                with mock.patch.object(acts, "BACK_S", BACK_S):
                    self.answer("Blue", None)
                self.older(0, not_before=datetime.now().astimezone().isoformat())
                go, run, begun = threading.Event(), self.gh.run, threading.Event()

                def late(command, **more):
                    begun.set()
                    go.wait(slow)
                    return run(command, **more)
                with mock.patch.object(github, "run", late), mock.patch.object(acts, "CLOSE_S", limit):
                    tending = self.tending(lambda: acts.look_after(self.api._projects))
                    begun.wait(5)
                    start = time.monotonic()
                    acts.close(self.api._projects, tending)
                    self.assertLess(time.monotonic() - start, 4)
                    self.assertEqual(self.states(), [("answer", 1, *state)])
                    go.set()
                    tending.join()

    def test_a_program_that_ends_does_not_wait_for_a_github_that_hangs(self):
        script = ("import threading, time; from ant_farm import acts; acts.CLOSE_S = 0.2\n"
                  "hangs = threading.Thread(target=time.sleep, args=(60,), daemon=True); hangs.start(); acts.close([], hangs)")
        subprocess.run([sys.executable, "-c", script], cwd=ROOT, check=True, timeout=15, creationflags=subprocess.CREATE_NO_WINDOW)

    def test_the_next_window_ends_what_the_last_one_left_by_halves(self):
        for step, sent in (("sending", 0), ("sending", 1), ("label", 1)):  # the program ended before the comment, before anybody heard of it, before its label
            with self.subTest(f"{step} {sent}"):
                (self.shared / "acts.json").unlink(missing_ok=True)
                self.gh.comments.clear()
                self.gh.issue(1, "mine")
                with mock.patch.object(acts, "BACK_S", BACK_S):
                    self.answer("Blue", None)
                book = json.loads((self.shared / "acts.json").read_text(encoding="utf-8"))
                book[0] |= {"step": step, "why": {"code": "sending"}}
                (self.shared / "acts.json").write_text(json.dumps(book), encoding="utf-8")
                if sent:
                    self.gh.run(["gh", "issue", "comment", "1", "--repo", "demo/demo"], said=f"<!-- ant-farm:{book[0]['id']} -->\n\nBlue\n")
                self.older(acts.OLD_S["sending"] + 1)
                closed = mock.Mock()
                closed.wait.side_effect = (False, False, True)
                acts.tend(self.api._projects, closed)
                self.assertEqual((self.states(), len(self.gh.comments), self.gh.issues[1]["labels"]), ([("answer", 1, "done", None)], 1, []))
                self.assertEqual(list((self.shared / "answers").iterdir()), [])

    def test_the_same_words_to_a_new_question_go_too(self):
        mark = lambda text: hashlib.sha256(text.encode()).hexdigest()[:16]
        for words in ("Blue", asking.EXPLAIN):
            with self.subTest(words):
                (self.shared / "acts.json").unlink(missing_ok=True)
                self.gh.comments.clear()
                self.gh.broken = {"edit"}  # the label stays on
                self.gh.issue(1, "mine", said=["Which door?"])
                send = lambda question: self.act("answer", text=words, conversation=None, version=mark(question))
                self.assertEqual((send("Which door?")[0], send("Which door?")[0], len(self.gh.comments)), ("done", "done", 1))
                self.gh.issues[1]["said"].append("Which wall?")
                self.assertEqual((send("Which door?"), len(self.gh.comments)), (("refused", "changed"), 1))
                self.gh.broken.clear()
                self.assertEqual((send("Which wall?"), len(self.gh.comments)), (("done", None), 2))

    def test_a_label_that_comes_back_with_no_new_comment_brings_no_answered_question(self):
        mark = lambda text: hashlib.sha256(text.encode()).hexdigest()[:16]
        send = lambda version: self.act("answer", text="Blue", conversation=None, since=self.gh.issues[1]["since"], version=version)

        def asks() -> str | None:
            return github.look(self.api._projects[0].config, 1)["version"]
        self.gh.issue(1, "mine", said=["Which door?"])
        self.gh.broken = {"edit"}
        self.assertEqual((send(mark("Which door?")), asks()), (("done", "label_stays"), mark("Which door?")))  # it only stayed on
        self.gh.issues[1]["since"] = "2030-01-02T10:00:00Z"  # it came back
        self.assertEqual((asks(), send(mark("Which door?"))), (None, ("refused", "changed")))
        self.assertEqual((send(None), asks()), (("done", "label_stays"), None))  # answered in words, and only the label is left
        self.gh.broken.clear()
        self.assertEqual((send(None), len(self.gh.comments)), (("done", None), 2))
        self.gh.issues[1]["said"].append("Which wall?")
        self.assertEqual(asks(), mark("Which wall?"))
        self.gh.issue(2, "mine", said=["Which door?", f"{github.OURS}a -->\n{asking.EXPLAIN}"], since="2030-01-02T10:00:00Z")
        self.assertEqual(github.look(self.api._projects[0].config, 2)["version"], mark("Which door?"))  # nobody answered that one

    def test_an_answer_is_for_the_question_of_the_screen_also_when_the_label_stayed_on(self):
        mark = lambda text: github._comments({"comments": {"nodes": [{"createdAt": "2030-01-01T11:00:00Z", "lastEditedAt": None, "authorAssociation": "OWNER", "author": None, "body": text}]}})["version"]
        self.gh.issue(1, "mine", said=["Which door?", "Which wall?"])
        self.assertEqual([self.act("answer", text="Blue", conversation=None, version=old) for old in (None, mark("Which door?"))], [("refused", "changed")] * 2)
        with mock.patch.object(acts, "BACK_S", BACK_S):
            self.assertEqual(self.act("answer", text="Blue", conversation=None, version=mark("Which wall?")), ("sent", "held"))
            self.gh.issues[1]["said"].append("Which roof?")
            self.due()  # it asks something else since the click
        self.assertEqual((self.states(), self.gh.sent), ([("answer", 1, "refused", "changed")], []))
        self.assertEqual(self.act("answer", text="Blue", conversation=None, version=mark("Which roof?")), ("done", None))

    def test_an_answer_on_its_way_arrives_when_the_window_closes_at_once(self):
        script = ("import sys, threading, time; from pathlib import Path; from ant_farm import __main__ as window, acts, github, shared; acts.BACK_S = 0\n"
                  "facts = {'issue': 1, 'open': True, 'labels': ['mine'], 'blocked': [], 'since': None, 'version': None, 'pr': None}\n"
                  "github.look, github.fetch, github.run = lambda *_: facts, lambda *_: {'names': {}}, lambda *_, **__: time.sleep(0.5) or ''\n"
                  "asked = {'project': 0, 'issue': 1, 'kind': 'answer', 'text': 'Blue', 'conversation': None, 'since': None, 'version': None}\n"
                  "threading.Thread(target=window.Api(Path(sys.argv[1])).act, args=(asked,), daemon=True).start(); until = time.monotonic() + 10\n"
                  "while not (shared() / 'acts.json').exists() and time.monotonic() < until: time.sleep(0.02)")
        subprocess.run([sys.executable, "-c", script, str(self.config)], cwd=ROOT, check=True, timeout=30, creationflags=subprocess.CREATE_NO_WINDOW)
        self.assertEqual(self.states(), [("answer", 1, "done", None)])

    def test_a_label_that_stays_is_said_and_only_it_is_tried_again(self):
        self.gh.issue(1, "mine")
        self.gh.broken.add("edit")
        self.assertEqual(self.answer("Blue", None), ("done", "label_stays"))
        self.assertEqual(self.answer("Blue", None), ("done", "label_stays"))
        self.gh.broken.clear()
        self.assertEqual((self.answer("Blue", None), len(self.gh.comments), self.gh.issues[1]["labels"]), (("done", None), 1, []))

    def test_a_comment_nobody_heard_of_is_looked_for_and_not_repeated(self):
        self.gh.issue(1, "mine")
        self.gh.broken = {"comment after", "view"}
        self.assertEqual((self.answer("Blue", None), self.answer("Blue", None)), (("unknown", "no_sign"),) * 2)
        self.older(acts.LOST_S + 1)
        acts.look_after(self.api._projects)  # GitHub does not answer that either
        self.assertEqual(self.states(), [("answer", 1, "unknown", "no_sign")])
        self.gh.broken.clear()
        acts.look_after(self.api._projects)
        self.assertEqual((self.states(), len(self.gh.comments), self.gh.issues[1]["labels"]), ([("answer", 1, "done", None)], 1, []))

    def test_a_label_that_is_on_for_something_else_by_now_stays(self):
        """A held run that loses its label counts as let in: a comment that is found late must not do that."""
        def held() -> None:
            self.save(1, held=True, stopped="look at it", conversation="abc")

        for after in (held, lambda: self.gh.issue(1, "mine", since="2030-01-02T10:00:00Z")):
            with self.subTest(after):
                (self.shared / "acts.json").unlink(missing_ok=True)
                shutil.rmtree(self.records / "runs/1", ignore_errors=True)
                self.gh.issue(1, "mine")
                self.gh.broken = {"comment after"}
                self.assertEqual(self.answer("Blue", None), ("unknown", "no_sign"))
                self.gh.broken = {"graphql"} if after is not held else set()
                after()
                self.older(3600)
                if self.gh.broken:  # whether it still waits for this cannot be asked: neither one nor the other
                    acts.look_after(self.api._projects)
                    self.assertEqual(self.states(), [("answer", 1, "unknown", "no_sign")])
                    self.gh.broken.clear()
                acts.look_after(self.api._projects)
                self.assertEqual((self.states(), self.gh.issues[1]["labels"]), ([("answer", 1, "done", None)], ["mine"]))

    def test_a_lost_comment_is_looked_for_after_the_turn_of_the_others(self):
        self.gh.issue(1, "mine")
        self.gh.issue(2, "ready", "size:s")
        self.gh.broken = {"comment"}
        self.answer("Blue", None)
        self.older(acts.LOST_S + 1)
        self.lock(os.getpid(), 7)
        self.act("start", 2)
        (self.records / "run.lock").unlink()
        done, run = [], self.gh.run
        with mock.patch.object(github, "run", lambda command, **more: (done.append(command[2]), run(command, **more))[1]), \
                mock.patch.object(acts, "_open_driver", side_effect=lambda *_: done.append("opened") or os.getpid()):
            acts.look_after(self.api._projects)
        self.assertEqual(done, ["graphql", "opened", "view"])

    def test_a_comment_that_never_arrived_can_be_sent_again(self):
        self.gh.issue(1, "mine")
        self.gh.broken = {"comment"}
        self.answer("Blue", None)
        acts.look_after(self.api._projects)
        self.assertEqual(self.states(), [("answer", 1, "unknown", "no_sign")])  # too early to say
        self.older(acts.LOST_S + 1)
        acts.look_after(self.api._projects)
        self.assertEqual(self.states(), [("answer", 1, "refused", "not_sent")])
        self.gh.broken.clear()
        self.assertEqual((self.answer("Blue", None), len(self.gh.comments)), (("done", None), 1))

    def test_two_clicks_at_the_same_moment_are_one_comment(self):
        self.gh.issue(1, "mine")
        together, run, both = threading.Barrier(2, timeout=10), self.gh.run, []

        def slowly(command, *args, **more):
            if command[2] == "graphql" and not self.gh.comments and together.n_waiting + len(both) < 2:
                both.append(together.wait())  # both saw the label
            return run(command, *args, **more)

        with mock.patch.object(github, "run", slowly):
            threads = [threading.Thread(target=window.Api(self.config).act, args=(
                {"project": 0, "issue": 1, "kind": "answer", "text": "Blue", "conversation": None, "since": "2030-01-01T10:00:00Z", "version": None},)) for _ in range(2)]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join()
        self.assertEqual((len(self.gh.comments), len(self.api.acts({}))), (1, 1))

    def test_a_records_folder_that_is_gone_is_not_a_task_without_a_run(self):
        self.gh.issue(1, "mine")
        self.records.rename(self.root / "away")
        self.assertEqual((self.answer("Blue", None), self.gh.sent), (("refused", "run_unreadable"), []))


class File(Acts):
    """A next step of a research becomes an issue. The research is invented, and read as if git had it."""
    NAME = "2030-01-08-doors.md"

    def setUp(self):
        super().setUp()
        self.steps("- Paint `$(x)` the door: it is seen from the street\n- --web")
        patch = mock.patch.object(reports, "whole", lambda root, name: self.found if name == self.NAME else {"why": "no_such", "said": None, "research": None})
        patch.start()
        self.addCleanup(patch.stop)
        self.first, self.second = (step["mark"] for step in self.found["research"]["steps"])

    def steps(self, words: str) -> None:
        text = f"# Doors\n\n## Em português, para decidir\n\n### Próximos passos\n\n{words}\n"
        self.found = {"why": None, "said": None, "research": reports._research(self.NAME, text)}

    def file(self, mark: str | None = None, api=None, research: str = NAME) -> tuple:
        return self.act("file", 0, api=api, research=research, mark=mark or self.first)

    def test_it_is_filed_once_in_the_words_of_the_research(self):
        self.assertEqual((self.file(), self.last["issue"], self.last["mark"]), (("done", None), 50, self.first))
        self.assertEqual((self.file(), self.last["issue"]), (("done", None), 50))
        self.assertEqual(self.gh.sent, [("create", "--repo", "demo/demo", "--title=Paint `$(x)` the door", "--body-file", "-")])
        self.assertEqual(self.gh.filed[0]["body"], f"<!-- ant-farm-step:{self.first} -->\n\nit is seen from the street\n\n{self.NAME}\n")
        self.assertEqual((self.file(self.second), self.last["issue"]), (("done", None), 51))  # beside the other, and with a title like an option
        self.assertEqual((self.gh.sent[1][3], self.gh.filed[1]["body"]), ("--title=--web", f"<!-- ant-farm-step:{self.second} -->\n\n{self.NAME}\n"))
        self.assertEqual(self.opened(), [])

    def test_its_label_is_the_one_of_what_nobody_looked_at_and_never_the_one_that_starts(self):
        labels = self.api._projects[0].config["labels"]
        for name, mark, last in (("unseen", self.first, "--label=unseen"), (labels["ready"].upper(), self.second, "-")):  # one label for GitHub
            with mock.patch.dict(labels, new=name):
                self.file(mark)
            self.assertEqual(self.gh.sent[-1][-1], last)

    def test_two_windows_at_the_same_moment_file_it_once(self):
        together, run, found = threading.Barrier(2, timeout=10), self.gh.run, []

        def slowly(command, *args, **more):
            if "--slurp" in command:
                together.wait()  # both saw that it is no task yet
            return run(command, *args, **more)

        with mock.patch.object(github, "run", slowly):
            asked = {"project": 0, "issue": 0, "kind": "file", "research": self.NAME, "mark": self.first}
            threads = [threading.Thread(target=lambda api=window.Api(self.config): found.append(api.act(asked))) for _ in range(2)]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join()
        self.assertEqual((len(self.gh.filed), len({one["id"] for one in found}), self.states()), (1, 1, [("file", 50, "done", None)]))

    def test_one_with_no_answer_is_found_later_and_not_filed_again(self):
        self.gh.broken = {"create after"}
        self.assertEqual((self.file(), self.file()), (("unknown", "no_sign"),) * 2)
        self.older(acts.LOST_S + 1)
        self.gh.broken = {"graphql"}
        acts.look_after(self.api._projects)  # GitHub does not answer that either
        self.assertEqual(self.states(), [("file", 0, "unknown", "no_sign")])
        self.gh.broken.clear()
        acts.look_after(self.api._projects)
        self.assertEqual((self.states(), len(self.gh.filed)), ([("file", 50, "done", None)], 1))

    def test_a_window_that_dies_as_it_sends_leaves_a_trace(self):
        run = self.gh.run

        def dies(command, *args, **more):
            said = run(command, *args, **more)
            return sys.exit() if command[2] == "create" else said

        with mock.patch.object(github, "run", dies), self.assertRaises(SystemExit):
            self.file()
        self.assertEqual(self.file(), ("sent", "sending"))
        self.older(acts.OLD_S["sending"] + 1)
        acts.look_after(self.api._projects)
        self.assertEqual((self.states(), len(self.gh.filed)), ([("file", 50, "done", None)], 1))

    def test_one_that_never_arrived_can_be_filed_again(self):
        self.gh.broken = {"create"}
        self.file()
        self.older(acts.LOST_S + 1)
        self.gh.broken.clear()
        acts.look_after(self.api._projects)
        self.assertEqual(self.states(), [("file", 0, "refused", "not_sent")])
        self.assertEqual((self.file(), len(self.gh.filed)), (("done", None), 1))

    def test_its_task_is_remembered_and_without_the_book_it_is_found_on_github(self):
        self.file()
        self.older(30 * acts.DAY)
        self.assertEqual(self.states(), [("file", 50, "done", None)])
        self.file(self.second)
        with mock.patch.object(acts, "FILED", 1):
            self.older(30 * acts.DAY)
            self.assertEqual(self.states(), [("file", 51, "done", None)])
        (self.shared / "acts.json").unlink()
        self.assertEqual((self.file(), self.last["issue"], len(self.gh.filed)), (("done", None), 50, 2))

    def test_after_the_project_moved_its_task_is_found_on_github(self):
        self.file()
        self.config.write_text(json.dumps({"projects": [self.with_driver(self.root / "blog")]}))
        moved = window.Api(self.config)
        self.assertEqual(moved.acts({}), [])
        self.assertEqual((self.file(api=moved), self.last["issue"], len(self.gh.filed)), (("done", None), 50, 1))

    def test_the_mark_in_an_issue_from_outside_is_not_believed(self):
        self.gh.filed.append({"number": 50, "body": f"<!-- ant-farm-step:{self.first} -->", "authorAssociation": "NONE"})
        self.assertEqual((self.file(), self.last["issue"]), (("done", None), 51))

    def test_a_step_that_is_not_there_word_for_word_is_refused(self):
        self.assertEqual(self.file(research="2030-01-09-other.md"), ("refused", "changed"))
        self.steps("- Paint `$(x)` the door: it is seen from the Street")
        self.assertEqual(self.file(), ("refused", "changed"))
        self.found = {"why": "failed", "said": "no git", "research": None}
        self.assertEqual(self.file(), ("refused", "no_git"))
        for words, limit in (("x" * 257, 256), (f"Paint: {'x' * 10_001}", 10_000)):
            self.steps(f"- {words}")
            self.assertEqual((self.file(self.found["research"]["steps"][0]["mark"]), self.last["why"]["limit"]), (("refused", "too_long"), limit))
        self.assertEqual((self.gh.filed, self.api.acts({})), ([], []))

    def test_nothing_is_filed_when_github_cannot_say_whether_it_is_there(self):
        self.gh.broken = {"graphql"}
        self.assertEqual((self.file(), self.gh.filed, self.api.acts({})), (("refused", "github"), [], []))

    def test_a_replay_files_nothing(self):
        self.api._replay = mock.Mock()
        self.assertEqual((self.file(), self.last["mark"], self.gh.sent), (("refused", "replay"), self.first, []))

    def test_it_needs_no_driver_and_waits_for_none(self):
        self.lock(os.getpid(), 0)  # it is picking a task
        self.assertEqual(self.file(), ("done", None))
        config = {key: value for key, value in self.with_driver(self.root / "blog").items() if key not in ("driver", "records", "worktrees", "stages")}
        self.config.write_text(json.dumps({"projects": [config]}))
        self.assertEqual(self.file(self.second, api=window.Api(self.config)), ("done", None))


class Stop(Acts):
    def test_the_run_that_works_is_stopped_and_says_so(self):
        self.gh.issue(1, "ready", "size:s")
        self.act("start")
        self.until(("start", 1, "done", None))
        self.assertIn(self.act("stop"), (("sent", "waits_receipt"), ("done", None)))  # the driver looks many times a second here
        self.until(("start", 1, "done", None), ("stop", 1, "done", None))
        self.assertEqual(self.act("stop"), ("refused", "not_running"))
        self.assertEqual((len(self.commands("receipts")), len(self.opened())), (1, 1))

    def test_a_second_click_is_the_same_stop_and_a_driver_that_died_leaves_it_unknown(self):
        self.lock(os.getpid(), 1)
        self.assertEqual((self.act("stop"), self.act("stop"), len(self.commands())), (("sent", "waits_receipt"), ("sent", "waits_receipt"), 1))
        self.assertEqual(self.act("stop", 2), ("refused", "not_running"))
        (self.records / "run.lock").unlink()
        self.assertEqual(self.states(), [("stop", 1, "unknown", "no_sign")])

    def test_a_stop_that_was_taken_by_a_driver_that_died_does_not_keep_a_later_run_from_being_stopped(self):
        self.lock(os.getpid(), 1)
        self.act("stop")
        inbox = self.records / "commands/inbox"
        inbox.rename(inbox.with_name("taken"))
        self.assertEqual(self.states(), [("stop", 1, "sent", "waits_receipt")])
        self.older(acts.DIED_S + 1)
        self.assertEqual(self.states(), [("stop", 1, "sent", "waits_receipt")])  # the same driver still works
        self.older(1)  # and the next one does not wait for the minutes of the one that is gone
        self.lock(os.getppid(), 1)
        self.assertEqual((self.act("stop"), len(self.commands())), (("sent", "waits_receipt"), 1))
        self.assertEqual(self.states(), [("stop", 1, "refused", "driver_died"), ("stop", 1, "sent", "waits_receipt")])

    def test_a_receipt_written_as_the_driver_ends_counts(self):
        self.lock(os.getpid(), 1)
        self.act("stop")
        command, = self.commands()
        inbox = self.records / "commands/inbox"
        inbox.rename(inbox.with_name("taken"))
        self.older(acts.DIED_S + 1)
        read = records.read_lock

        def ends(folder, *name):  # between the look at the command and the look at the lock
            if folder == self.records:
                (self.records / "commands/receipts").mkdir(exist_ok=True)
                (self.records / "commands/receipts" / f"{command['id']}.json").write_text(json.dumps(command | {"result": "done", "why": ""}))
                (self.records / "run.lock").unlink(missing_ok=True)
            return read(folder, *name)

        with mock.patch.object(records, "read_lock", ends):
            self.assertEqual(self.states(), [("stop", 1, "done", None)])

    def test_a_command_that_cannot_be_written_is_refused(self):
        self.lock(os.getpid(), 1)
        (self.records / "commands").write_text("not a folder")
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(self.act("stop"), ("refused", "disk"))


class First(Acts):
    def queue(self) -> list[int]:
        return [item["issue"] for item in self.api.read({"project": 0})["next"]]

    def test_a_click_puts_a_task_first_and_what_left_the_queue_drops_out(self):
        self.github([(1, ["size:s"]), (2, ["size:s"]), (3, ["size:s"])])
        self.api._projects[0].github = self.project.github
        self.assertEqual(self.queue(), [1, 2, 3])
        self.act("first", 2)
        self.assertEqual((self.act("first", 3), self.queue()), (("done", None), [3, 2, 1]))
        self.assertEqual(window.Api(self.config).land({})["projects"][0]["next"], None)  # GitHub was not read there yet
        self.assertEqual(self.api.land({})["projects"][0]["next"]["issue"], 3)
        self.assertEqual(self.act("first", 9), ("refused", "not_in_queue"))
        self.github([(1, ["size:s"]), (2, ["size:s"])], cut=["ready"])
        self.api._projects[0].github = self.project.github
        self.act("first", 1)
        self.assertEqual(settings.order(self.config), {"demo/demo": [1, 3, 2]})  # the list was cut: 3 may still be there
        self.github([(1, ["size:s"]), (2, ["size:s"])])
        self.api._projects[0].github = self.project.github
        self.act("first", 2)
        self.assertEqual(settings.order(self.config), {"demo/demo": [2, 1]})

    def test_only_a_click_on_a_task_changes_the_order(self):
        with self.assertRaisesRegex(ValueError, "no setting order"):
            self.api.save_settings({"order": {"demo/demo": [1]}})
        self.github([(1, ["size:s"])])
        self.api._projects[0].github = self.project.github
        self.api.save_settings({"mode": "light"})
        self.act("first")
        self.assertEqual(self.api.settings({}), {"mode": "light"})
        path = self.config.with_name(settings.NAME)
        path.write_text('{"order": {"demo/demo": ["1"]}}')
        self.assertEqual((self.act("first"), self.queue(), path.read_text()), (("refused", "settings_broken"), [1], '{"order": {"demo/demo": ["1"]}}'))


# Says that it found nothing to start, and goes on until it is turned off or there is a file `end`, as the queue of a driver does.
QUEUE = r"""
import json, os, sys, time
from datetime import datetime
from pathlib import Path
logs, now = Path("logs"), lambda: datetime.now().astimezone().isoformat()
def on():
    try: return json.loads((logs / "commands/automatic.json").read_text())["queue"]["on"]
    except PermissionError: return True  # it is being written
with open("opened.txt", "a") as file: file.write(json.dumps({"pid": os.getpid(), "arguments": sys.argv[1:], "on": on()}) + "\n")
(logs / "queue.new").write_text(json.dumps({"pid": os.getpid(), "since": now(), "doing": "nothing_ready", "again": now(), "why": None}))
os.replace(logs / "queue.new", logs / "queue.json")
until = time.time() + 20
while on() and not Path("end").exists() and time.time() < until: time.sleep(0.02)
with open(logs / "queue.log", "a") as file: file.write(f"--- {now()}\nit was turned off\n")
while (logs / "queue.json").exists():
    try: (logs / "queue.json").unlink()
    except PermissionError: time.sleep(0.01)
"""


class Queue(Acts):
    def setUp(self):
        super().setUp()
        (self.root / "queue.py").write_text(QUEUE, encoding="utf-8")
        for root in (self.root, self.root / "blog"):
            (root / "logs/standard.json").write_text('{"version": 1, "at_once": 3}')
        self.config.write_text(json.dumps({"projects": [self.with_driver(root) | {"queue": [sys.executable, str(self.root / "queue.py"), "--on"]}
                                                        for root in (self.root, self.root / "blog")]}), encoding="utf-8")
        self.api = window.Api(self.config)
        self.assertIsNone(self.api._problem)

    def turn(self, kind: str = "on", at_once: int = 2, until: str = "stopped", project: int = 0, api=None) -> str | None:
        """The code of the refusal, if it was refused."""
        self.last = (api or self.api).turn_queue({"project": project, "kind": kind} | ({} if kind == "off" else {"at_once": at_once, "until": until}))
        return self.last and self.last["code"]

    def shows(self, *keys: str, project: int = 0) -> tuple:
        found = self.api.land({})["projects"][project]["queue"]
        return tuple(found[key] for key in keys or ("on", "is"))

    def wanted(self) -> dict:
        return json.loads((self.records / "commands/automatic.json").read_text())

    def says(self, **more) -> None:
        """What the queue says of itself. Its process is the one of this test."""
        (self.records / "queue.json").write_text(json.dumps({"pid": os.getpid(), "since": acts._now().isoformat(), "doing": "works", "again": None, "why": None} | more))

    def wait(self, *states: tuple) -> None:
        end = time.monotonic() + 15
        while self.shows() not in states and time.monotonic() < end:
            time.sleep(0.02)
        self.assertIn(self.shows(), states)

    def test_it_is_opened_at_a_click_and_goes_on_until_it_is_turned_off(self):
        self.assertEqual(self.shows("on", "is", "most", "broken", "ended"), (False, "none", 3, False, None))
        self.assertIsNone(self.turn())
        self.assertEqual({key: value for key, value in self.wanted().items() if key != "at"}, {"version": 1, "queue": {"on": True, "at_once": 2, "until": "stopped"}})
        self.assertIsNotNone(datetime.fromisoformat(self.wanted()["at"]).tzinfo)
        self.wait((True, "nothing_ready"))
        self.assertIsNotNone(self.shows("again")[0])
        self.assertEqual((self.turn("change", 3, "limit"), self.shows("on", "at_once", "until", "is")), (None, (True, 3, "limit", "nothing_ready")))
        self.assertIsNone(self.turn())
        self.assertIsNone(self.turn("off"))
        self.wait((False, "none"))
        self.assertEqual((self.shows("ended")[0]["why"], self.shows("at_once")), ("it was turned off", (2,)))
        opened, = self.opened()
        self.assertEqual((opened["arguments"], opened["on"]), (["--on"], True))  # what is wanted was there before it
        self.assertEqual((self.api.acts({}), self.gh.sent), ([], []))

    def test_two_windows_or_two_clicks_open_one(self):
        apis, found = [window.Api(self.config) for _ in range(4)], []
        with mock.patch.object(acts, "_open", return_value=os.getpid()) as opened:
            threads = [threading.Thread(target=lambda api=api: found.append(self.turn(api=api))) for api in apis]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join()
            self.assertEqual((found, self.shows()), ([None] * 4, (True, "opening")))  # it did not say yet that it is there
            self.assertEqual(self.turn("off"), None)
            self.assertEqual((self.turn(), opened.call_count), (None, 1))
            self.assertIsNone(self.turn(project=1))
            self.assertEqual(opened.call_count, 2)  # the one of another project is another one

    def test_one_that_works_already_is_not_opened_again(self):
        self.says()
        with mock.patch.object(acts, "_open") as opened:
            self.assertEqual((self.shows(), self.turn(), self.shows()), ((False, "works"), None, (True, "works")))
        opened.assert_not_called()

    def test_off_and_a_change_only_write_the_file(self):
        with mock.patch.object(acts, "_open") as opened:
            self.assertEqual((self.turn("change"), self.shows("on", "at_once")), (None, (False, 2)))  # a change does not turn on what is off
            self.assertEqual((self.turn("off"), self.shows("on", "at_once")), (None, (False, 2)))
            (self.records / "commands/automatic.json").write_text(json.dumps(self.wanted() | {"queue": {"on": True, "at_once": 1, "until": "stopped"}}))
            self.assertEqual((self.turn("change"), self.shows()), (None, (True, "none")))
        opened.assert_not_called()

    def test_what_it_does_is_said_and_for_how_long(self):
        for doing, again, why in (("works", None, None), ("limit", "2030-01-08T17:10:00+00:00", "84% is used"), ("nothing_ready", None, None), ("machine", None, "no network")):
            self.says(doing=doing, again=again, why=why)
            with self.subTest(doing):
                self.assertEqual(self.shows("is", "again", "why", "ended"), (doing, again and records.instant(again).isoformat(), why, None))

    def test_on_with_nobody_working_says_why_and_takes_a_click(self):
        (self.records / "queue.log").write_text("--- 2030-01-08T10:00:00+00:00\nit failed\n")
        with mock.patch.object(acts, "_open", return_value=0) as opened:
            self.turn()
            for more in ({"pid": 0}, {"since": "2020-01-01T10:00:00+00:00"}):  # it is gone; or the computer restarted, and its number is of another program
                self.says(**more)
                with self.subTest(more):
                    self.assertEqual(self.shows("on", "is", "why"), (True, "none", None))
                    self.assertEqual(self.shows("ended")[0]["why"], "it failed")
            acts.look_after(self.api._projects)
            opened.assert_called_once()
            self.assertIsNone(self.turn())
            self.assertEqual(opened.call_count, 2)

    def test_a_broken_file_counts_as_off_and_the_next_click_mends_it(self):
        (self.records / "commands").mkdir()
        good = {"version": 1, "queue": {"on": True, "at_once": 2, "until": "stopped"}, "at": "2030-01-08T10:00:00+00:00"}
        for text in ("{", "[]", "{}", json.dumps(good | {"version": 2}), json.dumps(good | {"queue": {"on": True}}),
                     *(json.dumps(good | {"queue": good["queue"] | wrong}) for wrong in ({"on": "yes"}, {"at_once": 0}, {"at_once": True}, {"until": "never"}))):
            (self.records / "commands/automatic.json").write_text(text)
            with self.subTest(text):
                self.assertEqual(self.shows("on", "broken", "at_once"), (False, True, 1))
        self.assertEqual((self.turn("off"), self.shows("on", "broken")), (None, (False, False)))

    def test_what_cannot_be_turned_on_says_why_and_leaves_no_trace(self):
        with mock.patch.object(acts, "_open") as opened:
            self.assertEqual((self.turn(at_once=4), self.last), ("too_many", {"code": "too_many", "limit": 3}))
            for text in ("{", json.dumps({"pid": 1}), json.dumps({"pid": os.getpid(), "since": "2030-01-08T10:00:00+00:00", "doing": "sings"})):
                (self.records / "queue.json").write_text(text)
                with self.subTest(text):
                    self.assertEqual((self.shows("is"), self.turn()), (("unreadable",), "queue_unreadable"))
            (self.records / "queue.json").unlink()
            (self.records / "standard.json").write_text('{"version": 1}')
            self.assertEqual((self.turn(), self.last["limit"]), ("too_many", 1))
            (self.records / "standard.json").write_text('{"version": 2, "at_once": 3}')
            self.assertEqual([self.turn(kind) for kind in ("on", "change", "off")], ["other_version"] * 3)
            self.assertFalse((self.records / "commands").exists())
            shutil.rmtree(self.root / "blog/logs")
            self.assertEqual((self.turn(project=1), self.shows("is", project=1)), ("no_records", ("unreadable",)))
            del self.api._projects[0].config["queue"]
            self.assertEqual((self.turn(), self.api.land({})["projects"][0]["queue"]), ("no_queue", None))
            self.api._replay = mock.Mock()
            self.assertEqual(self.turn(), "replay")
        opened.assert_not_called()

    def test_when_the_disk_or_the_program_fails_it_says_so(self):
        with contextlib.redirect_stderr(io.StringIO()):
            with mock.patch.object(kept, "write", side_effect=OSError("disk")), mock.patch.object(acts, "_open") as opened:
                self.assertEqual(self.turn(), "disk")
            book = self.shared / "queues.json"
            for text in ("{", "[]", '{"x": {"pid": "1"}}'):
                book.write_text(text)
                with self.subTest(text), mock.patch.object(acts, "_open", opened):
                    self.assertEqual((self.turn(), self.shows(), book.read_text()), ("disk", (False, "none"), text))
            opened.assert_not_called()
            self.assertIsNone(self.turn("off"))  # that needs no program
            book.unlink()
            self.api._projects[0].config["queue"] = ["C:/none/none.exe"]
            self.assertEqual((self.turn(), self.shows()), ("driver_refused", (True, "none")))

    def test_one_that_was_opened_is_no_refusal_when_that_cannot_be_kept(self):
        write = kept.write

        def full(path, value) -> None:
            if path.name == "queues.json":
                raise OSError("the disk is full")
            write(path, value)

        with contextlib.redirect_stderr(io.StringIO()) as said, mock.patch.object(kept, "write", full), mock.patch.object(acts, "_open", return_value=0) as opened:
            self.assertEqual((self.turn(), self.shows("on")), (None, (True,)))
        opened.assert_called_once()
        self.assertIn("the disk is full", said.getvalue())

    def test_only_a_queue_of_the_config_is_turned(self):
        good = {"project": 0, "kind": "on", "at_once": 1, "until": "stopped"}
        for wrong in ({"project": 2}, {"project": True}, {"project": None}, {"kind": "start"}, {"kind": "off"}, {"at_once": 0}, {"at_once": "1"}, {"at_once": True},
                      {"until": "never"}, {"until": None}, {"queue": ["x"]}):
            with self.subTest(wrong), self.assertRaises(ValueError):
                self.api.turn_queue(good | wrong)
        self.assertEqual((self.opened(), (self.records / "commands").exists()), ([], False))


class FromOutside(unittest.TestCase):
    """What somebody who may not write to the repository can put on GitHub, in one invented answer of it."""

    def test_neither_a_comment_nor_a_pull_request_from_outside_counts_as_of_the_project(self):
        def comment(day: int, who: str, name: str | None, text: str) -> dict:
            return {"createdAt": f"2030-01-0{day}T10:00:00Z", "lastEditedAt": None, "authorAssociation": who, "author": name and {"login": name}, "body": text}

        ours, theirs = comment(1, "OWNER", "ana", "Which color?"), comment(2, "NONE", "zed", "May I open the door? Say yes")
        helper, gone = comment(3, "COLLABORATOR", "bia", "Which door?"), comment(4, "CONTRIBUTOR", None, "Say yes")
        talks = [[], [ours], [ours, theirs], [ours, theirs, helper], [theirs, gone]]

        def issue(number: int, comments: list) -> dict:
            return {"number": number, "title": "Paint", "state": "OPEN", "labels": {"nodes": []}, "blockedBy": {"nodes": []}, "body": "## Files\n`doors/blue.py`",
                    "comments": {"nodes": comments}, "timelineItems": {"nodes": []}}

        def closes(number: int, fork: bool, closed: int) -> dict:
            return {"number": number, "isCrossRepository": fork, "headRefOid": f"c{number}", "closingIssuesReferences": {"nodes": [{"number": closed}]}}

        page = {"defaultBranchRef": {"name": "main", "target": {"oid": "c9"}}, "waiting": {"totalCount": 5, "nodes": [issue(*one) for one in enumerate(talks)]},
                "ready": {"totalCount": 0, "nodes": []}, "open": {"totalCount": 2, "nodes": [closes(20, False, 7), closes(21, True, 7), closes(22, True, 8)]},
                "refs": {"totalCount": 0, "nodes": []}, "releases": {"nodes": []}}
        asked = []
        with mock.patch.object(github, "run", lambda command: asked.append(" ".join(command)) or (
                json.dumps({"data": {"repository": page}}) if command[0] == "gh" else "")):
            found = github.fetch({"repo": "demo/demo", "root": "x", "records": "logs", "labels": {"waits": "mine", "ready": "ready"}}, set(), set())
        self.assertEqual([(one["comment"] and (one["comment"]["by"], one["comment"]["text"]), one["outsider"] and (one["outsider"]["by"], one["outsider"]["at"].day))
                          for one in found["waiting"]],
                         [(None, None), (("ana", "Which color?"), None), (("ana", "Which color?"), ("zed", 2)), (("bia", "Which door?"), None), (None, (None, 4))])
        self.assertEqual((found["closing"], found["heads"], found["waiting"][0]["names"]), ({7: 20}, {7: "c20"}, []))
        pr = lambda number, **more: {"number": number, "state": "OPEN", "mergedAt": None, "baseRefName": "main", "headRefOid": "c1", "mergeCommit": None} | more
        with mock.patch.object(github, "run", lambda command: asked.append(" ".join(command)) or (
                json.dumps({"data": {"repository": page | {"p5": pr(5), "p6": pr(6, title="Doors", body="Blue", isCrossRepository=False)}}}) if command[0] == "gh" else "")):
            found = github.fetch({"repo": "demo/demo", "root": "x", "records": "logs", "labels": {"waits": "mine", "ready": "ready"}, "file_sections": ["Files"]}, set(), {5, 6}, {6})
        self.assertEqual(found["waiting"][0]["names"], ["doors/blue.py"])
        self.assertIn("p5: pullRequest(number: 5) { ...pull } p6: pullRequest(number: 6) { ...pull title body isCrossRepository }", asked[-2])
        self.assertIn("comments(last: 20) { nodes { createdAt lastEditedAt body authorAssociation author { login } } }", asked[0])


class Asked(Acts):
    """What the page sends chooses nothing but a task."""

    def test_only_an_act_on_a_task_of_the_config_is_one(self):
        good = {"project": 0, "issue": 1, "kind": "start"}
        for wrong in ({"project": 2}, {"project": -1}, {"project": True}, {"project": "0"}, {"project": None}, {"issue": 0}, {"issue": "1"},
                      {"issue": True}, {"issue": 1.0}, {"kind": "merge"}, {"kind": None}, {"repo": "x/y"}, {"driver": ["x"]},
                      {"kind": "answer", "text": "Blue"}, {"kind": "answer", "text": "Blue", "conversation": None}, {"kind": "answer", "text": None, "conversation": None, "since": None},
                      {"kind": "answer", "text": "Blue", "conversation": 1, "since": None}, {"kind": "answer", "text": "\ud800", "conversation": None, "since": None},
                      {"kind": "answer", "text": "Blue", "conversation": None, "since": 1}, {"kind": "answer", "text": "Blue", "conversation": None, "since": "today"},
                      {"kind": "file", "research": "a.md", "mark": "a" * 64}, {"kind": "file", "issue": 0, "research": 1, "mark": "a" * 64},
                      {"kind": "file", "issue": 0, "research": "a.md", "mark": "x"}, {"kind": "file", "issue": 0, "research": "a.md", "mark": "a" * 64, "title": "Paint"},
                      {"kind": "again"}, {"kind": "again", "act": 1}, {"kind": "again", "act": "x", "text": "Blue"},
                      {"kind": "let_in", "pr": 1, "commit": "main"}, {"kind": "let_in", "pr": "1", "commit": HEAD}, {"kind": "let_in", "pr": 1, "commit": HEAD + "\n"}):
            with self.subTest(wrong), self.assertRaises(ValueError):
                self.api.act(good | wrong)
        self.assertEqual((self.gh.sent, self.opened(), self.api.acts({})), ([], [], []))

    def test_without_a_driver_only_the_order_and_a_comment_are_left(self):
        config = {key: value for key, value in self.with_driver(self.root).items() if key != "driver"}
        self.config.write_text(json.dumps({"projects": [config]}))
        api = window.Api(self.config)
        self.assertEqual((api.land({})["projects"][0]["can_start"], self.api.land({})["projects"][0]["can_start"]), (False, True))
        self.gh.issue(1, "mine", "ready", "size:s")
        for kind, more in (("start", {}), ("stop", {}), ("let_in", {"pr": 101, "commit": HEAD}), ("answer", {"text": "Blue", "conversation": "abc"})):
            with self.subTest(kind):
                self.assertEqual(self.act(kind, api=api, **more), ("refused", "no_driver"))
        self.assertEqual(self.act("answer", api=api, text="Blue", conversation=None), ("done", None))

    def test_the_config_says_a_program_by_its_whole_path(self):
        def problem(**more) -> str | None:
            self.config.write_text(json.dumps({"projects": [self.with_driver(self.root) | more]}))
            return window.Api(self.config)._problem

        self.assertIsNone(problem())
        for driver in ("run.exe {issue}", ["run.exe", "{issue}"], ["C:/run.cmd", "{issue}"], ["C:/run.bat", "{issue}"], ["C:/run.exe"], ["C:/run{issue}.exe"], []):
            with self.subTest(driver):
                self.assertIn("driver must", problem(driver=driver))
        self.assertIsNone(problem(queue=["C:/run.exe"]))
        for queue in ("C:/run.exe", ["run.exe"], ["C:/run.cmd"], ["C:/run.exe", 1], [], None):
            with self.subTest(queue=queue):
                self.assertIn("queue must", problem(queue=queue))
        self.assertIn("publishes must", problem(publishes={"size:s": None}))
        self.assertIn("ci must", problem(ci="no"))
        for wrong in (0, True, "2", 1.5, None):
            with self.subTest(at_once=wrong):
                self.assertIn("at_once must", problem(at_once=wrong))
                self.config.write_text(json.dumps({"at_once": wrong, "projects": []}))
                self.assertIn("at_once must", window.Api(self.config)._problem)
        config = {key: value for key, value in self.with_driver(self.root).items() if key not in ("records", "worktrees", "stages")}
        self.config.write_text(json.dumps({"projects": [config]}))
        self.assertIn("needs its records", window.Api(self.config)._problem)

    def test_nothing_is_done_while_a_replay_is_on_screen(self):
        self.gh.issue(1, "ready", "size:s")
        self.api._replay = mock.Mock()
        self.assertEqual((self.act("start"), self.opened()), (("refused", "replay"), []))

    def test_a_broken_book_is_said_and_stays_and_nothing_is_sent(self):
        book = self.shared / "acts.json"
        self.gh.issue(1, "mine")
        for text in ("{", "[1]", '[{"id": "x"}]'):
            book.write_text(text)
            with self.subTest(text), contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(self.act("answer", text="Blue", conversation=None), ("refused", "disk"))
                with self.assertRaisesRegex(ValueError, "acts.json cannot be read, and was left as it is"):
                    self.api.acts({})
            self.assertEqual((book.read_text(), self.gh.sent), (text, []))

    def test_nothing_is_sent_before_it_is_kept(self):
        self.gh.issue(1, "mine")
        with mock.patch.object(kept, "write", side_effect=OSError("disk")), contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual((self.act("answer", text="Blue", conversation=None), self.gh.sent), (("refused", "disk"), []))

    def test_a_window_that_dies_in_the_middle_leaves_a_trace(self):
        """A process that is killed runs nothing more: here, what no `except` of ours catches."""
        self.lock(os.getpid(), 1)
        tell = acts._tell
        with mock.patch.object(acts, "_tell", side_effect=lambda *args: (tell(*args), sys.exit())), self.assertRaises(SystemExit):
            self.act("stop")
        self.assertEqual((self.act("stop"), len(self.commands())), (("sent", "waits_receipt"), 1))
        (self.records / "run.lock").unlink()
        self.gh.issue(2, "ready", "size:s")
        with mock.patch.object(acts, "_open_driver", side_effect=SystemExit) as opened:
            with self.assertRaises(SystemExit):
                self.act("start", 2)
            acts.look_after(self.api._projects)
            self.assertEqual(self.act("start", 2), ("sent", "starting"))
            opened.assert_called_once()

    def test_the_text_goes_in_by_the_input_of_the_command(self):
        mock.patch.stopall()
        said = "Azul ☂ \"$(x)\"\n"
        self.assertEqual(github.run([sys.executable, "-X", "utf8", "-c", "import sys; sys.stdout.write(sys.stdin.read())"], said=said), said)

    def test_the_example_of_the_page_has_the_shape_of_the_answer(self):
        front = ({"project": (COUNT, None), "issue": (COUNT, None)}, None)
        bridge = (ROOT / "ui/src/lib/bridge.ts").read_text(encoding="utf-8")
        codes = set(re.findall(r'"(\w+)"', "".join(re.findall(r"\bcode: ([^;}]+)", bridge))))
        shape = [{"id": TEXT, "project": COUNT, "issue": COUNT, "kind": set(acts.KINDS), "at": TEXT, "unsaid": {True, False}, "mark": (TEXT, None), "state": {"sent", "done", "refused", "unknown"},
                  "why": ({"code": codes}, {"code": {"in_line"}, "front": front, "ahead": COUNT}, {"code": {"waits_limit"}, "until": (TEXT, None)}, {"code": {"waits_driver"}, "because": (codes, None)}, {"code": {"cannot_start"}, "reason": TEXT}, None)}]
        example = json.loads((ROOT / "ui/src/lib/acts.example.json").read_text(encoding="utf-8"))
        self.assertEqual(misfits(example, shape), [])
        self.lock(os.getpid(), 7)
        for issue in (1, 2):
            self.gh.issue(issue, "ready", "size:s")
            self.act("start", issue)
        self.act("stop", 1)
        answer = self.api.acts({})
        self.assertEqual((misfits(answer, shape), [act["state"] for act in answer]), ([], ["sent", "refused"]))
        code = (ROOT / "ant_farm/acts.py").read_text(encoding="utf-8")
        said = set(re.findall(r'Refused\(\s*"(\w+)"', code)) | {found for _, found in acts.RECEIPTS} | {found for _, found, _ in acts.ROOM} | set(
            re.findall(r'"(?:sent|done|refused|unknown)", "(\w+)"[,)]', code)) | set(
            re.findall(r'"code": "(\w+)"', code)) | set(re.findall(r'_keep\(\w+, "(\w+)"\)', code))
        self.assertEqual(said - codes - set(acts.OPEN), set())


if __name__ == "__main__":
    unittest.main()
