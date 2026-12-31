"""The reading of the records and of GitHub. Every name, number and time here is invented."""
import json
import os
import subprocess
import sys
import tempfile
import time
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from unittest import mock

from ant_farm import __main__ as window
from ant_farm import github, records
from ant_farm.board import Project

LOG = """10:00:00 --- 2030-01-01, issue #7
10:00:01 stage 1 started: Check the machine
10:00:02 stage 1 done
10:00:03 stage 4 started: Author session
10:00:04 Read C:/work/demo/.trees/7-blue-door/src/door.py
10:05:00 refused: Bash This command requires approval
10:10:00 author session 1 (first): effort high, 596 s, turns 12, input 1, quota used {'five_hour': 0.5, 'seven_day': 0.2}
10:10:00 stage 4 done
10:10:01 stage 8 started: Act on the result
10:10:02 stage 8 done
10:10:03 stage 4 started: Author session
10:12:00 Edit C:\\work\\demo\\.trees\\7-blue-door\\src\\door.py
"""


def ledger_line(issue: int, start: str, minutes: float, result: str = "merged", **more) -> str:
    started = datetime.fromisoformat(f"2030-01-01T{start}:00+00:00")
    return json.dumps({"issue": issue, "title": f"Paint door {issue}", "pr": issue + 100, "started": started.isoformat(),
                       "ended": (started + timedelta(minutes=minutes)).isoformat(), "result": result, **more})


