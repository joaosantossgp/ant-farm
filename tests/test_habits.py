"""What was used in the window: counted, kept for 90 days, and without a word of the person. Every name here is invented."""
import contextlib
import inspect
import io
import json
import re
import time
import unittest
from datetime import date, timedelta
from pathlib import Path
from unittest import mock

from ant_farm import __main__ as window
from ant_farm import habits, kept
from test_dev import Shared

REPO = "example-org/bakery"
DAY = date(2030, 1, 8)
ALL = [(name, which) for name, of in habits.NOTES.items() for which in of]


class Habits(Shared):
    def setUp(self):
        super().setUp()
        self.path = self.folder / "habits.json"
        lost = mock.patch.object(habits, "lost", None)
        lost.start()
        self.addCleanup(lost.stop)
        self.addCleanup(self.settle)

    def settle(self) -> None:
        habits._beside.submit(int).result()

    def note(self, *args, day: date = DAY, **more) -> None:
        with mock.patch.object(habits, "date", mock.Mock(today=lambda: day)):
            habits.note(*args, **more)
        self.settle()

    def days(self) -> dict:
        self.settle()
        return habits.every()["days"]

    def test_it_starts_on_and_counts_by_day_project_and_name(self):
        self.assertEqual(habits.every(), {"on": True, "days": {}})
        for _ in range(2):
            self.note("panel_opened", "queue", REPO)
        self.note("panel_opened", "queue")
        self.note("search_empty", day=DAY + timedelta(days=1))
        days = self.days()
        project = next(iter(days["2030-01-08"]))
        self.assertRegex(project, "^[0-9a-f]{8}$")
        self.assertEqual(days, {"2030-01-08": {project: {"panel_opened queue": 2}, "none": {"panel_opened queue": 1}}, "2030-01-09": {"none": {"search_empty": 1}}})

    def test_every_note_of_the_list_can_be_kept(self):
        for name, which in ALL:
            habits.note(name, which)
        self.assertEqual(sum(len(counts) for projects in self.days().values() for counts in projects.values()), len(ALL))
        self.assertIsNone(habits.lost)

    def test_nothing_else_can_be_kept(self):
        for private in ("Fix the oven of the shop", "how much is flour", "Yes, sell it", 12, "12", "C:/work/bakery", "10:42", "2030-01-08T10:42:00"):
            for name in habits.NOTES:
                with self.subTest(private=private, name=name), self.assertRaises(ValueError):
                    habits.note(name, private)
            with self.subTest(private=private), self.assertRaises(ValueError):
                habits.note(private)
        for field in ("title", "search", "answer", "issue", "path", "at", "day", "times"):
            with self.subTest(field), self.assertRaises(TypeError):
                habits.note("search_empty", **{field: "x"})
        for wrong in (("search_empty", "queue"), ("panel_opened", None), ("panel_opened", "read"), ("call_failed", "running"), ("act_refused", "read")):
            with self.subTest(wrong), self.assertRaises(ValueError):
                habits.note(*wrong)
        self.settle()
        self.assertFalse(self.path.exists())

    def test_the_name_of_the_project_is_not_in_the_file(self):
        self.note("call_failed", "read", REPO)
        text = self.path.read_text(encoding="utf-8")
        for private in ("example", "bakery"):
            self.assertNotIn(private, text)

    def test_the_lists_are_the_ones_of_the_app(self):
        self.assertCountEqual(habits.METHODS, [name for name, _ in inspect.getmembers(window.Api, inspect.isfunction) if not name.startswith("_")])
        ui = Path(__file__).parents[1] / "ui/src"
        bridge = (ui / "lib/bridge.ts").read_text(encoding="utf-8")
        refusal = bridge.split("type Refusal =")[1].split("export type Act ")[0] + bridge.split("type QueueRefusal =")[1].split("export type ")[0]
        self.assertCountEqual(habits.CODES, {code for codes in re.findall(r"code: ([^;}]+)", refusal) for code in re.findall(r'"(\w+)"', codes)})
        home = (ui / "screens/Home.tsx").read_text(encoding="utf-8").split("const [open, setOpen] = useState<")[1].split(">(")[0]
        sheet = (ui / "lib/sheet.ts").read_text(encoding="utf-8").split("export type SheetName =")[1].split(";")[0]
        self.assertCountEqual(habits.PANELS, re.findall(r'"(\w+)"', home + sheet))

    def test_what_is_older_than_90_days_goes_at_the_next_note(self):
        for ago in (91, 90, 0):
            self.note("search_empty", day=DAY - timedelta(days=ago))
        self.assertEqual(list(self.days()), ["2029-10-10", "2030-01-08"])

    def test_a_year_stays_under_the_limit(self):
        def filled(of: list, projects: int, days: int) -> None:
            day = {f"{n:08x}": {" ".join(filter(None, one)): 100 for one in of} for n in range(projects)}
            kept.write(self.path, {"on": True, "days": {(DAY - timedelta(days=ago)).isoformat(): day for ago in range(days, 0, -1)}})

        self.folder.mkdir()
        filled(ALL[::6], 3, 90)  # some 20 different things a day in each of 3 projects
        self.note("search_empty")
        self.assertEqual(len(self.days()), 91)
        filled(ALL, 3, 10)
        with mock.patch.object(kept, "SIZE", self.path.stat().st_size):  # full: the oldest day goes, and the new note is kept
            self.note("search_empty")
            self.assertLessEqual(self.path.stat().st_size, kept.SIZE)
        self.assertIsNone(habits.lost)
        self.assertEqual((min(self.days()), max(self.days()), len(self.days())), ("2029-12-30", "2030-01-08", 10))

    def test_off_keeps_nothing_until_it_is_on_again(self):
        habits.note("search_empty")
        habits.turn(False)
        habits.note("search_empty")
        self.settle()
        self.assertEqual((habits.every(), habits.lost), ({"on": False, "days": {}}, None))
        habits.clear()
        self.assertFalse(habits.every()["on"])
        habits.turn(True)
        self.note("search_empty")
        habits.turn(True)
        self.assertEqual(habits.every(), {"on": True, "days": {"2030-01-08": {"none": {"search_empty": 1}}}})

    def test_delete_all_leaves_it_on(self):
        habits.note("search_empty")
        habits.clear()
        self.assertEqual(habits.every(), {"on": True, "days": {}})

    def test_a_broken_file_loses_the_note_says_why_and_stays(self):
        good = {"2030-01-08": {"none": {"search_empty": 1}}}
        for text in ("", "[{", "[]", "{}", '{"on": 1, "days": {}}', '{"on": true, "days": []}', '{"on": true, "days": {"today": {}}}',
                     json.dumps({"on": True, "days": good, "title": "x"}), json.dumps({"on": True, "days": {"2030-01-08": {REPO: {"search_empty": 1}}}}),
                     json.dumps({"on": True, "days": {"2030-01-08": {"none": {"Fix the oven": 1}}}}), json.dumps({"on": True, "days": {"2030-01-08": {"none": {"search_empty": "x"}}}})):
            with self.subTest(text):
                self.write("habits.json", text)
                habits.lost = None
                self.note("search_empty")
                self.assertIn("left as it is", habits.lost)
                for call in (habits.every, lambda: habits.turn(True)):
                    with self.assertRaisesRegex(ValueError, "habits.json cannot be read"):
                        call()
                self.assertEqual(self.path.read_text(encoding="utf-8"), text)
        for mend in (habits.clear, lambda: habits.turn(False)):  # the first is off too: the file may have held a no
            self.write("habits.json", "{")
            mend()
            self.assertEqual(habits.every(), {"on": False, "days": {}})

    def test_a_disk_that_refuses_and_a_file_in_use_stop_no_click(self):
        with mock.patch("os.replace", side_effect=OSError("the disk is full")):
            self.note("search_empty")
            self.assertIn("the disk is full", habits.lost)
            with self.assertRaises(OSError):  # a choice that was not kept is said
                habits.turn(False)
        with kept.alone():  # as an act that is refused while it holds the file
            began = time.monotonic()
            habits.note("search_empty")
            self.assertLess(time.monotonic() - began, 1)
        self.assertEqual(sum(len(projects) for projects in self.days().values()), 1)
        self.assertIsNone(habits.lost)

    def test_the_command_prints_what_is_kept_and_changes_nothing(self):
        def run() -> dict:
            with contextlib.redirect_stdout(io.StringIO()) as out, mock.patch("sys.argv", ["habits"]):
                habits.main()
            return json.loads(out.getvalue())

        self.assertEqual(run(), {"on": True, "days": {}})
        self.assertFalse(self.path.exists())
        self.note("search_empty")
        before = self.path.read_bytes()
        self.assertEqual(run(), json.loads(before))
        self.assertEqual(self.path.read_bytes(), before)
        self.write("habits.json", "{")
        with self.assertRaisesRegex(SystemExit, "left as it is"):
            run()


if __name__ == "__main__":
    unittest.main()
