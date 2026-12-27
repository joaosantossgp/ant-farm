"""The reading of the records and of GitHub. Every name, number and time here is invented."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from unittest import mock

from ant_farm import __main__ as window
from ant_farm import records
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

    def test_a_log_that_passes_midnight_goes_on_to_the_next_day(self):
        lines = records.parse_log("23:59:00 --- 2030-01-01, issue #7\n00:01:00 stage 1 started: Check\nmore of it\n")
        self.assertEqual((lines[1]["at"] - lines[0]["at"]).total_seconds(), 120)
        self.assertEqual(lines[1]["text"], "stage 1 started: Check\nmore of it")

    def test_a_start_that_was_refused_is_no_running_time(self):
        text = "10:00:00 --- 2030-01-01, issue #7\n10:00:00 stage 1 started: Check\n11:00:00 refused: no\n"
        self.assertEqual(records.run_view(records.parse_log(text), None)["minutes"], 0)

    def test_the_newest_reading_of_the_limit_counts_and_an_old_one_is_over(self):
        rows, _ = records.parse_ledger(ledger_line(1, "08:00", 10, quota_before={"five_hour": 0.1, "seven_day": 0.1}))
        read = records.parse_log(LOG + "10:20:00 refused: 88% of the 5-hour Claude quota is used (cap 80%)\n")
        found = records.quota(rows, [read], read[-1]["at"] + timedelta(hours=5))
        self.assertEqual((found["five_hour"]["share"], found["five_hour"]["over"]), (0.88, True))
        self.assertEqual((found["seven_day"]["share"], found["seven_day"]["over"]), (0.2, False))
        self.assertEqual(records.quota([], [], read[-1]["at"]), {"five_hour": None, "seven_day": None})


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
            return {"issue": number, "title": f"Paint door {number}", "open": True, "labels": names, "blocked": []}

        self.project.github = {
            "at": datetime.now().astimezone(), "base": "main", "unreleased": None, "release": None, "waiting": [],
            "ready": [issue(number, names) for number, names in ready], "closing": {}, "branches": {}, "cut": [],
            "issues": {number: issue(number, names) for number, names in (labels or {}).items()}, "prs": prs or {}} | more

    def lock(self, pid: int, issue: int = 7) -> None:
        (self.records / "run.lock").write_text(json.dumps({"pid": pid, "issue": issue}), encoding="utf-8")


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
        self.assertEqual((board["lock"], board["running"]), ("dead", None))
        self.assertIn("A run ended without cleaning up", [notice["title"] for notice in board["notices"]])
        (self.records / "run.lock").write_text("{", encoding="utf-8")
        self.assertEqual(self.project.board()["lock"], "unreadable")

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

    def test_the_state_of_the_running_issue_is_not_opened(self):
        self.save(7, stopped="a decision")
        self.lock(os.getpid(), 7)
        self.assertEqual(self.project.board()["needs"], [])

    def test_what_waits_for_the_owner(self):
        self.save(1, stopped="look at the color", held=True)
        self.save(2, stopped="a decision is missing", stage=4, pr=None)
        self.save(3, stopped="the disk is full", stopped_machine=True)
        self.save(4, stopped="look at it", held=True)
        self.save(5, stopped="look at it", held=True)
        self.assertEqual([item["issue"] for item in self.project.board()["needs"]], [1, 2, 4, 5])
        self.github(labels={1: ["mine", "size:s"], 2: ["mine", "size:s"], 3: ["size:s"], 4: ["mine"], 5: ["size:s"]},
                    prs={104: {"state": "MERGED", "mergedAt": "2030-01-02T10:00:00Z", "baseRefName": "main",
                               "mergeCommit": {"oid": "abc"}}},
                    waiting=[{"issue": 8, "title": "Pick a color", "since": None, "body": "", "comment": None}])
        (self.records / "ledger.jsonl").write_text("", encoding="utf-8")
        board = self.project.board()
        # 3 is the machine's problem, 4 was merged on GitHub, 5 lost its label: the owner said go.
        self.assertEqual([(item["issue"], item["kind"]) for item in board["needs"]], [(1, "green"), (2, "stopped"), (8, "label")])
        self.assertEqual([item["issue"] for item in board["delivered"]], [4])
        self.assertEqual([(item["issue"], item["why"]) for item in board["next"]],
                         [(1, "waits for you"), (2, "waits for you"), (3, None), (5, None)])

    def test_the_order_and_the_reasons_of_what_comes_next(self):
        self.github([(1, ["size:s"]), (2, ["size:s", "p1"]), (3, ["p0"]), (4, ["size:s", "mine"]), (5, ["size:s"])],
                    branches={5: "feat/5-door"})
        self.assertEqual([(item["issue"], item["why"]) for item in self.project.board()["next"]], [
            (3, "needs one size:* label, has 0"), (2, None), (1, None), (4, "waits for you"),
            (5, "already started by someone: branch feat/5-door")])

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
        with mock.patch("ant_farm.github.run", side_effect=RuntimeError("no network")):
            self.project._fetch()
        board = self.project.board()
        self.assertEqual([notice["title"] for notice in board["notices"]],
                         ["The ledger could not be read", "GitHub could not be read"])
        self.assertIsNone(board["delivered"])
        self.assertEqual(len(board["next"]), 1)


if __name__ == "__main__":
    unittest.main()