class Reading(unittest.TestCase):
    def test_a_line_that_cannot_be_read_is_counted_and_the_others_stay(self):
        text = "\n".join([ledger_line(1, "08:00", 10), "{broken", '{"issue": 2}', "[]", ledger_line(3, "09:00", 5)])
        rows, bad = records.parse_ledger(text)
        self.assertEqual([row["issue"] for row in rows], [1, 3])
        self.assertEqual(bad, [2, 3, 4])

    def test_the_estimate_adds_the_runs_of_a_task_and_keeps_to_the_merged_ones(self):
        rows, _ = records.parse_ledger("\n".join([
            ledger_line(1, "08:00", 10, "stopped: a conflict"), ledger_line(1, "09:00", 20), ledger_line(2, "10:00", 60),
            ledger_line(3, "11:00", 5, "stopped: a conflict"), ledger_line(4, "12:00", 1, "merged outside the driver"),
            ledger_line(9, "13:00", 500)]))
        self.assertEqual(records.estimate(rows, records.minutes(rows), 9, 40), {
            "tasks": 2, "low": 30, "high": 60, "longer": 1, "more_low": 20, "more_high": 20})
        self.assertEqual(records.estimate(rows, records.minutes(rows), 9, 70)["longer"], 0)
        self.assertEqual(records.estimate([], {}, 9, 0)["tasks"], 0)

    def test_a_running_log_says_its_stage_time_and_attempts(self):
        lines = records.parse_log(LOG)
        view = records.run_view(lines, lines[-1]["at"] + timedelta(minutes=3), "C:/work/demo", ".trees")
        self.assertEqual((view["stage"]["number"], view["stage"]["name"]), (4, "Author session"))
        self.assertEqual((view["minutes"], view["starts"], view["sessions"], view["repairs"]), (15, 1, 2, 1))
        self.assertEqual((view["last"]["tool"], view["last"]["text"]), ("Edit", "src\\door.py"))
        first = view["stages"][2]["steps"]
        self.assertEqual([(step["kind"], step["tool"]) for step in first], [("tool", "Read"), ("refused", "Bash"), ("note", None)])
        self.assertEqual(first[2]["text"], "Session 1 ended (first): 10 min, 12 turns, high effort")

    def test_what_the_agent_says_and_thinks_are_steps_of_their_own(self):
        text = LOG + """10:12:00 model: demo-0
10:12:01 model: demo-1
10:12:02 said: Vou pintar a porta em C:/work/demo/.trees/7-blue-door/src: <b>azul</b>
10:12:03 thought: stage 4 done? 97% of the 5-hour Claude quota is used
10:12:04 said:
10:12:05 model: the one of last week
"""
        view = records.run_view(records.parse_log(text), None, "C:/work/demo", ".trees")
        self.assertEqual([(step["kind"], step["tool"], step["text"]) for step in view["stages"][-1]["steps"][1:]], [
            ("said", None, "Vou pintar a porta em src: <b>azul</b>"), ("thought", None, "stage 4 done? 97% of the 5-hour Claude quota is used"),
            ("note", None, "said:"), ("note", None, "model: the one of last week")])
        self.assertEqual((view["ai"], view["stage"]["until"], view["sessions"]), ("demo-1", None, 2))
        self.assertIsNone(records.run_view(records.parse_log(LOG), None)["ai"])
        self.assertEqual(records.log_quota(text), records.log_quota(LOG))  # an agent that talks of the limit is no reading of it

    def test_a_run_that_goes_on_says_its_own_ai_and_effort_and_never_the_one_of_an_earlier_run(self):
        def says(*lines: str) -> tuple:
            text = "".join(f"10:{at // 60:02}:{at % 60:02} {line}\n" for at, line in enumerate(lines))
            parsed = records.parse_log(text)
            view = records.run_view(parsed, parsed[-1]["at"])
            return view["ai"], view["effort"], view["choosing"]

        opens, ready, branch, author = "--- 2030-01-01, issue #7", "stage 2 started: Check", "stage 3 started: Branch", "stage 4 started: Author session"
        begun = (opens, ready, branch, author)
        chosen = (*begun, "model: demo-1", "effort: high")
        choosing, unsaid = (None, None, True), (None, None, False)
        for name, lines, found in (
                ("nothing chosen", begun, choosing),
                ("chosen and not started", chosen, ("demo-1", "high", False)),
                ("chosen before the branch", (opens, ready, "model: demo-1", "effort: high", branch), ("demo-1", "high", False)),
                ("two AIs", (*chosen, "Read door.py", "model: demo-2"), ("demo-2", None, False)),
                ("two AIs with their efforts", (*chosen, "model: demo-2", "effort: low"), ("demo-2", "low", False)),
                ("the same AI named again", (*chosen, "model: demo-1"), ("demo-1", "high", False)),
                ("no effort", (*begun, "model: demo-1"), ("demo-1", None, False)),
                ("an old driver", (*begun, "Read door.py"), unsaid),
                ("an old driver that writes no commands", (*begun, "stage 4 done", "stage 5 started: Local checks"), unsaid),
                ("started again", (*chosen, opens, ready), choosing),
                ("a new run", (*chosen, *begun), choosing),
                ("a new run with the same AI and no effort", (*chosen, opens, ready, "model: demo-1", branch), ("demo-1", None, False)),
                ("a new run by an old driver", (*chosen, *begun, "Read door.py"), unsaid),
                ("the same run, with the author again", (*chosen, opens, ready, author), choosing),
                ("the same run, only to the merge", (*chosen, opens, ready, "stage 9 started: Merge"), ("demo-1", "high", False))):
            with self.subTest(name):
                self.assertEqual(says(*lines), found)
        self.assertEqual([step["text"] for step in records.run_view(records.parse_log(LOG + "10:12:01 effort: high\n"), None)["stages"][-1]["steps"][1:]], [])

    def test_a_failed_command_has_its_answer_found_by_its_words_and_not_by_its_place(self):
        def failed(action: str, answer: object) -> str:
            return f"failed: {json.dumps({'action': action, 'answer': answer})}"

        paint, look = "Bash python C:/work/demo/paint.py", "Read door.py"
        said = [paint, look, failed(paint, "<b>No</b> brush in C:\\work\\demo\\tools\n97% of the 5-hour Claude quota is used"), paint, failed(paint, ""),
                failed("Bash never ran", "No"), failed(look, None), "failed: {broken", "failed: the machine"]
        text = LOG + "".join(f"10:13:{second:02} {words}\n" for second, words in enumerate(said))
        lines = records.parse_log(text)
        steps = records.run_view(lines, None, "C:/work/demo", ".trees")["stages"][-1]["steps"][1:]
        first = len(lines) - len(said)
        self.assertEqual([(step["text"], step["failed"]) for step in steps[:3]], [
            ("python paint.py", {"answer": "<b>No</b> brush in tools\n97% of the 5-hour Claude quota is used", "line": first + 2}),
            ("door.py", None), ("python paint.py", {"answer": "", "line": first + 4})])
        self.assertEqual([(step["kind"], step["text"], step["failed"]) for step in steps[3:]], [("note", words, None) for words in said[5:]])  # never hidden
        self.assertEqual(records.log_quota(text), records.log_quota(LOG))  # what a command answers is no reading of the limit

    def test_a_log_that_passes_midnight_goes_on_to_the_next_day(self):
        lines = records.parse_log("23:59:00 --- 2030-01-01, issue #7\n00:01:00 stage 1 started: Check\nmore of it\n")
        self.assertEqual((lines[1]["at"] - lines[0]["at"]).total_seconds(), 120)
        self.assertEqual(lines[1]["text"], "stage 1 started: Check\nmore of it")

    def test_a_start_that_was_refused_is_no_running_time(self):
        text = "10:00:00 --- 2030-01-01, issue #7\n10:00:00 stage 1 started: Check\n11:00:00 refused: no\n"
        self.assertEqual(records.run_view(records.parse_log(text), None)["minutes"], 0)

    def test_the_newest_reading_of_the_limit_counts_and_an_old_one_is_over(self):
        rows, _ = records.parse_ledger(ledger_line(1, "08:00", 10, quota_before={"five_hour": 0.1, "seven_day": 0.1}))
        text = LOG + "10:20:00 refused: 88% of the 5-hour Claude quota is used (cap 80%)\n"
        last = records.parse_log(text)[-1]["at"]
        found = records.quota(rows, [records.log_quota(text)], last + timedelta(hours=5))
        self.assertEqual((found["five_hour"]["share"], found["five_hour"]["over"]), (0.88, True))
        self.assertEqual((found["seven_day"]["share"], found["seven_day"]["over"]), (0.2, False))
        rows[0]["quota"] = json.loads('{"five_hour": NaN, "seven_day": Infinity}')
        self.assertEqual(records.quota(rows, [[(last, {"five_hour": True, "seven_day": -1}, last)]], last), {"five_hour": None, "seven_day": None})
        self.assertEqual(records.quota([], [], last), {"five_hour": None, "seven_day": None})

    def test_no_folder_leaves_the_text_as_it_is(self):
        text = r"Read C:/work/demo/.trees/7-blue-door/src\door.py"
        for worktrees in ("", ".trees"):
            self.assertEqual(records.shorten(text, "", worktrees), text)

    def test_the_folder_of_the_project_and_of_a_worktree_are_dropped(self):
        for text, short in (
                ("Read C:/work/demo/src/door.py", "Read src/door.py"),
                (r"Read C:\work\demo\src\door.py", r"Read src\door.py"),
                ("Read C:/work/demo/.trees/7-blue-door/src/door.py", "Read src/door.py"),
                (r"Read C:\work\demo\.trees\7-blue-door\src\door.py", r"Read src\door.py"),
                ("Read c:/WORK/Demo/.Trees/7-Blue-Door/src/Door.py", "Read src/Door.py"),
                (r"Bash cp C:/work/demo/a.py C:\work\demo\.trees\7-blue-door\b.py", "Bash cp a.py b.py"),
                ('Bash cd "C:/work/demo/.trees/7-blue-door" && ls', 'Bash cd "" && ls'),
                ("It works in C:/work/demo.", "It works in .")):
            for root in ("C:/work/demo", r"C:\work\demo", "C:/work/demo/"):
                with self.subTest(text=text, root=root):
                    self.assertEqual(records.shorten(text, root, ".trees"), short)

    def test_a_folder_that_only_begins_with_the_same_letters_stays_whole(self):
        for name in ("demo-two", "demo2", "demolition", "demo_old", "demo.old"):
            for text in (f"Read C:/work/{name}/src/door.py", rf"Read C:\work\{name}\src\door.py"):
                with self.subTest(text=text):
                    self.assertEqual(records.shorten(text, "C:/work/demo", ".trees"), text)

    def test_the_last_queue_counts_with_the_first_line_of_its_reason(self):
        first = "--- 2030-01-01T10:00:00+00:00\nnothing can start\n"
        self.assertEqual(records.queue_end(first), {"at": records.instant("2030-01-01T10:00:00+00:00"), "why": "nothing can start"})
        self.assertEqual(records.queue_end(first + "--- 2030-01-02T11:00:00+00:00\nthe limit --- 80%\nmore of it\n"),
                         {"at": records.instant("2030-01-02T11:00:00+00:00"), "why": "the limit --- 80%"})

    def test_a_queue_with_no_date_that_can_be_read_is_none(self):
        good = "--- 2030-01-01T10:00:00+00:00\nnothing can start\n"
        for text in ("", "nothing can start\n", good.removeprefix("--- "), "--- soon\nnothing can start\n",
                     good + "--- soon\nnothing can start\n"):
            with self.subTest(text=text):
                self.assertIsNone(records.queue_end(text))

    def test_a_queue_with_nothing_under_it_has_an_empty_reason(self):
        for end in ("", "\n"):
            self.assertEqual(records.queue_end(f"--- 2030-01-01T10:00:00+00:00{end}"),
                             {"at": records.instant("2030-01-01T10:00:00+00:00"), "why": ""})


