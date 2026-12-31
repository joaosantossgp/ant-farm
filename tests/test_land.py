"""Every project in a short form, and the projects without a driver. Every name, number and time here is invented."""
import json
import os
import shutil
import threading
import time
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from unittest import mock

from ant_farm import __main__ as window
from ant_farm import board, github, land, measures, records, usage
from ant_farm.board import Project
from test_asking import QUESTION as WHOLE
from test_records import LOG, Demo, ledger_line

DRIVER = {"records", "worktrees", "stages"}
EXAMPLE = Path(__file__).resolve().parents[1] / "ui/src/lib/land.example.json"

# The answer of `land`, as ui/src/lib/bridge.ts says it. A set: one of these values. A tuple: one of these shapes.
TEXT, COUNT, MAYBE_TEXT, MAYBE_COUNT = str, int, (str, None), (int, None)
USUAL = ({"low": float, "high": float, "tasks": COUNT}, None)
SAYS = {"what": MAYBE_TEXT, "changes": MAYBE_TEXT, "otherwise": MAYBE_TEXT, "seen": (bool, None), "kind": ({"look", "research", "final"}, None),
        "pictures": [{"file": TEXT, "name": MAYBE_TEXT, "spot": ([float], None)}]}
LACKS = [{"text", "what", "changes", "otherwise", "why", "options", "recommended", "seen", "pictures", "kind"}]
LAND = {
    "index": COUNT, "name": TEXT, "repo": TEXT, "about": MAYBE_TEXT, "driver": {"running", "idle", "dead", "unreadable", "none"},
    "can_start": bool, "limited": ({"until": MAYBE_TEXT}, None),
    "problem": MAYBE_TEXT, "cut": [TEXT],
    "running": [{"issue": COUNT, "title": MAYBE_TEXT, "original": MAYBE_TEXT, "stage": ({"number": COUNT, "name": TEXT}, None),
                 "work": ({"carrier", "gardener", "soldier", "scout"}, None), "ai": MAYBE_TEXT, "effort": MAYBE_TEXT, "choosing": bool,
                 "minutes": MAYBE_COUNT}],
    "waits": [{"issue": COUNT, "title": MAYBE_TEXT, "original": MAYBE_TEXT, "named": bool, "kind": {"question", "green", "stopped", "label"}, "since": MAYBE_TEXT,
               "pr": MAYBE_COUNT, "questions": [{"text": TEXT, "options": [{"name": TEXT, "meaning": TEXT, "picture": MAYBE_TEXT}],
                                                "recommended": MAYBE_TEXT, "why": MAYBE_TEXT, "lacks": LACKS} | SAYS],
               "request": ({"recommended": ({"let_in", "change", "go_on", "answer", "later"}, None), "why": MAYBE_TEXT} | SAYS, None),
               "review": ({"head": TEXT, "points": [{"text": TEXT, "fixed": bool}]}, None), "returns": bool, "lacks": LACKS, "why": MAYBE_TEXT,
               "conversation": MAYBE_TEXT, "commit": MAYBE_TEXT, "version": MAYBE_TEXT, "explained": MAYBE_TEXT}],
    "failed": [{"issue": COUNT, "title": MAYBE_TEXT, "original": MAYBE_TEXT, "why": TEXT}],
    "queued": MAYBE_COUNT, "next": ({"issue": COUNT, "title": TEXT, "original": MAYBE_TEXT}, None),
    "last": ({"issue": COUNT, "title": TEXT, "original": MAYBE_TEXT, "at": TEXT}, None),
    "today": ([{"issue": COUNT, "title": TEXT, "original": MAYBE_TEXT, "at": TEXT}], None), "week": [MAYBE_COUNT],
    "spent": {"week": (float, None), "week_share": (float, None), "tasks": COUNT},
    "usual": {"minutes": USUAL, "week_share": USUAL},
    "github": {"at": MAYBE_TEXT, "failed": MAYBE_TEXT, "why": MAYBE_TEXT, "reading": bool}}
FIT = ({"share": float, "at": TEXT, "over": bool, "fits": ([COUNT], None), "tasks": COUNT, "resets": MAYBE_TEXT}, None)
ANSWER = {"stamp": TEXT, "error": MAYBE_TEXT, "projects": [LAND], "limit": {"five_hour": FIT, "seven_day": FIT},
          "usage": {"can": bool, "reading": bool, "failed": MAYBE_TEXT}}


def misfits(value, shape, where: str = "answer") -> list[str]:
    """Where `value` is not of the shape."""
    if isinstance(shape, tuple):
        tries = [misfits(value, one, where) for one in shape]
        return [] if [] in tries else max(tries, key=len)
    if isinstance(shape, dict):
        if not isinstance(value, dict) or value.keys() != shape.keys():
            return [f"{where}: other keys"]
        return [found for key in shape for found in misfits(value[key], shape[key], f"{where}.{key}")]
    if isinstance(shape, list):
        return [found for item in value for found in misfits(item, shape[0], where)] if isinstance(value, list) else [f"{where}: no list"]
    good = value in shape if isinstance(shape, set) else value is None if shape is None else (
        type(value) in ((int, float) if shape is float else (shape,)))
    return [] if good else [f"{where}: {value!r}"]


class WithoutDriver(Demo):
    def setUp(self):
        super().setUp()
        self.full = self.project.config
        self.project = Project({key: value for key, value in self.full.items() if key not in DRIVER})

    def test_project_without_driver_shows_github(self):
        self.github([(1, ["size:s"])], waiting=[{"issue": 8, "title": "Pick a color", "since": None, "body": "", "comment": None, "outsider": None}])
        board = self.project.board(opened=1)
        self.assertEqual((board["error"], board["lock"], board["running"], board["delivered"], board["last_run"]),
                         (None, "none", [], [], None))
        self.assertEqual([notice["title"] for notice in board["notices"]], ["This project has no driver here"])
        self.assertEqual([(item["issue"], item["kind"]) for item in board["needs"]], [(8, "label")])
        self.assertEqual([(item["issue"], item["why"]) for item in board["next"]], [(1, None)])

    def test_github_is_read_without_a_folder(self):
        with mock.patch("ant_farm.github.fetch", return_value={"names": {}}) as fetch, mock.patch.object(Project, "look_at_parts"):
            self.project._fetch()
        self.assertEqual((fetch.call_args.args, self.project.failed), ((self.project.config, set(), set(), set(), {}), None))

    def problem(self, **project) -> str | None:
        config = self.root / "demo.json"
        config.write_text(json.dumps({"projects": [project]}), encoding="utf-8")
        return window.Api(config)._problem

    def test_half_a_driver_in_the_config_is_an_error(self):
        self.assertIsNone(self.problem(**self.full))
        self.assertIsNone(self.problem(**self.project.config, about="Sells doors"))
        self.assertIn("a project has no stages, worktrees", self.problem(**self.project.config, records="logs"))
        self.assertIn("a project has no labels", self.problem(**{key: self.full[key] for key in self.full if key != "labels"}))

    def test_a_kind_of_work_nobody_can_draw_is_an_error(self):
        self.assertIsNone(self.problem(**self.full, works={"4": "carrier"}))
        self.assertIn("works has painter", self.problem(**self.full, works={"4": "carrier", "5": "painter"}))

    def test_there_is_nothing_to_replay(self):
        config = self.root / "demo.json"
        config.write_text(json.dumps({"projects": [self.project.config]}), encoding="utf-8")
        api = window.Api(config)
        self.assertEqual(api.replay_runs({}), [])
        with self.assertRaisesRegex(ValueError, "no driver"):
            api.replay_start({"issue": 1})


