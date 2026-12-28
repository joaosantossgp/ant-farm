"""Where each open issue stands. GitHub and git are stand-ins, and every name, number and text here is invented."""
import contextlib
import io
import json
import sys
import tempfile
import time
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from unittest import mock

from ant_farm import github, triage
from ant_farm.board import Project

NOW = datetime(2030, 3, 1, 12).astimezone()
LABELS = {"waits": "mine", "ready": "ready", "goal": "epic", "exactly_one": "size:", "priority": "p", "parked": "later"}
WHOLE = "### Outcome\n\nA door.\n\n### How we know it is done\n\n- [ ] It opens\n\n### Files it touches\n\n`shop/door{}.py`"
TITLES = ("Paint the door", "Count every apple", "Sell bread at night", "Move the old lamp", "Write a song", "Feed two cats")


def issue(number: int, *labels: str, title: str | None = None, body: str | None = None, blocked=(), closers=(), under: int = 0, days: int = 1, **more) -> dict:
    """`blocked`: (number, state) of each blocker. `closers`: (number, state) of each pull request, and more of it."""
    lists = {"labels": [{"name": name} for name in labels], "blockedBy": [{"number": other, "state": state} for other, state in blocked],
             "closers": [{"number": pr, "state": state, "isCrossRepository": False, "repository": {"nameWithOwner": "demo/one"}} | dict(*rest)
                         for pr, state, *rest in closers]}
    return {"number": number, "title": title or TITLES[number % len(TITLES)], "state": "OPEN", "stateReason": None,
            "body": WHOLE.format(number) if body is None else body, "createdAt": "2029-01-01T00:00:00Z",
            "updatedAt": (NOW - timedelta(days=days)).isoformat(), "subIssuesSummary": {"total": under},
            **{key: {"totalCount": len(nodes), "nodes": nodes} for key, nodes in lists.items()}} | more


