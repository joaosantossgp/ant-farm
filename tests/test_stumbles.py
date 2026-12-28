"""Where the agents lose time, from kept rows. Every name, number and time here is invented."""
import contextlib
import io
import json
import os
import sys
import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from unittest import mock

from ant_farm import stumbles
from ant_farm.board import Project

NOW = datetime(2030, 1, 31, 12).astimezone()
LABELS = {"waits": "mine", "ready": "ready", "goal": "epic", "exactly_one": "size:", "priority": "p"}


def row(number: int, **more) -> dict:
    """A task with nothing that stands out: no stage has half of the time, and nothing was done again."""
    merged = (NOW - timedelta(days=number)).isoformat()
    return {"project": "demo/one", "number": number, "how": "merged", "merged": merged, "ended": merged, "minutes": 100, "green_minutes": None,
            "starts": 1, "stages": {"4": 40, "6": 30, "7": 30}, "ai_minutes": 40, "sessions": 1, "corrections": 0, "refused": 0, "turns": 20,
            "overlapped": False, "missing": ["green_minutes"]} | more


def rows(*changed: dict, of: int = 10) -> list[dict]:
    """`of` tasks, the first ones with what `changed` says."""
    return [row(number + 1, **(changed[number] if number < len(changed) else {})) for number in range(of)]


