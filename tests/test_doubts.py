"""Two readings of the app that deny each other. Every name, number and time here is invented."""
import json
import os
import re
import unittest
from datetime import datetime, timedelta
from unittest import mock

from ant_farm import __main__ as window
from ant_farm import doubts, failures, land, measures
from ant_farm.board import Project
from test_records import LOG, Demo, ledger_line

NOW = datetime(2030, 1, 8, 12).astimezone()
CHECKS = {check.name: check for check in doubts.CHECKS}
ago = lambda minutes: NOW - timedelta(minutes=minutes)  # noqa: E731


class Doubting(Demo):
    def setUp(self):
        super().setUp()
        patch = mock.patch.object(failures, "note")
        self.note = patch.start()
        self.addCleanup(patch.stop)
        patch = mock.patch.object(failures, "caught", side_effect=lambda exc: self.fail(repr(exc)))
        patch.start()
        self.addCleanup(patch.stop)
        self.doubts = doubts.Doubts([self.project])
        self.now = NOW

    def land(self, said: dict | None = None) -> dict:
        return land.every([self.project], NOW, said)

    def board(self, **more) -> dict:
        return self.project.board() | {"index": 0} | more

    def look(self, lasts: timedelta, every: float = 30, **answers) -> list[tuple]:
        """What was noted after the window read these again and again for so long."""
        self.note.reset_mock()
        until = self.now + lasts
        while self.now <= until:
            for name, answer in answers.items():
                self.doubts.look(name, answer, self.now)
            self.now += timedelta(seconds=every)
        return [call.args for call in self.note.call_args_list]

    def notes(self, name: str, **answers) -> list[tuple]:
        """The numbers of what the check `name` notes, in a window that sees these for a little longer than it asks for."""
        self.doubts = doubts.Doubts([self.project])
        found = self.look(CHECKS[name].lasts + timedelta(minutes=1), **answers)
        self.assertLessEqual({args[:2] for args in found}, {(CHECKS[name].place, CHECKS[name].says)})
        return [args[2:] for args in found]


class Limit(Doubting):
    def setUp(self):
        super().setUp()
        (self.records / "runs/1").mkdir()
        (self.records / "runs/1/run.log").write_text(
            "10:00:00 --- 2030-01-08, issue #1\n10:01:00 refused: 84% of the 5-hour Claude quota is used (cap 80%)\n", encoding="utf-8")

    def said(self, short: float = 0.2, week: float | None = 0.3, minutes: float = 5) -> dict:
        shares = {"five_hour": short, "seven_day": week}
        return self.land({"at": ago(minutes), "windows": {name: {"share": share, "resets": None} for name, share in shares.items() if share is not None}})

    def deed(self, until: str | None = "2030-01-08T14:00:00+00:00", **more) -> list[dict]:
        return [{"project": 0, "issue": 1, "state": "sent", "why": {"code": "waits_limit", "until": until}} | more]

    def test_a_start_that_waits_for_the_limit_while_there_is_room(self):
        self.assertEqual(self.notes("limit", land=self.said(), acts=self.deed()), [(0.8, 0.3)])

    def test_the_window_that_says_a_start_would_wait_while_there_is_room(self):
        found = self.said()
        found["projects"][0]["limited"] = {"until": None}
        self.assertEqual(self.notes("limit", land=found, acts=[]), [(0.8, 0.3)])

    def test_what_looks_alike(self):
        for name, found, deeds in (
                ("nothing waits", self.said(), []), ("it waits for its turn", self.said(), self.deed(why={"code": "in_line"})),
                ("nobody said until when", self.said(), self.deed(until=None)), ("of another project", self.said(), self.deed(project=1)),
                ("no room", self.said(0.8), self.deed()), ("no room in the week", self.said(week=0.95), self.deed()),
                ("the week was not read", self.said(week=None), self.deed()), ("an old reading", self.said(minutes=20), self.deed())):
            with self.subTest(name):
                self.assertEqual(self.notes("limit", land=found, acts=deeds), [])

    def test_a_reading_of_before_the_refusal(self):
        log = self.records / "runs/1/run.log"
        log.write_text(log.read_text(encoding="utf-8").replace("10:01:00", "11:58:00"), encoding="utf-8")
        self.assertEqual(self.notes("limit", land=self.said(), acts=self.deed()), [])

    def test_a_driver_that_never_said_what_it_accepts(self):
        (self.records / "runs/1/run.log").write_text("10:00:00 --- 2030-01-08, issue #1\n10:01:00 refused: 84% of the 5-hour Claude quota is used\n", encoding="utf-8")
        self.assertEqual(self.notes("limit", land=self.said(), acts=self.deed()), [])


