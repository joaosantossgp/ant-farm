"""The standard of docs/driver.md: its example read with the code of the window, and what a project lacks of it. All invented."""
import contextlib
import io
import json
import shutil
import sys
import unittest
from datetime import datetime
from pathlib import Path
from unittest import mock

from ant_farm import __main__ as window
from ant_farm import acts, github, land, records, standard
from ant_farm.board import Project
from test_acts import Acts
from test_records import Demo

ROOT = Path(__file__).resolve().parents[1]
EXAMPLE = ROOT / "docs/driver-example"
LABELS = json.dumps([{"name": name} for name in ("waits-for-me", "ready", "epic", "size:s", "priority:p0")])


class Example(Demo):
    def setUp(self):
        super().setUp()
        self.place = self.root / "paint-shop"
        shutil.copytree(EXAMPLE / "logs", self.place / "logs")
        self.given = json.loads((EXAMPLE / "config.json").read_text(encoding="utf-8"))["projects"][0]
        for run in (self.place / "logs/runs").glob("*/state.json"):
            state = json.loads(run.read_text(encoding="utf-8"))
            state["worktree"] = str(self.place / ".trees" / Path(state["worktree"]).name)
            Path(state["worktree"]).mkdir(parents=True)
            run.write_text(json.dumps(state), encoding="utf-8")
        self.ignored, self.run = True, github.run
        patch = mock.patch.object(github, "run", self.fake)
        patch.start()
        self.addCleanup(patch.stop)
        self.program = Path(sys.executable).as_posix()

    def fake(self, command: list[str], **_) -> str:
        if command[0] == "gh":
            return LABELS
        assert command[3] == "check-ignore", command
        if not self.ignored:
            raise RuntimeError("git exited with 1")
        return ""

    def shop(self, without: tuple = (), **more) -> Project:
        """The project of the example, put in a folder of this test."""
        config = self.given | {"root": str(self.place)} | {key: [self.program, *self.given[key][1:]] for key in ("driver", "queue")} | more
        file = self.root / "shop.local.json"
        file.write_text(json.dumps({"projects": [{key: value for key, value in config.items() if key not in without}]}), encoding="utf-8")
        api = window.Api(file)
        self.assertIsNone(api._problem)
        return api._projects[0]

    def test_the_example_is_what_the_window_reads(self):
        project, now = self.shop(), datetime(2030, 1, 8, 12).astimezone()
        with mock.patch.object(records, "pid_alive", return_value=True), mock.patch.object(records, "still_there", return_value=True):
            board, short = project.board(), land.land(project, 0, now, {"five_hour": None, "seven_day": None})
        self.assertEqual((board["error"], short["problem"], [notice["title"] for notice in board["notices"]]), (None, None, []))
        self.assertEqual((board["running"][0]["issue"], short["driver"], board["queue_end"]["why"]), (9, "running", "nothing can start: 2 issues wait for the owner"))
        self.assertEqual(short["queue"], {
            "on": True, "at_once": 2, "until": "stopped", "broken": False, "most": 2, "is": "limit", "since": records.instant("2030-01-08T08:00:01+00:00"),
            "again": records.instant("2030-01-08T13:00:00+00:00"), "why": "84% of the 5-hour Claude quota is used (cap 80%)", "ended": None})
        with mock.patch.object(records, "still_there", return_value=False):
            self.assertEqual([project.queue()[key] for key in ("on", "is", "ended")], [True, "none", board["queue_end"]])
        asks, green = short["waits"]
        self.assertEqual((asks["issue"], asks["kind"], asks["questions"][0]["recommended"], asks["conversation"][-1]), (7, "question", "Blue", "7"))
        self.assertEqual((green["issue"], green["kind"], green["pr"]), (8, "green", 18))
        self.assertEqual([(item["issue"], item["pr"], item["minutes"]) for item in board["delivered"]], [(5, 15, 40)])
        self.assertEqual((short["last"]["title"], short["spent"]["tasks"], board["quota"]["five_hour"]["share"]), ("Sell green doors", 1, 0.1))
        view = project.board(opened=7)["opened"]["view"]
        self.assertEqual((view["stage"]["number"], view["ai"]), (4, "demo-1"))
        self.assertEqual([step["kind"] for step in view["stages"][-1]["steps"]], ["said", "tool", "tool", "refused", "thought", "said", "note"])

    def test_the_commands_of_the_example_are_the_ones_the_window_writes_and_reads(self):
        written, = (EXAMPLE / "logs/commands/inbox").glob("*.json")
        given = json.loads(written.read_text(encoding="utf-8"))
        _, entry, text = acts._entry([self.shop()], {"project": 0, "kind": "answer", "since": None, "version": None} | {key: given[key] for key in ("issue", "text", "conversation")})
        acts._tell(entry | {"id": given["id"]}, text)
        self.assertEqual(json.loads((self.place / "logs/commands/inbox" / written.name).read_text(encoding="utf-8")), given)
        self.assertEqual(written.stem, given["id"])
        wanted = self.place / "logs/commands/automatic.json"
        before = json.loads(wanted.read_text(encoding="utf-8"))
        wanted.unlink()
        with mock.patch.object(records, "still_there", return_value=True):
            self.assertIsNone(acts.turn_queue([self.shop()], {"project": 0, "kind": "on", "at_once": 2, "until": "stopped"}))
        after = json.loads(wanted.read_text(encoding="utf-8"))
        self.assertEqual(after | {"at": before["at"]}, before)
        receipt, = (EXAMPLE / "logs/commands/receipts").glob("*.json")
        answered = {"id": receipt.stem, "folder": str(self.place / "logs"), "step": "told", "moved": entry["moved"]}
        acts._receive(answered, acts._command(answered))
        self.assertEqual((answered["state"], answered["why"]), ("refused", {"code": "over"}))

    def test_the_example_lacks_nothing(self):
        self.assertEqual(standard.missing(self.shop()), [])

    def test_what_is_missing_is_said(self):
        logs = self.place / "logs"

        def says(words: str, project: Project | None = None) -> None:
            with self.subTest(words):
                self.assertTrue([line for line in standard.missing(project or self.shop()) if words in line], standard.missing(project or self.shop()))

        says("does not say how to open its driver", self.shop(without=("driver",)))
        says("the program of its driver does not exist", self.shop(driver=["C:/none/none.exe", "{issue}"]))
        says("the program of its queue does not exist", self.shop(queue=["C:/none/none.exe"]))
        says("no words for what a merge publishes", self.shop(without=("publishes",)))
        says("its folder is not on this computer", self.shop(root="C:/none/none"))
        says("its driver has never run", self.shop(records="other"))
        says("it has no driver", self.shop(without=("driver", "queue", "records", "worktrees", "stages")))
        says("GitHub has no label blocked, which the config calls waits", self.shop(labels=self.given["labels"] | {"waits": "blocked"}))
        says("GitHub has no label unseen, which the config calls new", self.shop(labels=self.given["labels"] | {"new": "unseen"}))
        says("GitHub has no label that begins with rank:", self.shop(labels=self.given["labels"] | {"priority": "rank:"}))
        self.ignored = False
        says("git does not ignore its records")
        self.ignored = True
        with mock.patch.object(github, "run", side_effect=RuntimeError("no network")):
            says("its GitHub cannot be read")
        for name, text, words in (
                ("standard.json", '{"version": 2}', "follows version 2 of the standard"), ("standard.json", "{", "follows version unreadable"),
                ("commands/automatic.json", "{", "its queue counts as off"), ("queue.json", "{", "nobody knows whether its queue works"),
                ("run.lock", "{", "its run.lock cannot be read"), ("ledger.jsonl", "{\n", "its ledger has lines that cannot be read: 1"),
                ("runs/7/state.json", "{", "the saved run of #7 cannot be read"), ("runs/8/run.log", "10:00:00 hello\n", "the log of #8 names no stage")):
            before = (logs / name).read_text(encoding="utf-8")
            (logs / name).write_text(text, encoding="utf-8")
            says(words)
            (logs / name).write_text(before, encoding="utf-8")
        (logs / "run-2.lock").write_text("{", encoding="utf-8")
        says("its run-2.lock cannot be read")
        (logs / "run-2.lock").unlink()
        state = json.loads((logs / "runs/7/state.json").read_text(encoding="utf-8"))
        (logs / "runs/7/state.json").write_text(json.dumps({key: value for key, value in state.items() if key not in ("title", "conversation")}), encoding="utf-8")
        says("the saved run of #7 has no title")
        says("names no conversation")
        for name, words in (("standard.json", "does not say which version"), ("ledger.jsonl", "it has no ledger yet"), ("runs/8/run.log", "the log of #8 cannot be read")):
            (logs / name).unlink()
            says(words)

    def test_the_command_says_it_for_each_project(self):
        self.shop()
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            out.reconfigure = lambda **_: None
            self.assertEqual(window.check_projects(self.root / "shop.local.json"), 0)
            self.shop(without=("driver",))
            self.assertEqual(window.check_projects(self.root / "shop.local.json"), 1)
            self.assertEqual(window.check_projects(self.root / "none.json"), 1)
        lines = out.getvalue().splitlines()
        self.assertEqual(lines[0], "Paint shop: follows the standard")
        self.assertTrue(lines[1].startswith("Paint shop: the config does not say how to open its driver") and "There is no none.json" in lines[2])

    def test_git_itself_says_what_it_ignores(self):
        self.run(["git", "init", "-q", str(self.place)])
        with mock.patch.object(github, "run", lambda command, **more: LABELS if command[0] == "gh" else self.run(command, **more)):
            self.assertEqual([line.partition(",")[0] for line in standard.missing(self.shop())], ["git does not ignore its records"])
            (self.place / ".gitignore").write_text("logs/\n")
            self.assertEqual(standard.missing(self.shop()), [])

    def test_the_config_to_copy_can_be_read(self):
        self.assertIsNone(window.Api(ROOT / "config.example.json")._problem)


class OtherVersion(Acts):
    def test_a_driver_of_another_version_is_shown_and_asked_for_nothing(self):
        self.gh.issue(1, "mine", "ready", "size:s")
        (self.records / "standard.json").write_text('{"version": 2}')
        for kind, more in (("start", {}), ("stop", {}), ("let_in", {"pr": 101, "commit": "a1" * 20}), ("answer", {"text": "Blue", "conversation": "abc"})):
            with self.subTest(kind):
                self.assertEqual(self.act(kind, **more), ("refused", "other_version"))
        self.assertEqual((self.act("answer", text="Blue", conversation=None), self.opened(), self.commands()), (("done", None), [], []))
        self.assertIn("The driver follows another standard", [notice["title"] for notice in self.api.read({"project": 0})["notices"]])
        self.assertIn("follows version 2", self.api.land({})["projects"][0]["problem"])


if __name__ == "__main__":
    unittest.main()
