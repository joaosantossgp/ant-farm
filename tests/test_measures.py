"""The measures of each finished task. Every name, number and time here is invented."""
import contextlib
import io
import json
import os
import sys
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from unittest import mock

from ant_farm import measures
from ant_farm.__main__ import Api
from ant_farm.board import Project

LABELS = {"waits": "mine", "ready": "ready", "goal": "epic", "exactly_one": "size:", "priority": "p"}
SESSION = ("author session {} ({}): effort high, {} s, turns {}, input 10, cache_read 2000, cache_write 300, output 40, cost_usd 1.25, refusals 1, "
           "quota used {{'five_hour': {}, 'seven_day': 0.21}}")
# Two starts of the same task: one passes midnight, and the other goes on two days later.
LOG = f"""23:30:00 --- 2030-01-01, issue #7
23:30:00 stage 1 started: Check the machine
23:30:00 stage 1 done
23:30:00 stage 4 started: Author session
23:30:01 model: demo-1
23:40:00 Bash python paint.py
23:40:01 refused: Bash This command requires approval
00:10:00 {SESSION.format(1, "first", 2400, 12, 0.3)}
00:10:00 stage 4 done
00:10:00 stage 7 started: Wait for the checks and the review
00:25:00 review: 14 turns, cost_usd 0.5000000000000001
00:30:00 stage 7 done
00:30:00 stage 8 started: Act on the result
00:30:00 stage 8 done
00:30:00 stage 4 started: Author session
00:40:00 {SESSION.format(2, "fix", 600, 5, 0.35)}
00:40:00 stage 4 done
00:40:00 stage 7 started: Wait for the checks and the review
01:00:00 stage 7 done
01:00:00 stage 9 started: Merge
01:00:00 green: PR #107 is ready and waits for the owner
09:00:00 --- 2030-01-04, issue #7
09:00:00 stage 7 started: Wait for the checks and the review
09:10:00 stage 7 done
09:10:00 stage 9 started: Merge
09:12:00 stage 9 done
"""


def local(text: str) -> str:
    return datetime.fromisoformat(text).astimezone().isoformat()


def line(issue: int, started: str, ended: str, result: str = "merged", before: float | None = 0.1, after: float | None = 0.2, **more) -> dict:
    return {"issue": issue, "title": "A secret door", "pr": issue + 100, "started": local(started), "ended": local(ended), "result": result,
            "quota_before": {"five_hour": before, "seven_day": before}, "quota_after": {"five_hour": after, "seven_day": after}} | more


TWO = [line(7, "2030-01-01T23:30:00", "2030-01-02T01:00:00", "held", 0.1, 0.4), line(7, "2030-01-04T09:00:00", "2030-01-04T09:12:00", "merged", 0.5, 0.5)]


# The same two runs, by a driver that says what each took, and what their row says then.
FOUND, NO_VERDICT = {"must_fix": 1, "should_fix": 2, "nice_to_have": 0}, {"must_fix": None, "should_fix": None, "nice_to_have": None}
TOOK = [
    TWO[0] | {"ai": "Demo AI", "stages": [{"stage": 4, "kind": "first", "seconds": 2400}, {"stage": 7, "seconds": 1200, "checks_s": 600, "review_s": 900},
                                          {"stage": 4, "kind": "fix", "seconds": 600}, {"stage": 7, "seconds": 1200, "checks_s": 300, "review_s": 0}],
              "memory": {"free_start_mb": 4000, "peak_mb": 1500, "peak_private_mb": 1200}, "change": {"files": 3, "added": 40, "removed": 2},
              "labels": ["ready"], "refused": {"Bash": 2, "mcp__demo__open": 1}, "reviews": [{"head": "a secret", **FOUND}, {"head": "b", **NO_VERDICT}]},
    TWO[1] | {"ai": "Demo AI", "stages": [{"stage": 7, "seconds": 600, "checks_s": 60, "review_s": 0}, {"stage": 9, "seconds": 90}],
              "memory": {"peak_mb": 500, "peak_private_mb": 300.4}, "change": {"files": 6, "added": 90, "removed": 30},
              "labels": ["ready", "size:small"], "refused": {"Bash": 1}, "reviews": []}]