class Queue(Doubting):
    def answers(self, broken: bool = True, **more) -> dict:
        """`broken`: the rule of what is next loses every task."""
        with mock.patch.object(Project, "_next", return_value=[]) if broken else mock.patch.object(land, "LOGS_EVERY_S", 0):
            return {"land": self.land(), "board": self.board(), "acts": []} | more

    def test_a_free_task_that_the_queue_lost(self):
        self.github([(1, ["size:s"]), (2, ["size:s"])])
        self.assertEqual(self.notes("queue", **self.answers()), [(2, 0)])

    def test_what_looks_alike(self):
        self.github([(1, ["size:s"])])
        on_its_way = {"project": 0, "issue": 1, "state": "sent", "why": None}
        self.assertEqual(self.notes("queue", **self.answers(acts=[on_its_way])), [])  # it is in a line
        self.assertEqual(self.notes("queue", **self.answers(broken=False)), [])  # it can start, and the window says so
        for name, ready, more in (("it waits for the person", ["size:s", "mine"], {}), ("it has no size", [], {}), ("somebody has it", ["size:s"], {"branches": {1: "feat/1-door"}})):
            for broken in (True, False):
                with self.subTest(name, broken=broken):
                    self.github([(1, ready)], **more)
                    self.assertEqual(self.notes("queue", **self.answers(broken)), [])

    def test_a_queue_that_was_not_read(self):
        self.assertEqual(self.notes("queue", **self.answers()), [])  # no look at GitHub yet
        self.github([(1, ["size:s"])])
        answers = self.answers()
        self.assertEqual(self.notes("queue", land=answers["land"], board=answers["board"]), [])  # nor the acts


class Run(Doubting):
    def setUp(self):
        super().setUp()
        self.lock(os.getpid(), 7)
        (self.records / "runs/7").mkdir()
        (self.records / "runs/7/run.log").write_text(LOG, encoding="utf-8")  # it began at 10:00

    def ended(self, clock: str, issue: int = 7) -> dict:
        at = datetime.fromisoformat(f"2030-01-01T{clock}").astimezone()
        (self.records / "ledger.jsonl").write_text(ledger_line(issue, "08:00", 0, started=(at - timedelta(minutes=9)).isoformat(), ended=at.isoformat()), encoding="utf-8")
        return {"land": self.land(), "board": self.board()}

    def test_a_run_that_the_ledger_says_is_over(self):
        self.assertEqual(self.notes("run", **self.ended("10:30:00")), [(None, None)])

    def test_a_run_that_is_over_while_another_one_ended_after_it(self):
        self.ended("10:30:00")
        with (self.records / "ledger.jsonl").open("a", encoding="utf-8") as ledger:
            ledger.write("\n" + ledger_line(9, "20:00", 5))
        answers = {"land": self.land(), "board": self.board()}
        self.assertEqual(self.notes("run", **answers), [(None, None)])
        with mock.patch.object(Project, "_ledger", side_effect=PermissionError("the door is locked")):
            self.assertEqual(self.notes("run", **answers), [])  # a missing reading

    def test_a_run_whose_program_is_gone(self):
        for lock in ("none", "dead"):
            self.assertEqual(self.notes("run", land=self.land(), board=self.board(lock=lock)), [(None, None)])

    def test_what_looks_alike(self):
        self.assertEqual(self.notes("run", land=self.land(), board=self.board()), [])  # its first run, with no ledger
        for name, clock, issue in (("its run of before", "09:50:00", 7), ("it began again in the same second", "10:00:00.900", 7), ("another task", "10:30:00", 9)):
            with self.subTest(name):
                self.assertEqual(self.notes("run", **self.ended(clock, issue)), [])
        self.assertEqual(self.notes("run", land=self.land(), board=self.board(lock="unreadable")), [])

    def test_a_driver_that_cleans_up_after_its_last_line(self):
        over, lasts = self.ended("10:30:00"), CHECKS["run"].lasts
        self.assertEqual(self.look(lasts - timedelta(minutes=1), **over), [])
        (self.records / "run.lock").unlink()
        self.assertEqual(self.look(timedelta(minutes=9), land=self.land(), board=self.board()), [])


class Wait(Doubting):
    def answer(self, since: datetime | None, merged: datetime | None, looked: datetime = NOW, **more) -> dict:
        (self.records / "ledger.jsonl").write_text(ledger_line(8, "08:00", 0, ended=merged.isoformat()) if merged else "", encoding="utf-8")
        self.github(at=looked, waiting=[{"issue": 8, "title": "Pick a color", "since": since, "body": "", "comment": None, "outsider": None}])
        return {"board": self.board(**more)}

    def test_a_merged_task_that_still_waits(self):
        self.assertEqual(self.notes("wait", **self.answer(ago(60), ago(30))), [(None, None)])

    def test_what_looks_alike(self):
        for name, answer in (
                ("it asks something new", self.answer(ago(10), ago(30))), ("it was not merged", self.answer(ago(60), None)),
                ("nobody knows since when", self.answer(None, ago(30))), ("GitHub was read before the merge", self.answer(ago(60), ago(30), looked=ago(31)))):
            with self.subTest(name):
                self.assertEqual(self.notes("wait", **answer), [])
        self.project.failed = {"at": NOW, "why": "no network"}
        self.assertEqual(self.notes("wait", **self.answer(ago(60), ago(30))), [])