class Triage(unittest.TestCase):
    def look(self, *pages: list[dict], branches=(), local=(), tree=(), gone=(), git: bool = True, **config) -> dict:
        self.asked = []

        def run(command: list[str], *_, **__) -> str:
            self.asked.append(command)
            if command[0] == "git":
                if not git:
                    raise RuntimeError("git exited with 128")
                return "\n".join(local if "for-each-ref" in command else tree if "ls-tree" in command else gone)
            if "graphql" not in command:
                return "\n".join(branches)
            if "name=broken" in command:
                raise RuntimeError("gh timed out")
            return json.dumps([{"data": {"repository": {"nameWithOwner": "demo/one", "defaultBranchRef": {"name": "main"}, "list": {"nodes": page}}}}
                               for page in pages])

        patch = mock.patch.object(github, "run", run)
        patch.start()
        self.addCleanup(patch.stop)
        return triage.triage(Project({"name": "One", "repo": "demo/one", "root": "x", "labels": LABELS} | config), NOW)

    def one(self, node: dict, **more) -> tuple[str, list[str], list[str]]:
        (found,) = self.look([node], **more)["issues"]
        return found["place"], found["reasons"], found["notes"]

    def test_the_first_place_that_fits_wins(self):
        everything = {"labels": ["later", "epic", "mine", "ready"], "title": "Parked: a door", "blocked": [(9, "OPEN")], "body": ""}
        for place, reasons, without in (
                ("done", ["pull request #50, which closes it, was merged"], {"closers": [(51, "OPEN")]}),
                ("running", ["pull request #51, which closes it, is open", "it has the branch feat/1-door"], {"closers": [], "branches": []}),
                ("parked", ["its title says parked", "it has the label later"], {"title": "A door", "labels": ["epic", "mine", "ready"]}),
                ("goal", ["it has the label epic"], {"labels": ["mine", "ready"]}),
                ("waits_person", ["it has the label mine"], {"labels": ["ready"]}),
                ("waits_task", ["#9, which blocks it, is open"], {"blocked": []}),
                ("ready", ["it has the label ready"], {"labels": []}),
                ("lacks", ["its text lacks an outcome", "its text lacks how we know it is done", "its text lacks the files it touches"], {"body": None}),
                ("sort", ["no rule fits: somebody has to read it"], {})):
            with self.subTest(place):
                now = {"closers": [(50, "MERGED"), (51, "OPEN")], "branches": ["main", "feat/1-door"]} | everything
                self.assertEqual(self.one(issue(1, *now.pop("labels"), **{key: now[key] for key in now if key != "branches"}),
                                          branches=now["branches"])[:2], (place, reasons))
                everything |= without

    def test_a_goal_by_the_issues_under_it_and_a_branch_that_is_only_here(self):
        self.assertEqual(self.one(issue(1, "ready", under=2))[:2], ("goal", ["it has other issues under it"]))
        self.assertEqual(self.one(issue(1), local=["fix/1-door"])[:2], ("running", ["it has the branch fix/1-door"]))

    def test_only_what_the_project_accepted_counts(self):
        theirs = {"repository": {"nameWithOwner": "stranger/one"}}
        self.assertEqual(self.one(issue(1, closers=[(5, "OPEN", {"isCrossRepository": True}), (6, "MERGED", theirs), (7, "CLOSED")]))[0], "sort")
        self.assertEqual(self.one(issue(1, closers=[(5, "MERGED", {"isCrossRepository": True})]))[0], "done")
        self.assertIn("it was opened again, so look whether something is left", self.one(issue(1, closers=[(5, "MERGED")], stateReason="REOPENED"))[1])

    def test_a_label_that_the_project_does_not_have_or_the_config_does_not_name(self):
        self.assertEqual(self.one(issue(1, "bug"))[0], "sort")
        self.assertEqual(self.one(issue(1, "later"), labels={key: name for key, name in LABELS.items() if key != "parked"})[0], "sort")

    def test_what_the_text_lacks(self):
        for body, lacks in (
                ("", 3), ("Only an idea", 3),
                (WHOLE.replace("A door.", "_No response_"), ["an outcome"]), (WHOLE.replace("- [ ] It opens", "- [ ] "), ["how we know it is done"]),
                (WHOLE.replace("A door.", "<!-- What is true\n\nwhen it is done -->"), ["an outcome"]),
                (WHOLE.replace("A door.", "<!-- never closed"), 3), (WHOLE.replace("A door.", "It no longer stops at `<!--`."), []),
                (WHOLE.replace("A door.", "It no longer stops at `<!--`.").replace("- [ ] It opens", "<!-- How? -->"), ["how we know it is done"]),
                (WHOLE.replace("A door.", "It stops at `<!--`.\n<!-- never closed"), ["how we know it is done", "the files it touches"]),
                (WHOLE.replace("A door.", "#### In short\n\nA door."), []), (WHOLE.replace("### Outcome", "## OUTCOME: ##"), []),
                ("### What happened, and what should have\nx\n### How to see it again\nx\n### Files it touches, if known\nx", [])):
            with self.subTest(body):
                place, reasons, _ = self.one(issue(1, body=body))
                self.assertEqual((place, len(reasons)) if lacks == 3 else (place, reasons),
                                 ("lacks", 3) if lacks == 3 else ("lacks", [f"its text lacks {part}" for part in lacks]) if lacks
                                 else ("sort", ["no rule fits: somebody has to read it"]))

    def test_the_config_names_its_own_headings(self):
        own = {"outcome_sections": ["Why"], "done_sections": ["Proof"], "file_sections": ["Where"]}
        self.assertEqual(self.one(issue(1, body="## Why\nx\n## Proof\nx\n## Where\nx"), **own)[0], "sort")
        self.assertEqual(self.one(issue(1), **own)[0], "lacks")
        self.assertIn("outcome_sections", self.look([issue(1)], outcome_sections="Why")["error"])

    def test_the_notes_of_one_issue(self):
        self.assertEqual(self.one(issue(1, days=59))[2], [])
        self.assertEqual(self.one(issue(1, days=60))[2], ["no movement for 60 days"])
        self.assertEqual(self.one(issue(1, "mine", blocked=[(8, "CLOSED"), (9, "CLOSED")]))[2], ["it has the label mine, and what blocked it is closed: #8, #9"])
        self.assertEqual(self.one(issue(1, "mine", blocked=[(8, "CLOSED"), (9, "OPEN")]))[2], [])
        self.assertEqual(self.one(issue(1, "ready", body=WHOLE.replace("A door.", ""))), (
            "ready", ["it has the label ready"], ["it is ready, and its text lacks an outcome"]))

    def test_a_file_is_gone_only_when_it_was_there_once(self):
        body = WHOLE.replace("`shop/door{}.py`", "`shop/door.py`, `old/`, `lamp.py`, `shop/new.py` (new)")
        self.assertEqual(self.one(issue(1, body=body), tree=["shop/door.py", "home/lamp.py"], gone=["old/a.py", "shop/door.py", "shop/lamp.py"])[2],
                         ["old/ is no longer in the project"])

    def test_two_issues_that_look_the_same(self):
        found = self.look([issue(1, title="Paint the red door"), issue(2, title="Paint the red doors!"), issue(3, title="Bake bread, part 1"),
                           issue(4, title="Bake bread, part 2"), issue(5, title="Sing", body=WHOLE.format(1))])
        self.assertEqual({one["issue"]: one["notes"] for one in found["issues"]}, {
            1: ["nearly the same title as #2", "the same files as #5"], 2: ["nearly the same title as #1"], 3: [], 4: [], 5: ["the same files as #1"]})

    def test_a_file_in_a_hidden_comment_is_not_named(self):
        body = WHOLE.replace("`shop/door{}.py`", "<!-- for example `shop/door.py` -->")
        for one in self.look([issue(1, body=body), issue(2, body=body)])["issues"]:
            self.assertEqual((one["files"], one["reasons"], one["notes"]), ([], ["its text lacks the files it touches"], []))

    def test_a_text_full_of_comments_that_nothing_closes_is_read_at_once(self):
        for opening in ("<!--", "<!--\nx"):
            with self.subTest(opening):
                body = ("x" + opening * 65536)[:65536]  # the longest text that GitHub accepts
                began = time.perf_counter()
                self.assertEqual(self.one(issue(1, body=body))[0], "lacks")
                self.assertLess(time.perf_counter() - began, 1)

    def test_every_page_is_read_and_what_was_cut_is_said(self):
        long = issue(3, "ready")
        long["blockedBy"]["totalCount"] = 51
        found = self.look([issue(1), issue(2, "ready")], [long])
        self.assertEqual((found["counts"], found["cut"]), (dict.fromkeys(triage.PLACES, 0) | {"ready": 2, "sort": 1}, ["the blockers of #3"]))
        self.assertIn("Not read to the end: the blockers of #3", triage.table(found))
        self.assertTrue(all("--paginate" in command for command in self.asked if command[0] == "gh"))

    def test_without_the_local_git_the_rest_is_there(self):
        found = self.look([issue(1)], git=False)
        self.assertEqual((found["issues"][0]["place"], found["unread"]), ("sort", "git exited with 128"))
        self.assertIn("The local git was not read", triage.table(found))

    def test_nothing_is_written_in_github(self):
        self.look([issue(1)])
        for command in self.asked:
            self.assertIn(command[1:3] if command[0] == "gh" else command[0], (["api", "graphql"], ["api", "--paginate"], "git"))
            self.assertFalse({"-X", "--method", "--input"} & set(command))
            self.assertNotIn("mutation", " ".join(command))

    def test_the_command_goes_on_after_a_project_that_cannot_be_read(self):
        self.look([issue(1, "ready", title="Paint \x1b[31mit")])
        with tempfile.TemporaryDirectory() as folder:
            config = Path(folder) / "demo.local.json"
            config.write_text(json.dumps({"projects": [{"name": name, "repo": f"demo/{name}", "root": folder, "labels": LABELS}
                                                       for name in ("broken", "one")]}), encoding="utf-8")

            def said(*more: str, code: int = 0) -> str:
                out = io.TextIOWrapper(io.BytesIO(), encoding="utf-8")
                with mock.patch.object(sys, "argv", ["triage", "--config", str(config), *more]), contextlib.redirect_stdout(out), \
                        contextlib.redirect_stderr(io.TextIOWrapper(io.BytesIO(), encoding="utf-8")):
                    self.assertEqual(triage.main(), code)
                out.flush()
                return out.buffer.getvalue().decode("utf-8")

            text = said()
            self.assertIn("broken: it could not be read: gh timed out", text)
            self.assertIn("one: 1 open", text)
            self.assertIn("#1 ready: Paint  [31mit", said("--project", "one"))
            self.assertNotIn("broken", said("--project", "one"))
            said("--project", "none", code=1)
            broken, one = json.loads(said("--json"))["projects"]
            self.assertEqual((broken["counts"], broken["issues"], one["counts"]["ready"], one["issues"][0]["place"]), (None, None, 1, "ready"))
            self.assertEqual([path.name for path in Path(folder).iterdir()], [config.name])


if __name__ == "__main__":
    unittest.main()