SAID = {"stages": {"4": 50, "7": 50, "9": 1.5}, "refused": 4, "refused_by_tool": {"Bash": 3, "mcp__demo__open": 1}, "files": 6, "added": 90, "removed": 30,
        "memory_mb": 1200, "checks_minutes": 16, "review_minutes": 15, "reviews": 2, "findings": [FOUND, NO_VERDICT], "labels": ["ready", "size:small"]}


class Measures(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        patch = mock.patch.dict(os.environ, {"ANT_FARM_SHARED": str(self.root / "shared")})
        patch.start()
        self.addCleanup(patch.stop)
        self.kept = self.root / "shared/measures.jsonl"

    def config(self, name: str, driver: bool = True) -> dict:
        found = {"name": name, "repo": f"demo/{name}", "root": str(self.root / name), "labels": LABELS}
        return found | ({"records": "logs", "worktrees": ".trees", "stages": 10} if driver else {})

    def project(self, ledger: list, logs: dict[int, str] | None = None, name: str = "one") -> Project:
        folder = self.root / name / "logs"
        (folder / "runs").mkdir(parents=True, exist_ok=True)
        (folder / "ledger.jsonl").write_text("\n".join(row if isinstance(row, str) else json.dumps(row) for row in ledger), encoding="utf-8")
        for issue, text in (logs or {}).items():
            (folder / "runs" / str(issue)).mkdir(exist_ok=True)
            (folder / "runs" / str(issue) / "run.log").write_text(text, encoding="utf-8")
        return Project(self.config(name))

    def only(self, *projects: Project) -> dict:
        (row,), _ = measures.measure(list(projects))
        return row

    def test_the_runs_of_a_task_are_one_row_past_midnight_and_on_another_day(self):
        row = self.only(self.project(TWO, {7: LOG}))
        self.assertEqual(row, {
            "project": "demo/one", "number": 7, "pr": 107, "how": "merged", "ai": "demo-1", "effort": "high",
            "started": local("2030-01-01T23:30:00"), "merged": local("2030-01-04T09:12:00"), "ended": local("2030-01-04T09:12:00"),
            "minutes": 102, "green_minutes": 56 * 60 + 12, "starts": 2,
            "stages": {"1": 0, "4": 50, "7": 50, "8": 0, "9": 2}, "ai_minutes": 50, "github_minutes": 50,
            "sessions": 2, "corrections": 1, "rounds": 2, "reviews": 1, "refused": 1, "refused_by_tool": {"Bash": 1},
            "input": 20, "cache_read": 4000, "cache_write": 600, "output": 80, "turns": 17, "nominal_cost_usd": 3,
            **dict.fromkeys(measures.OF_LEDGER),
            "points_five_hour": 30, "points_seven_day": 30, "overlapped": False, "missing": [*measures.OF_LEDGER]})

    def test_what_the_ledger_says_of_each_run_wins_over_the_log(self):
        row = self.only(self.project(TOOK, {7: LOG}))
        self.assertEqual({name: row[name] for name in SAID}, SAID)
        self.assertEqual((row["ai"], row["turns"], row["missing"]), ("Demo AI", 17, []))
        gone = self.only(self.project(TOOK, name="two"))  # and it is there without the log
        self.assertEqual({name: gone[name] for name in SAID}, SAID)
        self.assertEqual((gone["missing"][0], gone["turns"]), ("log", None))

    def test_a_line_that_does_not_say_it_leaves_no_figure_that_would_be_short(self):
        sums = ("memory_mb", "checks_minutes", "review_minutes", "findings")
        old = self.only(self.project([TWO[0], TOOK[1]], {7: LOG}))  # the first run is of before
        self.assertEqual([old[name] for name in sums], [None] * 4)
        self.assertEqual((old["files"], old["added"], old["refused"], old["stages"]["4"], old["reviews"]), (6, 90, 1, 50, 1))  # the rest is of the log
        self.assertEqual(self.only(self.project([TOOK[0], TWO[1]]))["files"], 3)  # the newest line that says it
        killed = "08:00:00 --- 2030-01-01, issue #7\n08:00:00 stage 4 started: Author session\n08:10:00 Bash dir\n"
        row = self.only(self.project(TOOK, {7: killed + LOG}))  # it left no line
        self.assertEqual(([row[name] for name in sums], row["refused"], row["stages"]["4"], row["files"]), ([None] * 4, 1, 60, 6))

    def test_what_the_ledger_has_in_another_shape_is_not_known_and_no_text_is_kept(self):
        for wrong in ("?", [1], {"files": "?"}, {"a secret text": 1}, {"Bash": "?"}, [{"stage": "a secret text", "seconds": 1}], [{"stage": 7}], [], [None], None):
            with self.subTest(wrong=wrong):
                took = {**dict.fromkeys(("stages", "memory", "change", "refused"), wrong), "labels": wrong or None}
                row = self.only(self.project([line(7, "2030-01-01T10:00:00", "2030-01-01T10:40:00", **took)]))
                self.assertEqual([row[name] for name in ("stages", "refused", *measures.OF_LEDGER)], [None] * 10)
                self.assertNotIn("secret", json.dumps(row))
        none = self.only(self.project([line(7, "2030-01-01T10:00:00", "2030-01-01T10:40:00", refused={}, reviews=[], labels=[])]))
        self.assertEqual([none[name] for name in ("refused", "refused_by_tool", "reviews", "findings", "labels")], [0, {}, 0, [], []])  # it says that there was none

    def test_a_task_with_no_log_says_so_and_has_no_zero(self):
        row = self.only(self.project([line(7, "2030-01-01T10:00:00", "2030-01-01T10:40:00", ai="Demo AI")]))
        self.assertEqual((row["minutes"], row["ai"], row["points_five_hour"], row["starts"]), (40, "Demo AI", 10, 1))
        self.assertEqual(row["missing"], ["log", "effort", "green_minutes", *measures.OF_LOG, *measures.OF_LEDGER])
        self.assertTrue(all(row[name] is None for name in measures.OF_LOG))

    def test_a_log_cut_in_the_middle_gives_no_figure_that_would_be_short(self):
        for text in (LOG[:LOG.index("00:10:00 stage 4 done")], LOG[:LOG.index("author session 2") + 9], LOG[LOG.index("09:00:00 ---"):]):
            with self.subTest(text=text[-40:]):
                row = self.only(self.project(TWO, {7: text}))
                self.assertEqual((row["missing"][0], row["minutes"], row["points_five_hour"]), ("part of the log", 102, 30))
                self.assertTrue(all(row[name] is None for name in measures.OF_LOG))

    def test_what_a_whole_log_does_not_say_is_missing(self):
        one = [line(7, "2030-01-01T10:00:00", "2030-01-01T10:30:00", before=None)]
        row = self.only(self.project(one, {7: "10:00:00 --- 2030-01-01, issue #7\n10:00:00 stage 4 started: Author session\n"
                                              "10:20:00 author session 1 (first): 1200 s, input 1,234, output 5\n10:30:00 stage 4 done\n"}))
        self.assertEqual((row["sessions"], row["corrections"], row["output"], row["ai_minutes"]), (1, 0, 5, 30))
        self.assertEqual(row["missing"], ["ai", "effort", "green_minutes", "github_minutes", "rounds", "reviews", "refused", "refused_by_tool", "input",
                                          "cache_read", "cache_write", "turns", "nominal_cost_usd", *measures.OF_LEDGER, "points_five_hour", "points_seven_day"])

    def test_the_ai_comes_from_the_log_when_the_ledger_says_nothing(self):
        for model in ("model: demo-2", "model: demo-2 ", "model: demo-2\na line without a time"):
            with self.subTest(model=model):
                self.assertEqual(self.only(self.project(TWO, {7: LOG.replace("model: demo-1", model)}))["ai"], "demo-2")

    def test_a_killed_start_counts_and_leaves_no_sum_of_tokens(self):
        killed = "08:00:00 --- 2030-01-01, issue #7\n08:00:00 stage 4 started: Author session\n08:10:00 Bash dir\n"
        row = self.only(self.project(TWO, {7: killed + LOG}))
        self.assertEqual((row["starts"], row["minutes"], row["sessions"], row["output"], row["turns"]), (3, 112, 3, None, None))

    def test_a_start_that_was_refused_is_not_one(self):
        refused = "08:00:00 --- 2030-01-01, issue #7\n08:00:00 stage 1 started: Check\n08:00:01 refused: 84% of the 5-hour Claude quota is used (cap 80%)\n"
        self.assertEqual(self.only(self.project(TWO, {7: refused + LOG})), self.only(self.project(TWO, {7: LOG})))

    def test_a_limit_that_was_renewed_gives_no_points(self):
        row = self.only(self.project([line(7, "2030-01-01T10:00:00", "2030-01-01T10:40:00", before=0.9, after=0.1)]))
        self.assertIsNone(row["points_five_hour"])

    def test_one_merged_by_somebody_else_has_the_hour_the_driver_saw_it(self):
        rows = [TWO[0], line(7, "2030-01-01T23:30:00", "2030-01-02T03:30:01", "merged outside: a secret reason")]
        held = LOG[:LOG.index("09:00:00 ---")].replace("waits for the owner", "waits for the owner: it changes a screen")
        row = self.only(self.project(rows, {7: held}))
        self.assertEqual((row["how"], row["merged"], row["green_minutes"], row["minutes"]), ("merged by somebody else", None, None, 90))
        seen = "03:30:00 --- 2030-01-02, issue #7\n03:30:00 merged: PR #107. outside the driver\n"
        row = self.only(self.project(rows, {7: held + seen}))
        self.assertEqual((row["merged"], row["green_minutes"], row["minutes"], row["starts"]), (local("2030-01-02T03:30:00"), 150, 90, 1))

    def test_another_run_at_the_same_time_is_said_also_of_another_project(self):
        mine = self.project([line(7, "2030-01-01T10:00:00", "2030-01-01T10:40:00")])
        other = self.project([line(3, "2030-01-01T10:30:00", "2030-01-01T11:00:00", "stopped: a doubt")], name="two")
        self.assertTrue(self.only(mine, other)["overlapped"])
        after = self.project([line(3, "2030-01-01T10:40:00", "2030-01-01T11:00:00", "stopped: a doubt")], name="three")
        self.assertFalse(self.only(mine, after)["overlapped"])
        rows, problems = measures.measure([mine, Project(self.config("gone"))])
        self.assertEqual((rows[0]["overlapped"], len(problems)), (None, 1))  # nobody knows what ran there

    def test_a_log_that_cannot_be_read_is_said_and_nobody_knows_what_overlapped(self):
        mine = self.project([line(7, "2030-01-01T10:00:00", "2030-01-01T10:40:00")])
        other = self.project([], {3: "10:00:00 --- 2030-13-01, issue #3\n"}, name="two")
        rows, problems = measures.measure([mine, other])
        self.assertEqual((rows[0]["overlapped"], problems), (None, ["two: the log of #3 could not be read: it has a time that does not exist"]))
        with mock.patch.object(other, "_log", side_effect=PermissionError(13, "Access is denied")):
            rows, problems = measures.measure([mine, other])
        self.assertEqual((rows[0]["overlapped"], problems), (None, ["two: the log of #3 could not be read: Access is denied"]))

    def test_a_log_that_could_not_be_read_once_leaves_no_short_figure_for_good(self):
        killed = "08:00:00 --- 2030-01-01, issue #7\n08:00:00 stage 7 started: Wait for the checks\n08:10:00 stage 7 done\n"  # it left no line
        project = self.project(TOOK, {7: killed + LOG})
        with mock.patch.object(project, "_log", side_effect=PermissionError(13, "Access is denied")):
            (row,), _ = measures.update([project])
        short = ("memory_mb", "checks_minutes", "refused", "findings", "points_five_hour")
        self.assertEqual(([row[name] for name in short], row["files"]), ([None] * 5, 6))
        (row,), _ = measures.update([project])
        self.assertEqual((row["output"], row["starts"], row["memory_mb"], row["points_five_hour"]), (80, 3, None, None))

    def test_a_broken_line_and_a_project_without_a_driver_leave_the_others(self):
        rows, problems = measures.measure([self.project(["{broken", *TWO], {7: LOG}), Project(self.config("quiet", driver=False))])
        self.assertEqual([(row["number"], row["overlapped"]) for row in rows], [(7, None)])  # nobody knows when the broken one ran
        self.assertEqual(problems, ["one: its ledger has lines that cannot be read, left out: 1",
                                    "quiet: it has no driver here, so nothing is measured"])

    def test_the_table_keeps_each_task_once_and_nothing_private(self):
        project = self.project(TOOK, {7: LOG})
        rows, _ = measures.update([project])
        text = self.kept.read_text(encoding="utf-8")
        for private in ("secret", "paint.py", "approval", str(self.root), "Author"):
            self.assertNotIn(private, text)
        with mock.patch("ant_farm.kept.put") as put:
            self.assertEqual(measures.update([project])[0], rows)
            put.assert_not_called()
        self.project([*TWO, line(7, "2030-01-05T10:00:00", "2030-01-05T10:10:00")])  # it went on
        (row,), _ = measures.update([Project(self.config("one"))])
        self.assertEqual((row["starts"], row["missing"][0], len(self.kept.read_text().splitlines())), (3, "part of the log", 1))

    def test_a_row_stays_when_the_driver_cleans_its_records(self):
        rows, _ = measures.update([self.project(TWO, {7: LOG})])
        (self.root / "one/logs/runs/7/run.log").unlink()
        self.assertEqual(measures.update([Project(self.config("one"))])[0], rows)
        self.assertEqual(measures.update([self.project([])])[0], rows)
        self.assertEqual(measures.update([])[0], rows)

    def test_an_overlap_found_after_the_log_was_cleaned_is_kept(self):
        (before,), _ = measures.update([self.project(TWO, {7: LOG})])
        (self.root / "one/logs/runs/7/run.log").unlink()
        other = self.project([line(3, "2030-01-01T23:00:00", "2030-01-02T00:30:00", "stopped: a doubt")], name="two")
        self.assertEqual(measures.update([Project(self.config("one")), other])[0], [before | {"overlapped": True}])
        self.assertEqual(measures.update([Project(self.config("one"))])[0], [before | {"overlapped": True}])

    def test_a_row_of_before_a_new_field_is_replaced(self):
        project = self.project([line(7, "2030-01-01T10:00:00", "2030-01-01T10:40:00")])  # no log: the new field is null too
        (row,), _ = measures.update([project])
        old = {name: value for name, value in row.items() if name != "nominal_cost_usd"} | {"missing": [], "minutes": 1}
        self.kept.write_text(json.dumps(old) + "\n", encoding="utf-8")
        self.assertEqual(measures.update([project])[0], [row])

    def test_a_row_of_before_whose_records_are_gone_stays_and_can_be_read(self):
        (row,), _ = measures.update([self.project(TWO, {7: LOG})])
        old = {name: value for name, value in row.items() if name not in (*measures.OF_LEDGER, "refused_by_tool")} | {"missing": []}
        self.kept.write_text(json.dumps(old) + "\n", encoding="utf-8")
        (self.root / "one/logs/runs/7/run.log").unlink()
        self.assertEqual(measures.update([Project(self.config("one"))])[0], [old])
        group = measures.summary([old] * 5)["projects"]["demo/one"]
        self.assertEqual((group["minutes"]["median"], group["lines"]), (102, {"tasks": 0, "p25": None, "median": None, "p75": None}))

    def test_the_summary_says_the_usual_size_the_memory_and_how_the_time_grows(self):
        row = self.only(self.project(TOOK, {7: LOG}))
        small = [row | {"added": 60 + n, "removed": 36, "minutes": 10 * n, "memory_mb": 1000 + n} for n in range(5)]  # the last has 100 lines
        large = [row | {"added": 400, "removed": 1, "minutes": 200, "memory_mb": None}] * 4
        found = measures.summary([*small, *large, row | {"added": None, "minutes": 900}])
        group = found["projects"]["demo/one"]
        self.assertEqual((group["files"]["median"], group["lines"]["tasks"], group["lines"]["median"]), (6, 9, 100))
        self.assertEqual((group["memory_mb"]["tasks"], group["memory_mb"]["median"]), (6, 1002.5))
        nothing = {"p25": None, "median": None, "p75": None}
        self.assertEqual(group["minutes_by_size"], [{"up_to": 100, "tasks": 5, "p25": 10, "median": 20, "p75": 30},
                                                    {"up_to": 400, "tasks": 0, **nothing}, {"up_to": None, "tasks": 4, **nothing}])
        self.assertIn("up to 100: 20 (10-30), from 5; 101 to 400: not known; over 400: not known", measures.table(found))
        self.assertIn("1002 (1001-1004), from 6", measures.table(found))

    def test_a_broken_table_is_left_as_it_is(self):
        self.kept.parent.mkdir()
        self.kept.write_text("{broken", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "was left as it is"):
            measures.update([self.project(TWO, {7: LOG})])
        self.assertEqual(self.kept.read_text(encoding="utf-8"), "{broken")

    def test_the_summary_has_the_median_the_percentiles_and_says_when_it_is_too_little(self):
        ledger = [line(issue, f"2030-01-0{issue}T10:00:00", f"2030-01-0{issue}T10:{issue}0:00", after=0.1 + issue / 100) for issue in range(1, 6)]
        rows, _ = measures.measure([self.project(ledger)])
        found = measures.summary(rows)
        self.assertEqual(found["projects"]["demo/one"], found["months"]["2030-01"])
        group = found["months"]["2030-01"]
        self.assertEqual(group["minutes"], {"tasks": 5, "p25": 20, "median": 30, "p75": 40})
        self.assertEqual((group["points_five_hour"]["median"], group["output"]["median"], group["output"]["tasks"]), (3, None, 0))
        self.assertEqual((group["days"]["2030-01-03"], group["stages"]["parts"], group["started_again"]), (1, None, {"tasks": 0, "of": 5}))
        self.assertIn("30 (20-40)", measures.table(found))
        self.assertIsNone(group["weight"]["median"])
        rows[0]["overlapped"] = True
        self.assertEqual(measures.summary(rows)["months"]["2030-01"]["points_five_hour"],
                         {"tasks": 4, "p25": None, "median": None, "p75": None, "per_task": None})
        few = measures.summary(rows[:4])
        self.assertEqual((few["months"]["2030-01"]["enough"], "minutes" in few["months"]["2030-01"]), (False, False))
        self.assertIn("too few tasks to say", measures.table(few))

    def test_the_summary_says_the_part_of_each_stage_and_what_was_done_again(self):
        row = self.only(self.project(TWO, {7: LOG}))
        group = measures.summary([row] * 5)["projects"]["demo/one"]
        self.assertAlmostEqual(group["stages"]["parts"]["4"], 50 / 102)
        self.assertEqual([group[name] for name in ("corrected", "started_again", "either")], [{"tasks": 5, "of": 5}] * 3)
        self.assertIn("4: 49%, 7: 49%", measures.table(measures.summary([row] * 5)))

    def test_the_weight_is_against_the_middle_task_of_its_own_project(self):
        row = self.only(self.project(TWO, {7: LOG}))
        rows = [row | {"project": project, "nominal_cost_usd": cost * times} for project, times in (("demo/one", 1), ("demo/two", 100)) for cost in (1, 2, 4, 6, 8)]
        found = measures.summary(rows)
        for group in (*found["projects"].values(), *found["months"].values()):
            self.assertEqual((group["weight"]["p25"], group["weight"]["median"], group["weight"]["p75"]), (0.5, 1, 1.5))
        self.assertIn("1 (0.5-1.5)", measures.table(found))
        self.assertNotIn("usd", measures.table(found))

    def test_points_that_are_mostly_zero_are_not_read_as_free(self):
        row = self.only(self.project(TWO, {7: LOG}))
        found = measures.summary([row | {"points_seven_day": points} for points in (0, 0, 0, 1, 1)])
        self.assertEqual((found["projects"]["demo/one"]["points_seven_day"]["median"], found["projects"]["demo/one"]["points_seven_day"]["per_task"]), (0, 0.4))
        self.assertIn("0 (0-1), 0.40 a task", measures.table(found))

    def test_the_panel_gets_the_last_30_days_and_the_30_before(self):
        now = datetime.fromisoformat("2030-03-01T12:00:00").astimezone()
        days = ["2029-12-31", "2030-01-01", "2030-01-30", "2030-01-31", "2030-03-01"]  # the first and the last of each 30, and one too old
        mine = self.project([line(at, f"{day}T10:00:00", f"{day}T10:10:00") for at, day in enumerate(days)],
                            {4: "10:00:00 --- 2030-03-01, issue #4\n10:00:00 stage 4 started: Author session\n10:10:00 stage 4 done\n"})
        broken = self.project(["{broken"], name="two")
        found = measures.lately([mine, broken, Project(self.config("quiet", driver=False))], mine, now)
        self.assertEqual((found["last"]["days"], found["before"]["days"]), ({"2030-01-31": 1, "2030-03-01": 1}, {"2030-01-01": 1, "2030-01-30": 1}))
        self.assertEqual([task["issue"] for task in found["tasks"]], [3, 4])
        self.assertTrue(all("title" not in task for task in found["tasks"]))  # the table keeps no title
        self.assertEqual(sorted(found["months"]), ["2029-12", "2030-01", "2030-03"])
        self.assertEqual((found["stages"], found["problems"], found["others"]), ({"4": "Author session"}, [], ["two"]))
        found = measures.lately([mine, broken], broken, now)
        self.assertEqual((found["last"]["tasks"], found["problems"], found["others"]), (0, ["its ledger has lines that cannot be read, left out: 1"], []))

    def test_the_panel_caps_months_at_12_and_hides_overlapped_points_per_task(self):
        months = [f"{2029 + at // 12}-{(at % 12) + 1:02d}-10" for at in range(14)]
        mine = self.project([line(at + 1, f"{day}T10:00:00", f"{day}T10:10:00", before=0.1, after=0.14)
                             for at, day in enumerate(months)]
                            + [line(98, "2030-02-11T10:00:00", "2030-02-11T10:10:00", before=0.1, after=0.14),
                               line(99, "2030-02-10T10:05:00", "2030-02-10T10:15:00", before=0.1, after=0.14)])
        found = measures.lately([mine], mine, datetime.fromisoformat("2030-02-20T12:00:00").astimezone())
        self.assertEqual((len(found["months"]), min(found["months"]), max(found["months"])), (12, "2029-03", "2030-02"))
        self.assertEqual({task["issue"]: task["points_five_hour"] for task in found["tasks"]}, {14: None, 98: 4.0, 99: None})  # 14 and 99 overlapped; 98 ran alone

    def test_the_panel_can_be_made_of_enough_tasks(self):
        change = {"files": 1, "added": 8, "removed": 2}
        mine = self.project([line(at, f"2030-03-01T1{at}:00:00", f"2030-03-01T1{at}:10:00", change=change) for at in range(5)])
        last = measures.lately([mine], mine, datetime.fromisoformat("2030-03-01T18:00:00").astimezone())["last"]
        self.assertEqual((last["lines"]["median"], last["minutes_by_size"][0]["tasks"], last["waited"]["of"]), (10, 5, 0))

    def test_the_summary_says_who_waited_who_ran_beside_and_the_minutes_of_the_stages(self):
        row = self.only(self.project(TWO, {7: LOG}))
        rows = [row] * 5 + [row | {"green_minutes": None}, row | {"green_minutes": None, "missing": ["log"]}, row | {"how": "merged by somebody else"}, row | {"overlapped": True}]
        group = measures.summary(rows)["projects"]["demo/one"]
        self.assertEqual((group["beside"], group["waited"]["tasks"], group["waited"]["of"], group["waited"]["median"]), (1, 6, 7, 56 * 60 + 12))
        self.assertEqual((group["stages"]["tasks"], group["stages"]["minutes"]), (9, 102))  # the ledger can say the stages of a task without a log

    def test_the_window_brings_the_table_up_to_date_and_keeps_no_log(self):
        self.project(TWO, {7: LOG})
        config = self.root / "demo.local.json"
        config.write_text(json.dumps({"projects": [self.config("one")]}), encoding="utf-8")
        api = Api(config)
        found = json.loads(json.dumps(api.management({"project": 0})))
        self.assertEqual((found["stages"]["9"], len(self.kept.read_text().splitlines())), ("Merge", 1))
        self.assertEqual(api._projects[0].files._seen, {})

    def test_the_window_attaches_known_titles_without_keeping_them_in_the_table(self):
        today = datetime.now().astimezone().date().isoformat()
        kept_line = line(7, f"{today}T10:00:00", f"{today}T10:10:00", title="A secret door")
        project = self.project([kept_line, line(8, f"{today}T11:00:00", f"{today}T11:20:00", title="Old task")])
        config = self.root / "demo.local.json"
        config.write_text(json.dumps({"projects": [self.config("one")]}), encoding="utf-8")
        api = Api(config)
        api._projects[0].names[7] = "Porta secreta"
        api.management({"project": 0})
        # Remove issue #8 from the ledger: measures.jsonl keeps its row without any title.
        (project.folder / "ledger.jsonl").write_text(f"{json.dumps(kept_line)}\n", encoding="utf-8")
        found = json.loads(json.dumps(api.management({"project": 0})))
        by_issue = {task["issue"]: (task["title"], task["original"]) for task in found["tasks"]}
        self.assertEqual(by_issue, {7: ("Porta secreta", "A secret door"), 8: (None, None)})
        self.assertNotIn("title", self.kept.read_text(encoding="utf-8"))
        self.assertEqual(api._projects[0].files._seen, {})

    def test_the_command_prints_a_table_or_all_of_it(self):
        self.project(TWO, {7: LOG})
        config = self.root / "demo.local.json"
        config.write_text(json.dumps({"projects": [self.config("one")]}), encoding="utf-8")

        def said(*more: str) -> str:
            out = io.TextIOWrapper(io.BytesIO(), encoding="utf-8")
            with mock.patch.object(sys, "argv", ["measures", "--config", str(config), *more]), contextlib.redirect_stdout(out), \
                    contextlib.redirect_stderr(io.TextIOWrapper(io.BytesIO(), encoding="utf-8")):
                self.assertEqual(measures.main(), 0)
            out.flush()
            return out.buffer.getvalue().decode("utf-8")

        self.assertIn("too few tasks to say", said())
        found = json.loads(said("--json"))
        self.assertEqual((found["rows"][0]["number"], found["summary"]["months"]["2030-01"]["tasks"], found["problems"]), (7, 1, []))


if __name__ == "__main__":
    unittest.main()