def spending(*runs: tuple) -> list[dict]:
    """Rows of runs of an hour each, one after the other: (issue, cost, five_hour before and after, result)."""
    lines = [ledger_line(issue, f"{hour:02}:00", 60, *result, usage={"cost_usd": cost},
                         quota_before={"five_hour": before}, quota_after={"five_hour": after})
             for hour, (issue, cost, before, after, *result) in enumerate(runs)]
    return records.parse_ledger("\n".join(lines))[0]


class Spending(unittest.TestCase):
    def test_spent_counts_an_issue_once(self):
        rows = spending((1, 4, 0, 0, "stopped: a conflict"), (2, 3, 0, 0), (1, 6, 0, 0), (1, 6, 0, 0), (3, None, 0, 0))
        since = rows[0]["started"]
        self.assertEqual(records.spent(rows, since), 9)
        self.assertEqual(records.spent(rows, since + timedelta(hours=1, minutes=1)), 5)  # of issue 1 only the 2 it added
        self.assertEqual(records.spent([], since), 0)

    def test_a_run_that_starts_again_counts_whole(self):
        rows = spending((1, 40, 0, 0, "stopped: a conflict"), (1, None, 0, 0, "machine stop: no"), (1, 12, 0, 0, "stopped: no"), (1, 15, 0, 0))
        self.assertEqual([cost for _, cost in records.added(rows)], [40, 0, 12, 3])
        self.assertEqual(records.task_costs(rows), [55])

    def test_old_rows_have_no_cost_and_no_reading(self):
        rows, bad = records.parse_ledger("\n".join([
            ledger_line(1, "08:00", 10), ledger_line(2, "09:00", 10, usage={}, quota_after=None),
            ledger_line(3, "10:00", 10, usage="?", quota_before=[1], quota_after={"five_hour": "?"}),
            ledger_line(4, "11:00", 10, usage={"cost_usd": True}, quota_before={"five_hour": 0}, quota_after={"five_hour": 1})]))
        self.assertEqual((bad, [row["cost"] for row in rows], [row["quota_after"] for row in rows]),
                         ([], [None] * 4, [{}, {}, {"five_hour": "?"}, {"five_hour": 1}]))
        self.assertEqual((records.spent(rows, rows[0]["started"]), records.share_per_cost(rows, "five_hour")), (0, None))

    def test_a_reset_is_not_a_rise(self):
        rows = spending((1, 10, 0.1, 0.3), (2, 50, 0.9, 0.1), (3, 10, 0.1, 0.2), (3, 10, 0.2, 0.9), (4, 10, 0.2, 0.2))
        # 0.2 and 0.1 for 10 each, nothing for the 10 of issue 4. The second run of issue 3 added no cost.
        self.assertAlmostEqual(records.share_per_cost(rows, "five_hour"), 0.01)
        self.assertIsNone(records.share_per_cost(rows, "seven_day"))
        self.assertIsNone(records.share_per_cost(spending((1, 10, 0.1, 0.14)), "five_hour"))
        self.assertAlmostEqual(records.share_per_cost(spending((1, 10, 0.01, 0.06)), "five_hour"), 0.005)

    def test_fits_says_a_range(self):
        # 0.01 of the window for each unit: the cheap one (25th of 100) takes 0.1 and the dear one (75th) 0.2.
        rows = spending((1, 5, 0, 0.05), (2, 10, 0, 0.1), (3, 15, 0, 0.15), (4, 20, 0, 0.2), (5, 40, 0, 0.4))
        self.assertEqual(records.fits(rows, "five_hour", 0.6), (3, 6))
        self.assertEqual(records.fits(rows, "five_hour", 0.05), (0, 0))
        self.assertEqual(records.fits(rows, "five_hour", -0.1), (0, 0))

    def test_too_few_tasks_say_nothing(self):
        few = [(number, 10, 0, 0.1) for number in (1, 2, 3, 4)]
        self.assertIsNone(records.fits(spending(*few), "five_hour", 1))
        self.assertIsNone(records.fits(spending(*few, (5, 10, 0, 0.1, "stopped: a conflict")), "five_hour", 1))
        self.assertIsNone(records.fits(spending(*few, (5, None, 0, 0.1)), "five_hour", 1))
        self.assertIsNone(records.fits(spending(*[(number, 10, 0, 0) for number in range(9)]), "five_hour", 1))