NOW = datetime(2030, 1, 8, 12).astimezone()
NOTHING = {"five_hour": None, "seven_day": None}
QUESTION = {"text": "Which color?", "options": [{"name": "Blue", "meaning": "As the house"}, {"name": "Red", "meaning": "It stands out"}],
            "recommended": "Blue", "why": "It is the one of the house"}
# What an old one, as `QUESTION`, does not say, and the page gets as not known.
SILENT = {"what": None, "changes": None, "otherwise": None, "seen": None, "pictures": [], "kind": None}
SHOWN = QUESTION | SILENT | {"lacks": ["text", "what", "changes", "otherwise", "why", "options", "seen"], "options": [option | {"picture": None} for option in QUESTION["options"]]}


class Land(Demo):
    def land(self, now: datetime = NOW, project: Project | None = None, **rates) -> dict:
        return land.land(project or self.project, 0, now, NOTHING | rates)

    def ledger(self, *lines: str) -> None:
        (self.records / "ledger.jsonl").write_text("\n".join(lines), encoding="utf-8")

    def delivery(self, issue: int, ended: datetime, **more) -> str:
        return ledger_line(issue, "08:00", 0, **{"started": (ended - timedelta(hours=1)).isoformat(), "ended": ended.isoformat()} | more)

    def test_driver_running(self):
        self.ledger(self.delivery(7, NOW - timedelta(days=30), result="stopped: a conflict", ai="Demo AI"))
        self.lock(os.getpid(), 7)
        (self.records / "runs/7").mkdir()
        (self.records / "runs/7/run.log").write_text(LOG, encoding="utf-8")
        self.project.config["works"] = {"4": "carrier"}
        at = datetime(2030, 1, 1, 10, 15, 30).astimezone()
        answer = self.land(at)
        self.assertEqual((answer["driver"], answer["problem"], answer["running"]), ("running", None, [
            {"issue": 7, "title": "Paint door 7", "original": None, "stage": {"number": 4, "name": "Author session"}, "work": "carrier", "ai": None,
             "effort": None, "choosing": False, "minutes": 15}]))  # the agent works, and what an earlier run had is not said of this one
        self.assertEqual(self.land(at + timedelta(seconds=20)), answer)  # the answer changes with the minute, not with the clock
        self.project.config["works"] = {"5": "gardener"}
        self.assertIsNone(self.land(at)["running"][0]["work"])
        (self.records / "runs/7/run.log").write_text(LOG + "10:12:01 model: demo-2\n10:12:01 effort: low\n", encoding="utf-8")
        self.assertEqual([self.land(at)["running"][0][key] for key in ("ai", "effort", "choosing")], ["demo-2", "low", False])

    def test_the_ai_is_being_chosen_until_the_run_names_it_whatever_the_ledger_says(self):
        self.lock(os.getpid(), 7)
        says = lambda: [self.land()["running"][0][key] for key in ("ai", "choosing")]
        self.assertEqual(says(), [None, True])  # no log yet
        (self.records / "runs/7").mkdir()
        (self.records / "runs/7/run.log").write_text("\n".join(LOG.split("\n")[:4]), encoding="utf-8")
        for ai in ("Demo AI", None):  # `ai` is optional there: a driver can name it only in the log
            self.ledger(self.delivery(6, NOW - timedelta(days=30), ai=ai))
            self.assertEqual(says(), [None, True])

    def test_a_task_shows_its_name_in_portuguese_wherever_it_is(self):
        self.ledger(self.delivery(1, NOW - timedelta(days=2)), self.delivery(2, NOW - timedelta(days=1)))
        self.save(5, stopped="the disk is full", stopped_machine=True)
        self.lock(os.getpid(), 7)
        body = "### Em português\n\nCor da porta\nVocê escolhe a cor.\n"
        self.github([(4, ["size:s"])], {5: ["size:s"], 7: []}, prs={105: {"state": "OPEN"}},
                    waiting=[{"issue": 8, "title": "Pick a color", "since": None, "body": body, "comment": None, "outsider": None}])
        said, asked = self.project.github | {"names": {1: None, 2: "Porta 2", 4: "Porta 4", 5: "Porta 5", 7: "Porta 7", 8: "Cor da porta"}}, []
        with mock.patch.object(board.github, "fetch", lambda *args: asked.append(args[-1]) or said), mock.patch.object(Project, "look_at_parts"):
            self.project._fetch()
            self.project._fetch()
        self.assertEqual(asked, [{101: 1, 102: 2, 105: 5}, {}])  # what was read once is not asked for again
        shows = lambda task: (task["issue"], task["title"], task["original"])
        found, answer = self.project.board(opened=7), self.land()
        self.assertEqual([shows(task) for task in found["delivered"]], [(2, "Porta 2", "Paint door 2"), (1, "Paint door 1", None)])
        self.assertEqual([(*shows(task), task["says"]) for task in found["needs"]], [(8, "Cor da porta", "Pick a color", "Você escolhe a cor.")])
        self.assertEqual([shows(task) for task in found["next"]], [(5, "Porta 5", "Paint door 5"), (4, "Porta 4", "Paint door 4")])
        for seven in (*found["running"], found["opened"], *answer["running"]):
            self.assertEqual(shows(seven), (7, "Porta 7", "Paint door 7"))
        for task, shown in ((found["last_run"], 2), (answer["last"], 2), (answer["next"], 5), (answer["failed"][0], 5)):
            self.assertEqual(shows(task), (shown, f"Porta {shown}", f"Paint door {shown}"))
        self.assertEqual(shows(answer["waits"][0]), (8, "Cor da porta", "Pick a color"))
        self.assertEqual(shows(self.project.titled({"issue": 2, "title": "Porta 2"})), (2, "Porta 2", None))  # the same words are not said twice
        for name, original, named in (("Cor da porta", "Pick a color", True), ("Pick a color", None, True), (None, None, False)):
            self.project.names[8] = name
            [waits] = self.land()["waits"]
            self.assertEqual((*shows(waits), waits["named"]), (8, name or "Pick a color", original, named))

    def test_the_names_of_many_deliveries_are_asked_for_a_few_at_a_time(self):
        self.ledger(*(self.delivery(issue, NOW) for issue in range(1, github.LIMIT + 6)))
        asked = []
        with mock.patch.object(board.github, "fetch", lambda *args: asked.append(args[-1]) or {"names": dict.fromkeys(args[-1].values())}), \
                mock.patch.object(Project, "look_at_parts"):
            for _ in range(3):
                self.project._fetch()
        self.assertEqual([sorted(found.values()) for found in asked], [list(range(6, github.LIMIT + 6)), [1, 2, 3, 4, 5], []])

    def test_driver_running_that_picks_an_issue_has_no_task_yet(self):
        self.lock(os.getpid(), 0)
        self.assertEqual((self.land()["driver"], self.land()["running"]), ("running", []))

    def test_driver_idle(self):
        self.ledger("")
        answer = self.land()
        self.assertEqual((answer["driver"], answer["problem"], answer["last"], answer["week"]), ("idle", None, None, [0] * 7))
        self.assertEqual(answer["spent"], {"week": 0, "week_share": None, "tasks": 0})

    def test_driver_dead(self):
        self.save(7)
        self.save(8, stopped="the disk is full", stopped_machine=True)
        self.lock(0, 7)
        with mock.patch("ant_farm.records.pid_alive", return_value=False):
            answer = self.land()
        self.assertEqual((answer["driver"], answer["running"]), ("dead", []))
        self.assertEqual({item["issue"]: item["why"] for item in answer["failed"]}, {7: "its process is gone", 8: "the disk is full"})

    def test_driver_unreadable(self):
        (self.records / "run.lock").write_text("{", encoding="utf-8")
        self.assertEqual((self.land()["driver"], self.land()["problem"]), ("unreadable", None))

    def several(self) -> tuple[str, list[int], str | None]:
        with mock.patch("ant_farm.records.pid_alive", lambda pid: pid == os.getpid()):
            answer = self.land()
        return answer["driver"], [run["issue"] for run in answer["running"]], answer["problem"]

    def test_every_run_is_shown_and_none_as_left_behind(self):
        self.save(7)
        self.save(9, stopped="the disk is full", stopped_machine=True)  # of before this run
        self.github(labels={7: ["size:s"], 9: ["size:s"]})
        self.lock(os.getpid(), 7)
        self.lock(os.getpid(), 9, "run-2.lock")
        self.assertEqual(self.several(), ("running", [7, 9], None))
        self.assertEqual((self.land()["failed"], self.land()["queued"]), ([], 0))
        (self.records / "run.lock").unlink()
        self.assertEqual(self.several(), ("running", [9], None))
        self.lock(os.getpid(), 0)
        self.assertEqual(self.several(), ("running", [9], None))  # the other is still picking

    def test_a_run_that_died_is_failed_for_its_own_task_only(self):
        for issue in (7, 8, 9):
            self.save(issue)
        self.lock(1, 7)
        self.lock(os.getpid(), 9, "run-2.lock")
        self.assertEqual(self.several(), ("running", [9], None))
        with mock.patch("ant_farm.records.pid_alive", lambda pid: pid == os.getpid()):
            self.assertEqual([(run["issue"], run["why"]) for run in self.land()["failed"]], [(7, "its process is gone")])
        self.lock(1, 5)  # it saved nothing: no task can tell it
        self.assertEqual(self.several(), ("running", [9], "A run ended without cleaning up. Process 1 of issue #5 is gone, and its lock is still there."))

    def test_a_lock_that_cannot_be_read_is_said_beside_the_run_that_can(self):
        self.lock(os.getpid(), 7)
        (self.records / "run-2.lock").write_text("{", encoding="utf-8")
        self.assertEqual(self.several(), ("running", [7], "A lock of the driver cannot be read. Whether one more task runs now is not known."))

    def test_driver_none(self):
        project = Project({key: value for key, value in self.project.config.items() if key not in DRIVER} | {"about": "Sells doors"})
        self.github([(1, ["size:s"])], waiting=[{"issue": 8, "title": "Pick a color", "since": None, "body": "", "comment": None, "outsider": None}])
        self.assertEqual((self.land(project=project)["week"], self.land(project=project)["today"], project.board()["delivered"]), ([None] * 7, None, None))  # GitHub was not read
        project.github = self.project.github | {"merged": [
            {"issue": pr, "title": f"Door {pr}", "pr": pr, "at": NOW - timedelta(days=days)} for pr, days in ((5, 9), (6, 1), (7, 1))]}
        answer = self.land(project=project)
        self.assertEqual([item["issue"] for item in project.board()["delivered"]], [6, 7, 5])
        self.assertEqual((answer["driver"], answer["problem"], answer["about"], answer["week"], answer["last"]),
                         ("none", None, "Sells doors", [0] * 5 + [2, 0], {"issue": 6, "title": "Door 6", "original": None, "at": NOW - timedelta(days=1)}))
        self.assertEqual(answer["spent"], {"week": None, "week_share": None, "tasks": 0})
        self.assertEqual((answer["queued"], answer["next"]), (1, {"issue": 1, "title": "Paint door 1", "original": None}))
        self.assertEqual([(item["issue"], item["kind"]) for item in answer["waits"]], [(8, "label")])

    def test_question_kind_wins_over_stopped(self):
        self.save(1, stopped="a decision is missing", question=QUESTION, pr=None)
        self.save(2, stopped="a decision is missing", question={"text": "Which"})
        self.save(3, stopped="look at the color", held=True)
        self.save(4, stopped="a decision is missing", question=[QUESTION])  # a run asks one, and never a list
        waits = {item["issue"]: item for item in self.land()["waits"]}
        self.assertEqual({issue: item["kind"] for issue, item in waits.items()}, {1: "question", 2: "stopped", 3: "green", 4: "stopped"})
        self.assertEqual((waits[1]["questions"], waits[1]["pr"], waits[2]["questions"], waits[3]["pr"]), ([SHOWN], None, [], 103))
        self.assertEqual({(item["request"], item["returns"], item["why"] is None) for item in waits.values()}, {(None, False, False)})

    def written(self, text: str, who: str = "OWNER") -> dict:
        """What waits, when this is the last comment of a task without a run."""
        node = {"createdAt": "2030-01-05T10:00:00Z", "lastEditedAt": None, "authorAssociation": who, "author": {"login": "ana"}, "body": text}
        self.github([], waiting=[{"issue": 8, "title": "Pick a color", "since": NOW, "body": ""} | github._comments({"comments": {"nodes": [node]}})])
        return self.land()["waits"][-1]  # after the saved runs, if there are any

    def test_a_question_written_in_a_comment_is_asked(self):
        for block in (json.dumps(QUESTION), json.dumps(QUESTION, indent=2).replace("\n", "\r\n")):
            found = self.written(f"Before.\r\n\r\n```question\r\n{block}\r\n```\r\nAfter.")
            self.assertEqual((found["kind"], found["questions"], found["conversation"], found["since"]), ("question", [SHOWN], None, NOW))

    def test_a_comment_asks_up_to_eight_questions_in_their_order(self):
        for count in (1, 2, 8):
            asked = [{"text": f"Which color for door {number}?"} for number in range(count)]
            found = self.written(f"```question\n{json.dumps([QUESTION | one for one in asked])}\n```")
            self.assertEqual((found["kind"], found["questions"]), ("question", [SHOWN | one for one in asked]), count)

    def test_questions_too_long_for_the_answer_to_quote_are_none(self):
        for last, kind in ((1_000, "question"), (1_001, "label")):
            asked = [QUESTION | {"text": "x" * size} for size in [1_000] * 7 + [last]]
            self.assertEqual(self.written(f"```question\n{json.dumps(asked)}\n```")["kind"], kind)

    def test_a_written_question_that_is_not_whole_or_not_of_the_project_is_none(self):
        whole = f"```question\n{json.dumps(QUESTION)}\n```"
        lost = {key: value for key, value in QUESTION.items() if key != "options"}
        cases = {"twice": f"{whole}\n\n{whole}", "no end": whole[:-3], "cut": f"```question\n{json.dumps(QUESTION)[:-9]}\n```", "lost": f"```question\n{json.dumps(lost)}\n```",
                 "none": "```question\n[]\n```", "nine": f"```question\n{json.dumps([QUESTION] * 9)}\n```", "one of three is lost": f"```question\n{json.dumps([QUESTION, lost, QUESTION])}\n```", "deep": f"```question\n{'[' * 60_000}\n```", "another block": whole.replace("question\n", "json\n", 1),
                 "quoted": "\n".join(f"> {line}" for line in whole.split("\n")), "indented": "\n".join(f"    {line}" for line in whole.split("\n")), "no block": "Which color?"}
        for name, text in cases.items():
            with self.subTest(name):
                found = self.written(text)
                self.assertEqual((found["kind"], found["questions"], found["conversation"]), ("label", [], None))
        for who, kind in (("NONE", "label"), ("CONTRIBUTOR", "label"), ("COLLABORATOR", "question")):
            self.assertEqual(self.written(whole, who)["kind"], kind, who)

    def test_the_parts_reach_the_page_with_what_each_one_lacks(self):
        whole = WHOLE | {"kind": "look", "seen": True, "pictures": [{"file": "door.png", "spot": [0, 0, 0.5, 1]}, {"file": "../door.png"}]}
        ready = {key: whole[key] for key in ("what", "changes", "otherwise", "why")} | {"recommended": "let_in", "seen": False}
        self.save(1, stopped="a decision is missing", question=whole)
        self.save(2, stopped="a decision is missing", question=QUESTION)
        self.save(3, stopped="it changes a screen", held=True, request=ready)
        self.save(4, stopped="a doubt", request={"what": " ", "recommended": "Blue"})
        self.save(5, stopped="a doubt")
        waits = lambda: {item["issue"]: item for item in self.land()["waits"]}
        asked, = waits()[1]["questions"]
        self.assertEqual({key: asked[key] for key in (*SILENT, "why")}, {key: whole[key] for key in (*SILENT, "why")} | {"pictures": [{"file": "door.png", "name": None, "spot": [0, 0, 0.5, 1]}]})
        self.assertEqual(waits()[3]["request"], SILENT | ready)
        self.assertEqual((waits()[4]["request"], waits()[5]["request"]), (SILENT | {"recommended": None, "why": None}, None))
        self.assertEqual({item["returns"] for item in waits().values()}, {False})  # its driver does not say that it writes them
        (self.records / "standard.json").write_text('{"version": 1, "requests": 1}', encoding="utf-8")
        self.assertEqual({item["returns"] for item in waits().values()}, {True})
        every = ["what", "changes", "otherwise", "why", "recommended", "seen"]
        self.assertEqual({issue: item["lacks"] for issue, item in waits().items()},
                         {1: ["pictures"], 2: ["text", "what", "changes", "otherwise", "why", "options", "seen"], 3: [], 4: every, 5: every})
        self.assertEqual(self.written("Which color?")["lacks"], every)
        block = lambda asked: self.written(f"```question\n{json.dumps(asked)}\n```")
        whole |= {"pictures": whole["pictures"][:1]}
        self.assertEqual((block(whole)["lacks"], block([whole, whole | {"why": None}, whole])["lacks"]), ([], ["why"]))
        self.assertEqual([one["lacks"] for one in block([whole, whole | {"why": None}])["questions"]], [[], ["why"]])

    def test_a_question_that_cannot_be_shown_is_never_taken_for_whole(self):
        nine = self.written(f"```question\n{json.dumps([WHOLE] * 9)}\n```")
        self.assertEqual((nine["questions"], nine["lacks"]), ([], ["text"]))
        self.save(1, stopped="a decision is missing", question=[WHOLE, WHOLE])
        self.assertEqual([(item["questions"], item["lacks"]) for item in self.land()["waits"]], [([], ["text"])] * 2)

    def test_a_held_run_is_judged_by_its_request_and_not_by_what_it_asked_before(self):
        ready = {key: WHOLE[key] for key in ("what", "changes", "otherwise", "why")} | {"recommended": "let_in", "seen": False}
        self.save(1, stopped="it changes a screen", held=True, request=ready, question=QUESTION)
        self.save(2, stopped="it changes a screen", held=True, question=WHOLE)
        self.assertEqual([item["lacks"][:1] for item in self.land()["waits"]], [[], ["what"]])

    def test_a_review_that_is_not_whole_is_not_known_and_never_one_that_passed(self):
        point, head = {"text": "The door is cut", "fixed": False}, "a1" * 20
        good = [{"head": head, "points": points} for points in ([], [point, point | {"fixed": True}])]
        bad = [None, "passed", {}, {"head": head}, {"points": []}, {"head": None, "points": []}, {"head": head, "points": {}}, {"head": head, "points": [point, "x"]},
               {"head": head, "points": [{"text": "The door is cut"}]}, {"head": head, "points": [point | {"text": " "}]}, {"head": head, "points": [point | {"fixed": 1}]}]
        for issue, said in enumerate((*good, *bad), 1):
            self.save(issue, stopped="it changes a screen", held=True, review=said)
        self.save(50, stopped="a doubt", review=good[0])  # it waits for no yes
        self.assertEqual({item["issue"]: item["review"] for item in self.land()["waits"] if item["review"]}, dict(enumerate(good, 1)))

    def test_the_driver_can_delete_a_picture_that_is_being_read(self):
        folder = self.records / "pictures/8"
        folder.mkdir(parents=True)
        (folder / "door.png").write_bytes(b"blue")
        plain, opened = os.fdopen, []
        with mock.patch.object(records.os, "fdopen", side_effect=lambda *more: opened.append((folder / "door.png").unlink()) or plain(*more)):
            self.assertEqual(records.picture(self.records, 8, "door.png"), "data:image/png;base64,Ymx1ZQ==")
        self.assertEqual(opened, [None])

    def test_a_picture_of_a_request_comes_whole_and_only_by_its_name(self):
        (self.records / "pictures/8").mkdir(parents=True)
        (self.records / "pictures/8/door.jpg").write_bytes(b"blue")
        self.assertEqual(records.picture(self.records, 8, "door.jpg"), "data:image/jpeg;base64,Ymx1ZQ==")
        self.assertIsNone(records.picture(self.records, 7, "door.jpg"))
        with mock.patch.object(records, "PICTURE_LIMIT", 3):
            self.assertIsNone(records.picture(self.records, 8, "door.jpg"))
        for name in ("../8/door.jpg", "C:/door.jpg", "door.txt", ""):
            with self.assertRaises(ValueError):
                records.picture(self.records, 8, name)

    def test_week_is_seven_local_days_with_today_last(self):
        def day(number: int, *clock: int) -> datetime:
            return datetime(2030, 1, number, *clock).astimezone()

        self.ledger(self.delivery(1, day(1, 23, 30)), self.delivery(2, day(2, 0, 30)), self.delivery(3, day(5, 23, 30)),
                    self.delivery(4, day(6, 0, 30)), self.delivery(5, day(6, 9)), self.delivery(6, day(6, 9), result="stopped: no"),
                    self.delivery(7, day(8, 0, 0)))
        answer = self.land()
        self.assertEqual(answer["week"], [1, 0, 0, 1, 2, 0, 1])
        self.assertEqual(answer["last"], {"issue": 7, "title": "Paint door 7", "original": None, "at": day(8, 0, 0)})
        self.assertEqual(answer["today"], [answer["last"]])
        self.assertEqual([self.land(day(9, 0, 0))[key] for key in ("week", "today")], [[0, 0, 1, 2, 0, 1, 0], []])

    def test_what_the_week_spent_is_unknown_when_no_run_says_it(self):
        def cost(value) -> dict:
            return {"usage": {"cost_usd": value}}

        self.ledger(self.delivery(1, NOW - timedelta(days=9), result="stopped: no", **cost(4)), self.delivery(1, NOW, **cost(6)),
                    self.delivery(2, NOW, **cost(3)), self.delivery(3, NOW - timedelta(days=9), **cost(50)))
        self.assertEqual(self.land()["spent"], {"week": 5, "week_share": None, "tasks": 2})
        self.assertEqual(self.land(seven_day=0.01)["spent"], {"week": 5, "week_share": 0.05, "tasks": 2})
        self.ledger(self.delivery(1, NOW))
        self.assertEqual(self.land(seven_day=0.01)["spent"], {"week": None, "week_share": None, "tasks": 0})

    def test_queue_is_unknown_before_github(self):
        self.save(1, stopped="the disk is full", stopped_machine=True)
        answer = self.land()
        self.assertEqual((answer["queued"], answer["next"], answer["github"]), (None, None, {"at": None, "failed": None, "why": None, "reading": False}))
        self.github([(2, ["size:s"]), (3, [])], labels={1: ["size:s"]}, prs={101: {"state": "OPEN"}})
        self.assertEqual((self.land()["queued"], self.land()["next"]), (2, {"issue": 1, "title": "Paint door 1", "original": None}))

    def test_machine_stop_is_failed_and_not_waits(self):
        self.save(1, stopped="the disk is full", stopped_machine=True)
        answer = self.land()
        self.assertEqual((answer["waits"], answer["failed"]), ([], [{"issue": 1, "title": "Paint door 1", "original": None, "why": "the disk is full"}]))

    def test_a_run_whose_task_is_closed_did_not_fail(self):
        for issue in (1, 2):
            self.save(issue, stopped="the disk is full", stopped_machine=True)
        self.save(3)
        self.lock(0, 3)
        failed = lambda: sorted(item["issue"] for item in self.land()["failed"])  # noqa: E731
        with mock.patch("ant_farm.records.pid_alive", return_value=False):
            self.assertEqual(failed(), [1, 2, 3])  # GitHub was not read: nothing is left out
            self.github(labels={2: ["size:s"]})
            self.assertEqual(failed(), [1, 2, 3])  # nor what it did not tell of
            self.github(labels={issue: ["size:s"] for issue in (1, 2, 3)})
            for issue in (1, 3):
                self.project.github["issues"][issue]["open"] = False
            self.assertEqual(failed(), [2])

    def test_the_dead_lock_of_a_closed_task_is_said_beside_a_run_that_is_alive(self):
        self.save(7)
        self.lock(1, 7)
        self.lock(os.getpid(), 9, "run-2.lock")
        self.github(labels={7: ["size:s"]})
        self.assertEqual(self.several(), ("running", [9], None))  # its saved run tells it
        self.project.github["issues"][7]["open"] = False
        self.assertEqual(self.several(), ("running", [9], "A run ended without cleaning up. Process 1 of issue #7 is gone, and its lock is still there."))

    def test_what_cannot_be_read_is_said(self):
        self.ledger(self.delivery(1, NOW), "{broken")
        (self.records / "runs/9").mkdir()
        (self.records / "runs/9/state.json").write_text("{", encoding="utf-8")
        answer = self.land()
        self.assertIn("line 2", answer["problem"])
        self.assertIn("#9", answer["problem"])
        self.assertEqual(answer["week"][-1], 1)

    def test_no_ledger_before_the_first_run_ends_is_not_a_failure(self):
        self.lock(os.getpid(), 7)
        answer, shown = self.land(seven_day=0.01), self.project.board()
        self.assertEqual((answer["driver"], answer["problem"], answer["last"], answer["week"]), ("running", None, None, [0] * 7))
        self.assertEqual(answer["spent"], {"week": 0, "week_share": None, "tasks": 0})
        self.assertEqual((shown["notices"], shown["delivered"], shown["last_run"]), ([], [], None))

    def test_no_records_folder_is_said_without_its_path(self):
        self.project.folder = self.root / "gone"
        answer = self.land()
        self.assertEqual((answer["problem"], self.project.board()["error"]), ("The records folder does not exist",) * 2)
        self.assertEqual((answer["driver"], answer["week"]), ("unreadable", [None] * 7))

    def test_a_ledger_that_cannot_be_read_is_said_without_its_path(self):
        locked = PermissionError(13, "Access is denied", str(self.records / "ledger.jsonl"))
        with mock.patch.object(self.project.files, "get", side_effect=locked):
            answer, shown = self.land(), self.project.board()
        self.assertEqual((answer["problem"], answer["week"], answer["last"], answer["spent"]["week"]),
                         ("The ledger could not be read: Access is denied", [None] * 7, None, None))
        self.assertEqual([(notice["title"], notice["details"]) for notice in shown["notices"]], [("The ledger could not be read", "Access is denied")])
        self.assertIsNone(shown["delivered"])

    def test_a_list_that_was_cut_is_said(self):
        self.ledger("")
        self.github([(1, ["size:s"])], cut=["ready"])
        answer = self.land()
        self.assertEqual((answer["cut"], answer["problem"]), (["ready"], None))
        self.project.folder = self.root / "gone"
        answer = self.land()
        self.assertEqual(answer["cut"], ["ready"])
        self.assertIn("does not exist", answer["problem"])

    def test_runs_that_cannot_be_listed_are_said(self):
        self.ledger(self.delivery(1, NOW))
        self.github([(2, ["size:s"])])
        with mock.patch("os.scandir", side_effect=PermissionError("the door is locked")):
            answer = self.land()
        self.assertIn("The saved runs cannot be listed: the door is locked", answer["problem"])
        self.assertEqual((answer["driver"], answer["week"][-1], answer["queued"], answer["next"]), ("idle", 1, None, None))

    def test_a_first_run_has_a_reading_of_the_limit_before_it_has_a_ledger(self):
        (self.records / "runs/1").mkdir()
        (self.records / "runs/1/run.log").write_text(
            "10:00:00 --- 2030-01-08, issue #1\n11:55:00 refused: 95% of the 5-hour Claude quota is used\n", encoding="utf-8")
        self.assertEqual(land.every([self.project], NOW)["limit"]["five_hour"]["share"], 0.95)

    def test_a_running_task_costs_no_estimate(self):
        self.ledger(self.delivery(1, NOW))
        self.lock(os.getpid(), 7)
        (self.records / "runs/7").mkdir()
        (self.records / "runs/7/run.log").write_text(LOG, encoding="utf-8")
        with mock.patch.object(Project, "_took", side_effect=AssertionError("nobody asked")):
            self.assertEqual([item["issue"] for item in self.land()["running"]], [7])

    def test_one_broken_project_does_not_take_the_others(self):
        config = self.project.config
        away, broken = Project(config | {"name": "Away", "records": "gone"}), Project(config | {"name": "Broken"})
        self.ledger(*(self.delivery(n, NOW, usage={"cost_usd": 10}, quota_before={"five_hour": 0}, quota_after={"five_hour": 0.1})
                      for n in range(5)))
        self.github([(1, ["size:s"])], waiting=[{"issue": 8, "title": "Pick a color", "since": None, "body": "", "comment": None, "outsider": None}])
        away.github = self.project.github
        broken.folder = self.root / "logs" / "other"
        broken.folder.mkdir()
        broken._saved_runs = mock.Mock(side_effect=PermissionError("the door is locked"))
        (away.folder / "runs/1").mkdir(parents=True)
        (away.folder / "runs/1/run.log").write_text("99:00:00 --- 2030-01-08, issue #1\n", encoding="utf-8")
        self.assertEqual(land.every([away, self.project], NOW)["limit"]["five_hour"]["tasks"], 5)  # a log that is no log
        shutil.rmtree(away.folder)
        first, second, third = land.every([away, broken, self.project], NOW)["projects"]
        self.assertEqual([first["index"], second["index"], third["index"]], [0, 1, 2])
        self.assertIn("does not exist", first["problem"])
        self.assertEqual((first["driver"], first["week"], first["queued"]), ("unreadable", [None] * 7, None))
        self.assertEqual([item["issue"] for item in first["waits"]], [8])  # GitHub still says it
        self.assertEqual((second["driver"], second["problem"], second["queued"]), ("unreadable", "the door is locked", None))
        self.assertEqual((third["problem"], third["week"][-1], third["queued"]), (None, 5, 1))

    def test_the_limit_is_of_all_the_projects_together(self):
        def folder(name: str, *issues: int) -> Project:
            (self.root / name / "runs/1").mkdir(parents=True)
            (self.root / name / "ledger.jsonl").write_text("\n".join(
                self.delivery(issue, NOW, usage={"cost_usd": 10}, quota_before={"five_hour": 0.4}, quota_after={"five_hour": 0.5})
                for issue in issues), encoding="utf-8")
            return Project(self.project.config | {"name": name, "records": name})

        ação, blog = folder("Ação", 1, 2, 3), folder("Blog", 1, 2)  # the same repo, and issue 1 in both
        self.assertEqual(land.every([ação, ação], NOW)["limit"]["five_hour"]["tasks"], 3)  # one folder is counted once
        found = land.every([ação, blog], NOW)["limit"]
        self.assertIsNone(found["seven_day"])
        self.assertEqual(found["five_hour"], {"share": 0.4, "at": NOW - timedelta(hours=1), "over": False, "resets": None, "fits": (6, 6), "tasks": 5})
        (self.root / "Blog/runs/1/run.log").write_text(
            "10:00:00 --- 2030-01-08, issue #1\n11:30:00 refused: 90% of the 5-hour Claude quota is used\n", encoding="utf-8")
        self.assertEqual(land.every([ação, blog], NOW)["limit"]["five_hour"]["fits"], (6, 6))  # looked at a moment ago
        with mock.patch.object(land, "LOGS_EVERY_S", 0):
            self.assertEqual(land.every([ação, blog], NOW)["limit"]["five_hour"]["fits"], (1, 1))
        after = land.every([ação, blog], NOW + timedelta(hours=6))["limit"]["five_hour"]
        self.assertEqual((after["over"], after["fits"]), (True, None))  # that window ended: what is left now is not known

    def test_what_the_ai_itself_said_counts_as_a_reading_and_says_when_it_renews(self):
        self.ledger(self.delivery(1, NOW, usage={"cost_usd": 10}, quota_before={"five_hour": 0.4, "seven_day": 0.4}))
        said = {"at": NOW - timedelta(minutes=5), "windows": {
            "five_hour": {"share": 0.5, "resets": NOW + timedelta(hours=1)}, "seven_day": {"share": 0.6, "resets": None}}}
        found = land.every([self.project], NOW, said)["limit"]
        self.assertEqual([(one["share"], one["resets"], one["over"]) for one in found.values()], [(0.5, NOW + timedelta(hours=1), False), (0.6, None, False)])
        after = land.every([self.project], NOW + timedelta(hours=1), said)["limit"]["five_hour"]
        self.assertTrue(after["over"])  # it renewed before the reading was 5 hours old
        said["windows"]["five_hour"]["resets"] = NOW - timedelta(hours=2)
        said["at"] = NOW - timedelta(hours=3)  # the run of an hour ago is of the next window, and nobody knows when that one ends
        found = land.every([self.project], NOW, said)["limit"]["five_hour"]
        self.assertEqual((found["share"], found["resets"], found["over"]), (0.4, None, False))

    def told(self, said: float, read: float | None, began: float = 60, renews: float | None = 60) -> tuple[bool, float | None]:
        """Whether the window asks the AI, and the share of the 5 hours it shows. All in minutes: the AI said 10% `said` ago, and that the 5
        hours renew in `renews`, or not when; a run that began `began` ago read 50%, `read` ago."""
        now = datetime.now().astimezone().replace(microsecond=0)
        ago = lambda minutes: now - timedelta(minutes=minutes)  # noqa: E731
        (self.records / "runs/1").mkdir(exist_ok=True)
        (self.records / "runs/1/run.log").write_text(f"{ago(began):%H:%M:%S} --- {ago(began):%Y-%m-%d}, issue #1\n" + ("" if read is None else
            f"{ago(read):%H:%M:%S} author session 1 (first): quota used {{'five_hour': 0.5, 'seven_day': 0.5}}\n"), encoding="utf-8")
        one = usage.Usage()
        one.last = {"at": ago(said), "windows": {"five_hour": {"share": 0.1, "resets": None if renews is None else ago(-renews)}, "seven_day": {"share": 0.1, "resets": ago(-3000)}}}
        with mock.patch.object(land, "LOGS_EVERY_S", 0), mock.patch.object(one, "ask") as ask:
            limit = land.every([self.project], now, one.last)["limit"]
            one.look(limit)
        shown = limit["five_hour"]
        self.assertEqual(shown["at"], ago(read if shown["share"] == 0.5 else said))  # each with its own hour
        return ask.called, None if shown["over"] else shown["share"]

    def test_the_window_asks_the_ai_only_when_no_driver_just_said_it(self):
        self.assertEqual(self.told(said=30, read=2), (False, 0.5))  # the driver is newer
        self.assertEqual(self.told(said=30, read=11), (True, 0.5))  # newer than the AI, but too old for an answer
        self.assertEqual(self.told(said=1, read=2), (True, 0.1))  # the driver is older: `_turn` says whether it is time
        self.assertEqual(self.told(said=30, read=None), (True, 0.1))  # no driver

    def test_a_run_that_began_before_a_renewal_says_nothing_after_it(self):
        self.assertEqual(self.told(said=30, read=2, began=20, renews=-10), (True, None))  # it renewed 10 minutes ago
        self.assertEqual(self.told(said=30, read=2, began=9, renews=-10), (False, 0.5))
        self.assertEqual(self.told(said=5, read=2, began=20, renews=290), (True, 0.1))  # the AI answered since that renewal
        self.assertEqual(self.told(said=700, read=2, began=20, renews=-300), (True, 0.5))  # it can have renewed again, and nobody said when
        self.assertEqual(self.told(said=290, read=2, began=20, renews=None), (False, 0.5))  # the AI gave no renewal: counted from its answer
        self.assertEqual(self.told(said=310, read=2, began=20, renews=None), (True, 0.5))

    def test_a_reading_of_one_window_alone_is_no_answer_nor_is_any_before_the_first_of_the_ai(self):
        now = datetime.now().astimezone()
        read, last = {"at": now, "over": False}, {"at": now - timedelta(minutes=30), "windows": {}}
        for said, week, asks in ((last, read, False), (last, None, True), (None, read, True)):
            one = usage.Usage()
            one.last = said
            with mock.patch.object(one, "ask") as ask:
                one.look({"five_hour": read, "seven_day": week})
            self.assertEqual(ask.called, asks)

    def test_a_start_would_wait_when_the_last_reading_is_above_what_the_driver_said_it_accepts(self):
        def limited(share: float, resets: datetime | None = NOW + timedelta(hours=1), now: datetime = NOW) -> dict | None:
            return land.every([self.project], now, {"at": NOW, "windows": {"five_hour": {"share": share, "resets": resets}}})["projects"][0]["limited"]

        self.assertIsNone(limited(0.99))  # it never said what it accepts
        (self.records / "runs/1").mkdir()
        (self.records / "runs/1/run.log").write_text(
            "10:00:00 --- 2030-01-08, issue #1\n10:01:00 refused: 84% of the 5-hour Claude quota is used (cap 80%)\n"
            "10:02:00 Bash echo refused: 84% of the 5-hour Claude quota is used (cap 10%)\n", encoding="utf-8")
        with mock.patch.object(land, "LOGS_EVERY_S", 0):
            self.assertEqual([limited(0.81), limited(0.81, None), limited(0.5), limited(0.81, now=NOW + timedelta(hours=1))],
                             [{"until": NOW + timedelta(hours=1)}, {"until": None}, None, None])

    def test_a_project_never_used_more_than_all(self) -> None:
        for share, all_used, says in ((0.6, 0.05, None), (0.21, 0.2, 0.2), (0.1, 0.2, 0.1), (None, 0.2, None)):
            self.assertEqual(land._within(share, {"share": all_used}), says)
        self.assertIsNone(land._within(0.1, None))

    def test_no_share_of_a_week_that_turned_after_the_reading(self):
        self.ledger(self.delivery(1, NOW, usage={"cost_usd": 10}, quota_before={"seven_day": 0.4}, quota_after={"seven_day": 0.5}))
        share = lambda now: land.every([self.project], now)["projects"][0]["spent"]["week_share"]  # noqa: E731
        self.assertAlmostEqual(share(NOW), 0.1)
        with mock.patch.dict(records.WINDOWS, {"seven_day": timedelta(hours=1)}):
            self.assertIsNone(share(NOW + timedelta(hours=2)))

    def measured(self, *minutes: float, repo: str = "demo/demo") -> str:
        return "".join(json.dumps({"project": repo, "number": number, "ended": NOW.isoformat(), "missing": [], "overlapped": False, "minutes": value}) + "\n"
                       for number, value in enumerate(minutes))

    def costing(self, *costs: float | None, rise: float = 0.03) -> None:
        self.ledger(*(self.delivery(issue, NOW, usage={"cost_usd": cost}, quota_before={"seven_day": 0}, quota_after={"seven_day": rise})
                      for issue, cost in enumerate(costs)))

    def usual(self, now: datetime = NOW) -> dict:
        found = land.every([self.project], now)["projects"][0]["usual"]
        self.assertEqual(misfits(found, LAND["usual"]), [])
        return {name: one and (round(one["low"], 6), round(one["high"], 6), one["tasks"]) for name, one in found.items()}

    def test_what_a_task_usually_takes_is_two_ranges_and_never_a_zero(self):
        table = self.root / "shared/measures.jsonl"
        table.parent.mkdir()
        self.assertEqual(self.usual(), {"minutes": None, "week_share": None})  # no kept rows, and no ledger
        self.costing(50, 10, 40, 20, 30)
        self.assertEqual(self.usual(), {"minutes": None, "week_share": (0.02, 0.04, 5)})
        table.write_text(self.measured(60, 10, 50, 20, 40, 30) + self.measured(900, 900, 900, 900, 900, repo="demo/other"), encoding="utf-8")
        self.assertEqual(self.usual(), {"minutes": (22.5, 47.5, 6), "week_share": (0.02, 0.04, 5)})
        with mock.patch.dict(records.WINDOWS, {"seven_day": timedelta(hours=1)}):
            self.assertEqual(self.usual(NOW + timedelta(hours=2))["week_share"], None)  # the week turned after the reading
        self.costing(50, 10, 40, 20, 30, rise=0)
        self.assertIsNone(self.usual()["week_share"])  # no rate
        self.costing(*[None] * 5)
        self.assertIsNone(self.usual()["week_share"])
        self.costing(10, 20, 30, 40)
        table.write_text(self.measured(10, 20, 30, 40), encoding="utf-8")
        self.assertEqual(self.usual(), {"minutes": None, "week_share": None})  # too few

    def test_the_kept_rows_are_read_again_only_when_their_file_changed(self):
        table = self.root / "shared/measures.jsonl"
        table.parent.mkdir()
        with mock.patch.object(measures, "usual_minutes", wraps=measures.usual_minutes) as read:
            for text, says in ((self.measured(*[10] * 5), (10, 10, 5)), (self.measured(*[20] * 6), (20, 20, 6)), ("{broken", None)):
                read.reset_mock()
                table.write_text(text, encoding="utf-8")
                self.assertEqual([self.usual()["minutes"], self.usual()["minutes"], read.call_count], [says, says, 1])

    def test_land_same_stamp_is_short(self):
        self.save(1, stopped="a decision is missing", question=QUESTION)
        self.save(2, stopped="the disk is full", stopped_machine=True)
        self.ledger(ledger_line(3, "08:00", 10, usage={"cost_usd": 3}, quota_before={"five_hour": 0.4}))
        self.lock(os.getpid(), 7)
        (self.records / "runs/7").mkdir()
        (self.records / "runs/7/run.log").write_text(LOG, encoding="utf-8")
        config = self.root / "demo.json"
        config.write_text(json.dumps({"projects": [self.project.config, self.project.config | {"records": "gone"}]}), encoding="utf-8")
        api = window.Api(config)
        with mock.patch.object(Project, "look_at_github") as look:
            answer = api.land({"stamp": None})
            self.assertEqual(misfits(answer, ANSWER), [])
            self.assertEqual((answer["error"], len(answer["projects"]), look.call_count), (None, 2, 2))
            self.assertEqual(api.land({"stamp": answer["stamp"]}), {"stamp": answer["stamp"]})
            api._replay, api._replayed = mock.Mock(folder=self.root, issue=9), 0  # a replay is not of the land
            self.assertEqual(api.land({"stamp": answer["stamp"]}), {"stamp": answer["stamp"]})
            self.save(4, stopped="the disk is full", stopped_machine=True)
            self.assertNotEqual(api.land({"stamp": answer["stamp"]})["stamp"], answer["stamp"])

    def test_a_config_that_cannot_be_read_is_said(self):
        answer = window.Api(self.root / "none.json").land({})
        self.assertEqual(misfits(answer, ANSWER), [])
        self.assertIn("There is no none.json", answer["error"])

    def test_github_is_asked_for_one_project_at_a_time(self):
        at_once, most, lock = [], [], threading.Lock()

        def fetch(*_):
            with lock:
                at_once.append(1)
                most.append(len(at_once))
            time.sleep(0.02)
            at_once.pop()
            return {"names": {}}

        projects = [Project(self.project.config) for _ in range(4)]
        with mock.patch.object(board.github, "fetch", fetch), mock.patch.object(Project, "look_at_parts"):
            for project in projects * 2:  # asked again while it waits for its turn: once is enough
                project.look_at_github()
            until = time.monotonic() + 10
            while any(project.reading for project in projects) and time.monotonic() < until:
                time.sleep(0.01)
        self.assertEqual((most, [project.failed for project in projects]), ([1] * 4, [None] * 4))

    def test_a_refresh_of_the_person_goes_to_the_front(self):
        go, order = threading.Event(), []

        def fetch(config, *_):
            order.append(config["name"])
            go.wait(10)
            return {"names": {}}

        first, second, third, last = (Project(self.project.config | {"name": name}) for name in ("first", "second", "third", "last"))
        with mock.patch.object(board.github, "fetch", fetch), mock.patch.object(Project, "look_at_parts"):
            first.look_at_github()
            until = time.monotonic() + 10
            while not order and time.monotonic() < until:
                time.sleep(0.01)
            second.look_at_github()
            third.look_at_github()
            third.look_at_github(now=True)  # it waited for its turn already
            last.look_at_github(now=True)
            first.look_at_github(now=True)  # it is being read: once is enough
            go.set()
            while any(project.reading for project in (first, second, third, last)) and time.monotonic() < until:
                time.sleep(0.01)
        self.assertEqual(order, ["first", "last", "third", "second"])