class Stumbles(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        patch = mock.patch.dict(os.environ, {"ANT_FARM_SHARED": str(self.root)})
        patch.start()
        self.addCleanup(patch.stop)

    def config(self, name: str) -> dict:
        return {"name": name, "repo": f"demo/{name}", "root": str(self.root / name), "labels": LABELS}

    def keep(self, kept: list[dict]) -> None:
        (self.root / "measures.jsonl").write_text("".join(f"{json.dumps(one)}\n" for one in kept), encoding="utf-8")

    def look(self, kept: list[dict]) -> dict:
        self.keep(kept)
        found = stumbles.stumbles([Project(self.config("one"))], NOW)
        self.assertIsNone(found["error"])
        return found["projects"][0]

    def only(self, *changed: dict, of: int = 10) -> dict:
        """The one finding, without the sentence on what its figure is."""
        (finding,) = self.look(rows(*changed, of=of))["findings"]
        self.assertTrue(finding.pop("means"))
        return finding

    def none(self, *changed: dict, of: int = 10) -> None:
        self.assertEqual(self.look(rows(*changed, of=of))["findings"], [])

    def test_a_stage_with_half_of_the_time(self):
        slow = {"stages": {"4": 50, "6": 25, "7": 25}}
        self.assertEqual(self.only(*[slow] * 9, {"stages": {"4": 60, "7": 40}}),
                         {"kind": "slow_stage", "figure": 0.51, "tasks": 10, "of": 10, "minutes": 510, "minutes_from": 10, "where": [10, 1, 2], "stage": "4"})
        self.none(*[slow] * 9, {"stages": {"4": 40, "7": 60}})

    def test_a_third_of_the_tasks_corrected(self):
        fixed = {"corrections": 1, "sessions": 2}
        self.assertEqual(self.only({"corrections": 3, "sessions": 4}, fixed, of=6),
                         {"kind": "corrected", "figure": 0.33, "tasks": 2, "of": 6, "minutes": 50, "minutes_from": 2, "where": [1, 2]})
        self.none(fixed, fixed, of=7)

    def test_a_fifth_of_the_tasks_started_again(self):
        self.assertEqual(self.only({"starts": 2}, {"starts": 4}),
                         {"kind": "started_again", "figure": 0.2, "tasks": 2, "of": 10, "minutes": 125, "minutes_from": 2, "where": [2, 1]})
        self.none({"starts": 2})

    def test_the_start_after_the_yes_of_the_person_is_no_stumble(self):
        held = {"starts": 2, "green_minutes": 5, "missing": []}
        self.none(*[held] * 10)
        self.assertEqual(self.only(*[held | {"starts": 3}] * 2, *[held] * 8)["tasks"], 2)
        found = self.look(rows(*[{"starts": 2, "missing": ["log", "green_minutes"]}] * 4))  # nobody knows whether it was held
        self.assertEqual((found["findings"], found["looked"]["started_again"]), ([], {"tasks": 6, "missing": 4, "enough": True}))

    def test_three_starts_without_a_whole_log_are_one_too_many(self):
        for gone in ("log", "part of the log"):
            found = self.only(*[{"starts": 3, "missing": [gone, "green_minutes"]}] * 2)  # only one can be the merge after the yes
            self.assertEqual((found["kind"], found["tasks"], found["of"], found["minutes"]), ("started_again", 2, 10, 67))
        outside = {"starts": 3, "missing": ["log", "green_minutes"], "how": "merged by somebody else"}  # none of them merged it
        self.assertEqual(self.only(outside, outside)["minutes"], 133)

    def test_three_refused_tools_a_task(self):
        found = self.only({"refused": 20}, {"refused": 10, "turns": None})
        self.assertIn("not known", found.pop("tool"))
        self.assertEqual(found, {"kind": "refused", "figure": 3, "tasks": 2, "of": 10, "minutes": 40, "minutes_from": 1, "where": [1, 2],
                                 "tool_calls": None, "tool_from": 0})
        self.none({"refused": 29})
        self.assertIsNone(self.only({"refused": 30, "turns": None})["minutes"])
        self.assertEqual(self.only({"refused": 30})["minutes"], 40)  # in 20 turns: never more than all the time of the AI

    def test_the_tool_that_is_refused_most_is_named(self):
        found = self.only({"refused": 12, "refused_by_tool": {"Bash": 5, "Read": 7}}, {"refused": 8, "refused_by_tool": {"Bash": 8}}, {"refused": 10})
        self.assertEqual((found["tool"], found["tool_calls"], found["tool_from"], found["tasks"]), ("Bash", 13, 2, 3))

    def test_an_hour_between_green_and_merged(self):
        self.assertEqual(self.only({"green_minutes": 500, "missing": []}, {"green_minutes": 100, "missing": []}),
                         {"kind": "waited", "figure": 60, "tasks": 2, "of": 10, "minutes": 600, "minutes_from": 2, "where": [1, 2]})
        self.none({"green_minutes": 599, "missing": []})

    def test_a_merge_by_somebody_else_has_no_wait_that_is_known(self):
        found = self.look(rows(*[{"how": "merged by somebody else", "green_minutes": 9000, "missing": []}] * 3, {"missing": ["log", "green_minutes"]}))
        self.assertEqual((found["findings"], found["looked"]["waited"]), ([], {"tasks": 6, "missing": 4, "enough": True}))

    def test_slow_tasks_of_twice_the_usual(self):
        self.assertEqual(self.only(*[{"minutes": 200}] * 3, {"minutes": 260}),
                         {"kind": "slow_tasks", "figure": 2, "tasks": 4, "of": 10, "minutes": 460, "minutes_from": 4, "where": [4, 1, 2]})
        self.none(*[{"minutes": 199}] * 4)

    def test_the_five_that_cost_the_most_come_first(self):
        bad = {"stages": {"4": 90, "7": 10}, "corrections": 1, "sessions": 2, "starts": 3, "refused": 4, "green_minutes": 700, "missing": []}
        answer = self.look(rows(*[bad] * 6, *[bad | {"minutes": 900}] * 4))
        found = answer["findings"]
        self.assertEqual(answer["left_out"], ["refused"])
        self.assertEqual([one["kind"] for one in found], ["waited", "slow_tasks", "started_again", "slow_stage", "corrected"])
        self.assertEqual([one["minutes"] for one in found], sorted((one["minutes"] for one in found), reverse=True))
        self.assertTrue(all(len(one["where"]) == 3 for one in found))

    def test_a_part_that_is_missing_is_left_out_and_counted(self):
        gone = {"stages": None, "corrections": None, "sessions": None, "refused": None, "ai_minutes": None, "turns": None, "missing": ["log"]}
        found = self.look(rows(*[gone] * 6, *[{"corrections": 1, "sessions": 2}] * 4))
        self.assertEqual(found["findings"], [])  # 4 of 4 were corrected, and 4 tasks are too few to say it
        for kind in ("slow_stage", "corrected", "refused"):
            self.assertEqual(found["looked"][kind], {"tasks": 4, "missing": 6, "enough": False})
        self.assertEqual(found["looked"]["slow_tasks"], {"tasks": 10, "missing": 0, "enough": True})

    def test_too_few_tasks_in_the_last_30_days_is_said(self):
        old = (NOW - timedelta(days=31)).isoformat()
        found = self.look(rows(*[{"merged": old}] * 6))
        self.assertEqual((found["tasks"], found["findings"], found["looked"]), (4, None, None))
        self.assertIn("too little to tell: 4 ", found["note"])
        self.assertIsNone(self.look(rows(*[{"merged": old}] * 5))["note"])

    def test_no_rows_and_rows_that_cannot_be_read_are_not_nothing_found(self):
        project = Project(self.config("one"))
        (found,) = stumbles.stumbles([project], NOW)["projects"]
        self.assertEqual((found["tasks"], found["findings"]), (0, None))
        self.assertIn("no finished task of it is measured yet", found["note"])
        (self.root / "measures.jsonl").write_text("{broken", encoding="utf-8")
        found = stumbles.stumbles([project], NOW)
        self.assertIn("cannot be read", found["error"])
        self.assertNotIn(self.root.name, json.dumps(found))
        with mock.patch.object(Path, "read_text", side_effect=OSError(5, "The disk is gone")):
            self.assertIn("The disk is gone", stumbles.stumbles([project], NOW)["error"])

    def test_a_row_of_another_shape_leaves_the_other_projects(self):
        self.keep([*rows({"minutes": "many"}), *(one | {"project": "demo/two"} for one in rows())])
        one, two = stumbles.stumbles([Project(self.config("one")), Project(self.config("two"))], NOW)["projects"]
        self.assertEqual((one["note"], one["findings"]), ("its rows cannot be read", None))
        self.assertEqual((two["note"], two["findings"]), (None, []))

    def test_the_command_prints_json(self):
        config = self.root / "demo.local.json"
        config.write_text(json.dumps({"projects": [self.config("one")]}), encoding="utf-8")

        def said() -> tuple[int, dict]:
            out = io.StringIO()
            with mock.patch.object(sys, "argv", ["stumbles", "--config", str(config)]), contextlib.redirect_stdout(out), \
                    contextlib.redirect_stderr(io.TextIOWrapper(io.BytesIO(), encoding="utf-8")):
                code = stumbles.main()
            return code, json.loads(out.getvalue())

        code, found = said()
        self.assertEqual((code, found["projects"][0]["name"], found["projects"][0]["tasks"]), (0, "one", 0))
        (self.root / "measures.jsonl").write_text("{broken", encoding="utf-8")
        self.assertEqual(said()[0], 1)


if __name__ == "__main__":
    unittest.main()
