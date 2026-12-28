"""The parts of a project, what was delivered in each and the part of a task. Every name, number and time here is invented."""
import json
import unittest
from pathlib import Path

from test_land import misfits

EXAMPLE = Path(__file__).resolve().parents[1] / "ui/src/lib/parts.example.json"
MAYBE_COUNT = (int, None)
# `Parts` of ui/src/lib/bridge.ts, without `tasks`, whose keys are numbers. As in test_land.py: a tuple is one of these shapes.
PARTS = {"list": ([{"id": str, "name": str, "size": MAYBE_COUNT, "delivered": MAYBE_COUNT, "recent": MAYBE_COUNT}], None),
         "lost": ({"delivered": int, "recent": int}, None), "reading": bool, "why": (str, None), "done": [int]}
TASK = {"part": (str, None), "cut": (float, None)}


def wrong(answer: dict) -> list[str]:
    """Where `answer` is not as the page knows it."""
    ids = {part["id"] for part in answer["list"] or ()}
    return (misfits({key: value for key, value in answer.items() if key != "tasks"}, PARTS)
            + [found for number, task in answer["tasks"].items() for found in misfits(task, TASK, f"task {int(number)}")]
            + [f"task {number}: no such part" for number, task in answer["tasks"].items() if task["part"] not in {*ids, None}])


class Example(unittest.TestCase):
    def test_example_has_the_shape(self):
        for name, answer in json.loads(EXAMPLE.read_text(encoding="utf-8")).items():
            with self.subTest(name):
                self.assertEqual(wrong(answer), [])


if __name__ == "__main__":
    unittest.main()