class Command(unittest.TestCase):
    def test_a_call_ends_at_its_limit_with_all_it_started(self):
        """The child is gone and its own child holds the pipe; or both are there, and both are ended."""
        with tempfile.TemporaryDirectory() as folder:
            mark = Path(folder) / "pid"
            for stays in ("", "time.sleep(20)"):
                child = "import time; time.sleep(6)"
                code = (f"import pathlib, subprocess, sys, time; child = subprocess.Popen([sys.executable, '-c', {child!r}]); "
                        f"pathlib.Path({str(mark)!r}).write_text(str(child.pid)); {stays}")
                began = time.monotonic()
                with self.assertRaisesRegex(RuntimeError, "timed out after 1.5 s"):
                    github.run([sys.executable, "-c", code], timeout=1.5)
                self.assertLess(time.monotonic() - began, 5)
                if stays:
                    self.assertFalse(records.pid_alive(int(mark.read_text())))
            while records.pid_alive(int(mark.read_text())):
                time.sleep(0.05)


class Window(unittest.TestCase):
    def test_the_window_stays_on_its_own_page(self):
        page = window.ADDRESS
        for address in (page, page + "#x"):
            self.assertTrue(window.own_page(address), address)
        for address in ("https://github.com/demo/demo", "file:///C:/other.html", "about:blank", "data:text/html,x",
                        page + "?x", "http" + page.removeprefix("https"), window.PAGE.as_uri(), "https://ant-farm.example.test/index.html"):
            self.assertFalse(window.own_page(address), address)

    def test_only_pages_of_github_open_in_the_browser(self):
        with mock.patch("webbrowser.open") as opened:
            for url in ("http://github.com/a", "https://github.com.demo.test/a", "https://github.com@demo.test/a",
                        "https://demo.test/github.com", "file:///C:/a.exe", "https://github.com:1/a", "javascript:1", ""):
                with self.assertRaises(ValueError, msg=url):
                    window.Api.open_link(None, {"url": url})
            opened.assert_not_called()
            window.Api.open_link(None, {"url": "https://github.com/demo/demo/issues/1"})
            opened.assert_called_once()