class Total(Doubting):
    def answer(self, tasks: int = 6, **more) -> dict:
        rows = [{"ended": ago(day * 24 * 60).isoformat(), "missing": [], "overlapped": False, "stages": {"4": 10.1, "7": 3.3, "9": 0.7}} for day in range(tasks)]
        return {"management": {"last": measures._group(rows) | more, "before": measures._group(rows[:2])}}

    def test_days_that_are_not_all_the_tasks(self):
        self.assertEqual(self.notes("total", **self.answer(tasks=6, days={"2030-01-08": 5})), [(6, 5)])

    def test_stages_that_are_not_all_the_time(self):
        self.assertEqual(self.notes("total", **self.answer(stages={"tasks": 6, "parts": {"4": 0.5, "7": 0.25}, "minutes": 14})), [(1, 0.75)])

    def test_what_looks_alike(self):
        for name, answer in (("all of it", self.answer()), ("too few tasks", self.answer(tasks=3)), ("no task", self.answer(tasks=0)),
                             ("no stage was read", self.answer(stages={"tasks": 0, "parts": None, "minutes": None}))):
            with self.subTest(name):
                self.assertEqual(self.notes("total", **answer), [])


class Time(Doubting):
    """For how long two readings disagree, with the check of the queue."""

    def setUp(self):
        super().setUp()
        self.github([(1, ["size:s"])])
        with mock.patch.object(Project, "_next", return_value=[]):
            self.wrong = {"land": self.land(), "board": self.board(), "acts": []}
        self.right = {"land": self.land(), "board": self.board(), "acts": []}
        self.lasts, self.short = CHECKS["queue"].lasts, CHECKS["queue"].lasts - timedelta(seconds=30)

    def test_one_that_ends_within_its_time_is_not_noted_nor_added_to_the_next(self):
        for _ in range(3):
            self.assertEqual(self.look(self.short, **self.wrong), [])
            self.assertEqual(self.look(timedelta(0), **self.right), [])

    def test_one_that_goes_on_is_noted_once_until_it_ends(self):
        self.assertEqual(len(self.look(10 * self.lasts, **self.wrong)), 1)
        self.assertEqual(self.look(timedelta(0), **self.right), [])
        self.assertEqual(len(self.look(self.lasts, **self.wrong)), 1)

    def test_nobody_knows_what_was_while_the_window_did_not_look(self):
        self.assertEqual(self.look(timedelta(0), **self.wrong), [])
        self.now += timedelta(hours=1)
        self.assertEqual(self.look(timedelta(0), **self.wrong), [])

    def test_an_old_reading_is_missing(self):
        self.look(timedelta(0), board=self.wrong["board"], acts=[])
        self.now += timedelta(minutes=2)
        self.assertEqual(self.look(10 * self.lasts, land=self.wrong["land"]), [])


class Window(Doubting):
    def test_each_check_says_what_can_be_kept_of_a_rule_that_exists(self):
        for check in doubts.CHECKS:
            self.assertTrue(failures._KIND.fullmatch(check.says) and failures._PLACE.fullmatch(check.place), check.name)
            file, rule = check.place.split(" ")
            self.assertRegex((window.HOME / file).read_text(encoding="utf-8"), rf"def {re.escape(rule)}\(")

    def test_a_check_that_fails_takes_no_answer_from_the_page(self):
        with mock.patch.object(failures, "caught") as caught:
            self.doubts.look("management", {}, NOW)
        self.assertIsInstance(caught.call_args.args[0], KeyError)

    def test_the_window_hands_on_what_it_read_and_never_a_replay(self):
        config = self.root / "demo.json"
        config.write_text(json.dumps({"projects": [self.project.config]}), encoding="utf-8")
        api = window.Api(config)
        with mock.patch.object(Project, "look_at_github"), mock.patch.object(Project, "look_at_parts"), mock.patch.object(api._doubts, "look") as look:
            for ask in (api.land, api.read, api.acts, lambda _: api.management({"project": 0})):
                ask({})
            self.assertEqual([call.args[0] for call in look.call_args_list], ["land", "board", "acts", "management"])
            self.assertEqual(look.call_args_list[1].args[1]["index"], 0)
            look.reset_mock()
            api._replay = mock.Mock(folder=self.records, issue=7, speed=1, done=False, now=lambda: NOW)
            api.read({})
            look.assert_not_called()


if __name__ == "__main__":
    unittest.main()
