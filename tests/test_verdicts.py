"""Whether a delivered task was useful, kept on this computer. Every project, task and text here is invented."""
import json
import unittest

from ant_farm import __main__ as window
from ant_farm import kept, verdicts
from test_dev import HOSTILE, Shared

LABELS = {"waits": "waits", "ready": "ready", "goal": "goal", "exactly_one": "type:", "priority": "priority:p"}
LOG = """10:00:00 --- 2030-01-01, issue #7
10:00:00 stage 4 started: Author session
10:00:01 model: demo-1
10:10:00 author session 1 (first): effort high, 596 s, turns 12
10:10:00 stage 4 done
"""


def line(issue: int, result: str = "merged") -> str:
    return json.dumps({"issue": issue, "title": "A blue door", "pr": issue + 100, "started": "2030-01-01T10:00:00+00:00", "ended": "2030-01-01T10:20:00+00:00", "result": result})


class Verdicts(Shared):
    def setUp(self):
        super().setUp()
        root = self.folder / "shop"
        (root / "logs/runs/7").mkdir(parents=True)
        (root / "logs/runs/7/run.log").write_text(LOG, encoding="utf-8")
        (root / "logs/ledger.jsonl").write_text("\n".join([*map(line, range(6, 14)), line(20, "stopped")]), encoding="utf-8")
        shop = {"name": "shop", "repo": "example-org/shop", "root": str(root), "labels": LABELS, "records": "logs", "worktrees": "trees", "stages": 9,
                "parts": [{"name": "Screens", "paths": ["ui/"]}, {"name": "Data", "paths": ["data/"]}]}
        self.api = window.Api(self.write("demo.local.json", json.dumps({"projects": [shop, shop | {"name": "blog", "repo": "example-org/blog"}]})))
        self.api._projects[0].parts._places = {7: "Screens", 8: "Screens", 9: "Data"}
        self.path = self.folder / "verdicts.json"

    def judge(self, issue: int, useful: bool | None, **more) -> dict | None:
        return self.api.judge({"project": 0, "issue": issue, "useful": useful, **more})

    def said(self, issue: int, project: int = 0) -> dict | None:
        return self.api.verdict({"project": project, "issue": issue})

    def test_an_answer_has_the_task_its_part_and_who_did_it(self):
        self.assertIsNone(self.said(7))
        self.judge(7, True)
        found = self.said(7)
        self.assertEqual(found.keys(), verdicts.FIELDS)
        self.assertEqual([found[name] for name in ("repo", "issue", "useful", "part", "ai", "effort", "missing", "idea")],
                         ["example-org/shop", 7, True, "Screens", "demo-1", "high", None, None])
        self.assertIsNone(self.said(7, project=1))  # the task 7 of another project
        self.judge(10, True)  # an older driver: no log, and a ledger that names no AI
        self.assertEqual([self.said(10)[name] for name in ("part", "ai", "effort")], [None, None, None])

    def test_it_can_be_changed_and_taken_back(self):
        self.judge(8, True)
        self.judge(7, True)
        self.judge(7, False, missing=HOSTILE, idea="0a1b2c3d")
        self.assertEqual([self.said(7)[name] for name in ("useful", "missing", "idea")], [False, HOSTILE, "0a1b2c3d"])
        self.assertEqual(len(json.loads(self.path.read_text(encoding="utf-8"))), 2)
        self.assertIsNone(self.judge(7, None))
        self.assertEqual((self.said(7), self.said(8)["useful"]), (None, True))

    def test_who_did_it_stays_when_the_records_are_gone(self):
        self.judge(7, True)
        (self.folder / "shop/logs/runs/7/run.log").unlink()
        self.api._projects[0].parts._places = {}
        self.judge(7, False)
        self.assertEqual([self.said(7)[name] for name in ("useful", "part", "ai", "effort")], [False, "Screens", "demo-1", "high"])

    def test_only_a_delivered_task_and_a_short_text_are_kept(self):
        self.judge(7, False, missing="é" * verdicts.TEXT)
        before = self.path.read_bytes()
        for issue, useful, missing in ((20, True, None), (99, True, None), (7, False, "x" * (verdicts.TEXT + 1)), (7, False, " "), (7, True, "A handle"), (7, "yes", None), (7, False, 3)):
            with self.subTest(f"{issue} {useful} {missing}"[:20]), self.assertRaises(ValueError):
                self.judge(issue, useful, missing=missing)
        self.assertEqual(self.path.read_bytes(), before)

    def test_the_sums_are_of_one_project_by_part_and_by_who_did_it(self):
        for issue, useful in ((7, True), (8, False), (9, True), (10, True)):
            self.judge(issue, useful)
        self.api.judge({"project": 1, "issue": 11, "useful": False})
        found = self.api.management({"project": 0})["useful"]
        self.assertEqual(found["parts"], [{"part": "Screens", "useful": 1, "of": 2}, {"part": "Data", "useful": 1, "of": 1}, {"part": None, "useful": 1, "of": 1}])
        self.assertEqual(found["makers"], [{"ai": "demo-1", "effort": "high", "useful": 1, "of": 1}, {"ai": None, "effort": None, "useful": 2, "of": 3}])

    def test_a_broken_file_is_said_and_stays_and_the_measures_still_come(self):
        self.judge(7, True)
        good = json.loads(self.path.read_text(encoding="utf-8"))[0]
        wrongs = ({"useful": 1}, {"issue": "7"}, {"repo": None}, {"part": 3}, {"at": "today"}, {"at": None}, {"missing": "A handle"})
        for text in ("", "{}", "[1]", *(json.dumps([good | wrong]) for wrong in wrongs)):
            self.path.write_text(text, encoding="utf-8")
            with self.subTest(text[-60:]):
                for call in (lambda: self.said(7), lambda: self.judge(7, True), lambda: self.judge(7, None)):
                    with self.assertRaisesRegex(ValueError, "verdicts.json cannot be read, and was left as it is"):
                        call()
                found = self.api.management({"project": 0})
                self.assertEqual((found["useful"], "last" in found), (None, True))
                self.assertEqual(self.path.read_text(encoding="utf-8"), text)

    def test_a_full_file_takes_no_more_and_keeps_what_it_has(self):
        self.judge(7, True)
        before = self.path.read_bytes()
        self.addCleanup(setattr, kept, "SIZE", kept.SIZE)
        kept.SIZE = len(before) + 10
        with self.assertRaisesRegex(ValueError, "would pass its limit"):
            self.judge(8, True)
        self.assertEqual(self.path.read_bytes(), before)


if __name__ == "__main__":
    unittest.main()