class Demo(unittest.TestCase):
    """A project folder of its own."""

    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        patch = mock.patch.dict(os.environ, {"ANT_FARM_SHARED": str(self.root / "shared")})
        patch.start()
        self.addCleanup(patch.stop)
        self.records = self.root / "logs"
        (self.records / "runs").mkdir(parents=True)
        self.project = Project({"name": "Demo", "repo": "demo/demo", "root": str(self.root), "records": "logs",
                                "worktrees": ".trees", "stages": 10,
                                "labels": {"waits": "mine", "ready": "ready", "goal": "epic", "exactly_one": "size:",
                                           "priority": "p"}})

    def save(self, issue: int, **state) -> None:
        folder = self.records / "runs" / str(issue)
        folder.mkdir()
        (self.root / ".trees" / f"{issue}-door").mkdir(parents=True)
        (folder / "state.json").write_text(json.dumps({
            "issue": issue, "title": f"Paint door {issue}", "stage": 9, "pr": issue + 100, "owner_asked": True,
            "worktree": str(self.root / ".trees" / f"{issue}-door")} | state), encoding="utf-8")

    def github(self, ready=(), labels=None, prs=None, **more) -> None:
        def issue(number, names):
            return {"issue": number, "title": f"Paint door {number}", "open": True, "labels": names, "blocked": [], "names": []}

        self.project.github = {
            "at": datetime.now().astimezone(), "base": "main", "head": "0" * 40, "unreleased": None, "release": None, "waiting": [],
            "ready": [issue(number, names) for number, names in ready], "opened": [], "milestones": [],
            "closing": {}, "heads": {}, "branches": {}, "cut": [], "fronts_cut": [], "merged": [],
            "issues": {number: issue(number, names) for number, names in (labels or {}).items()}, "prs": prs or {}} | more

    def lock(self, pid: int, issue: int = 7, name: str = "run.lock") -> None:
        (self.records / name).write_text(json.dumps({"pid": pid, "issue": issue}), encoding="utf-8")


