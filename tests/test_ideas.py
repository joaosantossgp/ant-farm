"""The ideas the person tells, kept until they become an issue or are put away. Every project and text here is invented."""
import json
import threading
import unittest
from datetime import datetime, timedelta
from unittest import mock

from ant_farm import __main__ as window
from ant_farm import ideas
from test_dev import HOSTILE, Shared

SHOP, BLOG = 0, 1
LABELS = {"waits": "waits", "ready": "ready", "goal": "goal", "exactly_one": "type:", "priority": "priority:p"}


class Ideas(Shared):
    def setUp(self):
        super().setUp()
        projects = [{"name": name, "repo": f"example-org/{name}", "root": str(self.folder), "labels": LABELS} for name in ("shop", "blog")]
        self.api = window.Api(self.write("demo.local.json", json.dumps({"projects": projects})))
        self.path = self.folder / "ideas.json"

    def tell(self, text: str, project: int = SHOP) -> str:
        return self.api.tell_idea({"project": project, "text": text})["id"]

    def listed(self, project: int = SHOP) -> list[tuple]:
        return [(idea["text"], idea["became"], bool(idea["ended"])) for idea in self.api.ideas({"project": project})]

    def test_one_that_is_told_is_listed_in_its_project_the_newest_first(self):
        self.assertEqual(self.listed(), [])
        self.tell("Sell gift cards")
        self.tell("A dark cover", BLOG)
        self.tell(f" {HOSTILE}\n")
        self.assertEqual(self.listed(), [(HOSTILE.strip(), None, False), ("Sell gift cards", None, False)])
        idea = self.api.ideas({"project": BLOG})[0]
        self.assertEqual((idea.keys(), idea["repo"]), (ideas.FIELDS, "example-org/blog"))
        self.assertLess(datetime.now().astimezone() - datetime.fromisoformat(idea["at"]), timedelta(minutes=1))

    def test_an_agent_reads_the_ones_that_wait_and_says_what_one_became(self):
        cards, _, snow = self.tell("Sell gift cards"), self.tell("A dark cover", BLOG), self.tell("Sell snow")
        self.api.put_away_idea({"id": snow})
        code, out, _ = self.control("ideas")
        self.assertEqual((code, [(idea["repo"], idea["text"]) for idea in json.loads(out)]),
                         (0, [("example-org/blog", "A dark cover"), ("example-org/shop", "Sell gift cards")]))
        code, out, _ = self.control("ideas", "--became", cards, "12")
        self.assertEqual((code, [idea["text"] for idea in json.loads(out)]), (0, ["A dark cover"]))
        self.assertEqual(self.listed(), [("Sell snow", None, True), ("Sell gift cards", 12, True)])

    def test_only_one_that_waits_can_end(self):
        cards, snow = self.tell("Sell gift cards"), self.tell("Sell snow")
        self.control("ideas", "--became", cards, "12")
        before = self.path.read_bytes()
        for name, issue in ((cards, "13"), ("none", "12"), (snow, "0"), (snow, "-1"), (snow, "soon")):
            with self.subTest(issue):
                code, out, err = self.control("ideas", "--became", name, issue)
                self.assertEqual((code, out, bool(err)), (1, "", True))
        with self.assertRaisesRegex(ValueError, "No idea"):
            self.api.put_away_idea({"id": cards})
        self.assertEqual(self.path.read_bytes(), before)

    def test_one_that_is_empty_or_too_long_is_refused(self):
        self.tell("é" * ideas.TEXT)
        before = self.path.read_bytes()
        for wrong in ("", " \n", "x" * (ideas.TEXT + 1), None, 3):
            with self.subTest(str(wrong)[:9]), self.assertRaisesRegex(ValueError, "1 to 2000 characters"):
                self.tell(wrong)
        self.assertEqual(self.path.read_bytes(), before)

    def test_what_ended_leaves_the_file_after_90_days_and_what_waits_never_does(self):
        self.tell("Sell gift cards")
        self.api.put_away_idea({"id": self.tell("Sell snow")})
        self.control("ideas", "--became", self.tell("Sell sand"), "12")
        now = datetime.now().astimezone()
        for days, left in ((89, 3), (91, 1)):
            with mock.patch.object(ideas, "_now", return_value=now + timedelta(days=days)):
                self.assertEqual(len(self.listed()), left)
            self.assertEqual(len(json.loads(self.path.read_text(encoding="utf-8"))), left)
        self.assertEqual(self.listed(), [("Sell gift cards", None, False)])

    def test_a_broken_file_is_said_and_stays(self):
        name = self.tell("Sell gift cards")
        good = json.loads(self.path.read_text(encoding="utf-8"))[0]
        wrongs = ({"text": ""}, {"text": "x" * 2001}, {"id": 1}, {"repo": None}, {"at": "today"}, {"at": None}, {"ended": ""},
                  {"ended": "2030-01-01T10:00:00"}, {"ended": 3}, {"became": 12}, {"became": "12", "ended": good["at"]})
        for text in ("", '[{"id": "a', "{}", '["Sell"]', *(json.dumps([good | wrong]) for wrong in wrongs)):
            self.path.write_text(text, encoding="utf-8")
            with self.subTest(text[-60:]):
                for call in (lambda: self.tell("Sell snow"), self.listed, lambda: self.api.put_away_idea({"id": name})):
                    with self.assertRaisesRegex(ValueError, "ideas.json cannot be read, and was left as it is"):
                        call()
                for args in ((), ("--became", name, "12")):
                    code, out, err = self.control("ideas", *args)
                    self.assertEqual((code, out, "left as it is" in err), (1, "", True))
                self.assertEqual(self.path.read_text(encoding="utf-8"), text)

    def test_ideas_told_at_once_are_all_kept(self):
        threads = [threading.Thread(target=self.tell, args=(f"Idea {n}",)) for n in range(12)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        self.assertEqual(len(self.listed()), 12)


if __name__ == "__main__":
    unittest.main()