class Example(unittest.TestCase):
    def test_example_has_the_shape(self):
        example = json.loads(EXAMPLE.read_text(encoding="utf-8"))
        self.assertEqual(misfits(example, ANSWER), [])
        projects = example["projects"]
        self.assertEqual([project["index"] for project in projects], list(range(12)))
        self.assertEqual({len(project["week"]) for project in projects}, {7})
        for project in projects:  # both are of today
            self.assertEqual(project["week"][-1], None if project["today"] is None else len(project["today"]), project["name"])
        self.assertEqual({project["driver"] for project in projects}, LAND["driver"])
        running, waits = ([item for project in projects for item in project[key]] for key in ("running", "waits"))
        self.assertEqual({item["work"] for item in running}, {"carrier", "gardener", "soldier", "scout", None})
        self.assertEqual({item["kind"] for item in waits}, {"question", "green", "stopped", "label"})
        self.assertTrue(all((item["kind"] == "question") == bool(item["questions"]) for item in waits))
        self.assertEqual({(len(item["questions"]) > 1, item["conversation"] is None) for item in waits if item["questions"]}, {(True, True), (False, False)})
        for key in ("limited", "problem", "cut", "failed", "about", "queued", "next", "last"):
            self.assertEqual({bool(project[key]) for project in projects}, {True, False}, key)
        self.assertTrue({None, 0} <= {project["queued"] for project in projects})
        self.assertTrue(any(None in project["week"] for project in projects) and any(project["github"]["failed"] for project in projects))
        self.assertEqual({limit["over"] for limit in example["limit"].values()}, {True, False})


if __name__ == "__main__":
    unittest.main()