class Folder(Demo):
    """The board made from it."""

    def test_a_run_is_alive_only_while_its_process_is(self):
        self.assertEqual(records.read_lock(self.records)["state"], "none")
        self.lock(os.getpid())
        self.assertEqual(records.read_lock(self.records)["state"], "alive")
        gone = subprocess.Popen([sys.executable, "-c", ""])
        gone.wait()
        self.lock(gone.pid)
        board = self.project.board()
        self.assertEqual((board["lock"], board["running"]), ("dead", []))
        self.assertIn("A run ended without cleaning up", [notice["title"] for notice in board["notices"]])
        (self.records / "run.lock").write_text("{", encoding="utf-8")
        self.assertEqual(self.project.board()["lock"], "unreadable")

    def runs(self) -> tuple[str, list[int], list[str]]:
        board = self.project.board()
        return board["lock"], [run["issue"] for run in board["running"]], [notice["title"] for notice in board["notices"]]

    def test_every_run_is_in_the_list_whatever_its_number(self):
        for issue, name in ((7, "run.lock"), (12, "run-10.lock"), (9, "run-2.lock"), (5, "run-old.lock"), (6, "run-3.lock.tmp")):
            self.lock(os.getpid(), issue, name)
        self.assertEqual(self.runs(), ("alive", [7, 9, 12], []))
        self.assertEqual([task["issue"] for task in self.project.tasks()["tasks"] if task["group"] == "runs"], [7, 9, 12])
        self.assertEqual([self.project.board(opened=issue)["opened"]["live"] for issue in (7, 9, 5)], [True, True, False])

    def test_the_second_run_is_there_when_only_it_is_left(self):
        self.lock(os.getpid(), 9, "run-2.lock")
        self.assertEqual(self.runs(), ("alive", [9], []))

    def test_a_run_that_died_leaves_the_other_alone(self):
        self.lock(1, 7)
        self.lock(os.getpid(), 9, "run-2.lock")
        with mock.patch.object(records, "pid_alive", lambda pid: pid == os.getpid()):
            self.assertEqual(self.runs(), ("alive", [9], ["A run ended without cleaning up"]))
            self.lock(2, 8, "run-3.lock")
            notices = self.project.board()["notices"]
        self.assertEqual((len(notices), len({notice["key"] for notice in notices})), (2, 2))

    def test_a_run_that_picks_goes_beside_one_that_has_its_task(self):
        self.lock(os.getpid(), 7)
        self.lock(os.getpid(), 0, "run-2.lock")
        self.assertEqual(self.runs(), ("alive", [7, 0], []))
        self.assertEqual([task["issue"] for task in self.project.tasks()["tasks"]], [7])

    def test_a_lock_that_cannot_be_read_hides_no_other(self):
        (self.records / "run-2.lock").write_text("{", encoding="utf-8")
        self.assertEqual(self.runs(), ("unreadable", [], ["The lock of the driver cannot be read"]))
        self.lock(os.getpid(), 7)
        self.assertEqual(self.runs(), ("alive", [7], ["A lock of the driver cannot be read"]))
        (self.records / "run-2.lock").unlink()
        with mock.patch("os.listdir", side_effect=PermissionError("the door is locked")):
            self.assertEqual(self.runs(), ("alive", [7], ["A lock of the driver cannot be read"]))

    def test_the_same_task_in_two_files_counts_once(self):
        self.lock(os.getpid(), 7)
        self.lock(os.getpid(), 7, "run-2.lock")
        self.assertEqual(self.runs(), ("alive", [7], []))
        self.lock(1, 7)
        with mock.patch.object(records, "pid_alive", lambda pid: pid == os.getpid()):
            self.assertEqual(self.runs(), ("alive", [7], []))  # it died once, and runs again

    def test_reading_does_not_stop_the_driver_from_deleting_the_file(self):
        self.lock(1)
        opened = records.os.fdopen

        def delete_while_open(*args):
            file = opened(*args)
            (self.records / "run.lock").unlink()
            return file

        records.os.fdopen = delete_while_open
        self.addCleanup(setattr, records.os, "fdopen", opened)
        self.assertIn('"pid": 1', records.read_text(self.records / "run.lock"))

    def test_a_file_is_read_again_only_when_it_changed(self):
        file, files, read = self.root / "a.txt", records.Files(), []

        def parse(text: str) -> str:
            read.append(text)
            return text

        file.write_text("one")
        self.assertEqual([files.get(file, parse), files.get(file, parse), read], ["one", "one", ["one"]])
        self.assertEqual(files.get(file, len), 3)  # another reading of the same file is kept apart
        file.write_text("three")
        self.assertEqual((files.get(file, parse), files.get(file, len)), ("three", 5))

    def test_the_state_of_an_issue_that_runs_is_not_opened(self):
        for issue in (7, 8, 9):
            self.save(issue, stopped="a decision")
        self.lock(os.getpid(), 7)
        self.lock(os.getpid(), 9, "run-2.lock")
        read, opened = records.read_text, []
        with mock.patch.object(records, "read_text", lambda path: opened.append(Path(path)) or read(path)):
            self.assertEqual([item["issue"] for item in self.project.board()["needs"]], [8])
            self.project.tasks()
            window.land.every([self.project], datetime.now().astimezone())
        self.assertEqual({path.parent.name for path in opened if path.name == "state.json"}, {"8"})

    def test_a_broken_question_is_none(self):
        good = {"conversation": "abc", "text": "Which color?", "recommended": "Blue", "why": "It is the one of the house",
                "options": [{"name": "Blue", "meaning": "As the house"}, {"name": "Red", "meaning": "It stands out"}]}
        broken = [None, "Which color?", [], good | {"text": " "}, good | {"options": []}, good | {"options": ["Blue"]},
                  good | {"options": [{"name": "Blue"}]}, good | {"options": None}, good | {"recommended": "Green"},
                  good | {"why": 3}, {"text": "Which color?"}]
        for issue, question in enumerate([good, good | {"recommended": None, "why": None}, *broken], 1):
            self.save(issue, stopped="a decision is missing", question=question)
        kept, bad = records.kept_runs(self.records, records.Files(), [])
        found = {run["issue"]: run["question"] for run in kept}
        self.assertEqual((bad, len(kept)), ([], 13))
        self.assertEqual({key: found[1][key] for key in ("text", "recommended", "why")}, {key: good[key] for key in ("text", "recommended", "why")})
        self.assertEqual(found.pop(1)["options"], [option | {"picture": None} for option in good["options"]])
        self.assertEqual((found[2]["recommended"], found.pop(2)["why"]), (None, None))
        self.assertEqual(set(found.values()), {None})

    def test_a_folder_of_runs_that_cannot_be_listed_is_said(self):
        self.save(1, stopped="a decision is missing")
        self.github([(1, ["size:s"]), (2, ["size:s"])])
        with mock.patch("os.scandir", side_effect=PermissionError("the door is locked")):
            board = self.project.board()
        self.assertIn("The saved runs cannot be listed", [notice["title"] for notice in board["notices"]])
        self.assertEqual(([item["issue"] for item in board["next"]], board["quota"]["five_hour"]), ([2], None))

    def test_what_waits_for_the_owner(self):
        self.save(1, stopped="look at the color", held=True)
        self.save(2, stopped="a decision is missing", stage=4, pr=None)
        self.save(3, stopped="the disk is full", stopped_machine=True)
        self.save(4, stopped="look at it", held=True)
        self.save(5, stopped="look at it", held=True)
        self.assertEqual([item["issue"] for item in self.project.board()["needs"]], [1, 2, 4, 5])
        self.github(labels={1: ["mine", "size:s"], 2: ["mine", "size:s"], 3: ["size:s"], 4: ["mine"], 5: ["size:s"]},
                    prs={104: {"state": "MERGED", "mergedAt": "2030-01-02T10:00:00Z", "baseRefName": "main",
                               "mergeCommit": {"oid": "abc"}},
                         101: {"state": "OPEN", "title": "Blue doors", "body": "Every door is blue.", "isCrossRepository": False},
                         103: {"state": "OPEN"}, 105: {"state": "OPEN"}},
                    waiting=[{"issue": 8, "title": "Pick a color", "since": None, "body": "", "comment": None, "outsider": None}])
        (self.records / "ledger.jsonl").write_text("", encoding="utf-8")
        board = self.project.board()
        # 3 is the machine's problem, 4 was merged on GitHub, 5 lost its label: the owner said go.
        self.assertEqual([(item["issue"], item["kind"]) for item in board["needs"]], [(1, "green"), (2, "stopped"), (8, "label")])
        self.assertEqual([item["change"] for item in board["needs"]], [{"title": "Blue doors", "body": "Every door is blue."}, None, None])
        self.project.github["prs"][101]["isCrossRepository"] = True  # anyone could write that
        self.assertIsNone(self.project.board()["needs"][0]["change"])
        self.assertEqual([item["issue"] for item in board["delivered"]], [4])
        self.assertEqual([(item["issue"], item["why"]) for item in board["next"]],
                         [(1, "waits for you"), (2, "waits for you"), (3, None), (5, None)])

    def test_a_run_whose_task_is_closed_on_github_asks_nothing(self):
        for issue, more in ((1, {"held": True}), (2, {"pr": None}), (3, {"held": True}), (4, {"held": True})):
            self.save(issue, stopped="look at it", **more)
        waits = lambda: [item["issue"] for item in self.project.board()["needs"]]
        self.assertEqual(waits(), [1, 2, 3, 4])  # GitHub was not read: nothing is hidden
        label = {"since": None, "body": "", "comment": None, "outsider": None}
        self.github(labels={issue: ["mine", "size:s"] for issue in (1, 2, 3, 4)},
                    prs={101: {"state": "OPEN"}, 103: {"state": "CLOSED"}, 104: {"state": "OPEN"}},
                    waiting=[label | {"issue": issue, "title": f"Paint door {issue}"} for issue in (3, 4)])
        for issue in (1, 2):
            self.project.github["issues"][issue]["open"] = False
        self.assertEqual(waits(), [4])  # the task 3 is open, but there is nothing to let in, and its label asked for just that
        self.assertEqual({item["issue"]: item["why"] for item in self.project.board()["next"]},
                         {1: "it is closed", 2: "it is closed", 3: "its pull request is closed", 4: "waits for you"})
        self.assertEqual([task["issue"] for task in self.project.tasks()["tasks"] if task["group"] == "waits"], [4])
        found, = window.land.every([self.project], datetime.now().astimezone())["projects"]
        self.assertEqual([item["issue"] for item in found["waits"]], [4])

    def test_the_order_and_the_reasons_of_what_comes_next(self):
        (self.root / ".trees/6-door").mkdir(parents=True)
        self.github([(1, ["size:s"]), (2, ["size:s", "p1"]), (3, ["p0"]), (4, ["size:s", "mine"]), (5, ["size:s"]), (6, ["size:s"])],
                    branches={5: "feat/5-door"})
        self.assertEqual([(item["issue"], item["why"]) for item in self.project.board()["next"]], [
            (3, "needs one size:* label, has 0"), (2, None), (1, None), (4, "waits for you"),
            (5, "already started by someone: branch feat/5-door"), (6, "already started by someone: work folder 6-door")])

    def test_a_start_that_was_killed_counts_in_the_time_of_the_task(self):
        (self.records / "ledger.jsonl").write_text(ledger_line(7, "12:00", 5) + "\n" + ledger_line(8, "12:00", 5), encoding="utf-8")
        (self.records / "runs/7").mkdir()
        (self.records / "runs/7/run.log").write_text(LOG, encoding="utf-8")
        self.assertEqual({item["issue"]: item["minutes"] for item in self.project.board()["delivered"]}, {7: 12, 8: 5})

    def test_published_only_when_the_newest_version_holds_the_merge(self):
        (self.records / "ledger.jsonl").write_text("\n".join(ledger_line(n, "08:00", 10) for n in (1, 2, 3)), encoding="utf-8")
        states = lambda: {item["issue"]: item["published"]["state"] for item in self.project.board()["delivered"]}
        self.assertEqual(states(), {1: "unknown", 2: "unknown", 3: "unknown"})
        pr = {"state": "MERGED", "mergedAt": "2030-01-02T10:00:00Z", "baseRefName": "main"}
        self.github(prs={101: pr | {"mergeCommit": {"oid": "old"}}, 102: pr | {"mergeCommit": {"oid": "new"}},
                         103: pr | {"mergeCommit": {"oid": "old"}, "baseRefName": "other"}},
                    unreleased={"new"}, release={"tag": "v1", "pre": False})
        self.assertEqual(states(), {1: "yes", 2: "no", 3: "unknown"})

    def test_a_failure_is_shown_and_the_last_look_stays(self):
        self.github([(1, ["size:s"])])
        with mock.patch("ant_farm.github.run", side_effect=RuntimeError("no network")), mock.patch.object(Project, "look_at_parts"):
            self.project._fetch()
        board = self.project.board()
        self.assertEqual([notice["title"] for notice in board["notices"]], ["GitHub could not be read"])
        self.assertEqual(len(board["next"]), 1)

    def test_a_pull_request_or_delivery_that_was_not_read_is_never_assumed(self):
        self.save(1, stopped="the disk is full", stopped_machine=True)
        self.save(2, stopped="the disk is full", stopped_machine=True)
        self.save(3, stopped="look at it", held=True)
        self.save(4, stopped="look at it", held=True)
        self.github(labels={1: ["size:s"], 2: ["size:s"], 3: ["mine", "size:s"], 4: ["mine", "size:s"]}, prs={102: {}, 104: {}})
        board = self.project.board()
        self.assertEqual([(item["issue"], item["why"]) for item in board["next"]], [(1, "?"), (2, "?"), (3, "waits for you"), (4, "waits for you")])
        self.assertEqual([item["issue"] for item in board["needs"]], [3, 4])
        short = lambda: window.land.every([self.project], datetime.now().astimezone())["projects"][0]
        self.assertEqual((short()["queued"], short()["next"]), (None, None))  # one of them may be able to start
        self.project.github["prs"] |= {101: {"state": "OPEN"}}
        self.assertEqual((short()["queued"], short()["next"]["issue"]), (1, 1))
        self.project.github["prs"] |= {101: {"state": "CLOSED"}, 102: {"state": "CLOSED"}}
        self.assertEqual((short()["queued"], short()["next"]), (0, None))
        plain = Project({key: value for key, value in self.project.config.items() if key not in ("records", "worktrees", "stages")})
        answer = {"defaultBranchRef": {"name": "main", "target": {"oid": "a" * 40}}, "waiting": {"totalCount": 0, "nodes": []},
                  "ready": {"totalCount": 0, "nodes": []}, "opened": {"totalCount": 0, "nodes": []}, "milestones": {"totalCount": 0, "nodes": []},
                  "open": {"totalCount": 0, "nodes": []}, "refs": {"totalCount": 0, "nodes": []}, "releases": {"nodes": []}}  # lacks `merged`
        with mock.patch("ant_farm.github.run", lambda command: "" if command[0] == "git" else json.dumps({"data": {"repository": answer}})):
            plain._fetch()
        shown = plain.board()
        self.assertIsNone(shown["delivered"])
        self.assertIn("GitHub could not be read", [notice["title"] for notice in shown["notices"]])
        found, = window.land.every([plain], datetime.now().astimezone())["projects"]
        self.assertEqual(found["week"], [None] * 7)


if __name__ == "__main__":
    unittest.main()
