"""What the window takes from an answer of GitHub: published, checks, branches, and what was not read. Every answer is written here and
invented; nothing goes on the network. Comments and forks: `test_acts.py`. The whole lists and the text: `test_tasks.py`."""
import json
import re
import subprocess
import unittest
from collections.abc import Iterator
from datetime import datetime
from unittest import mock

from ant_farm import github

PROJECT = {"repo": "demo/doors", "root": "x", "labels": {"waits": "mine", "ready": "ready", "goal": "epic"}}  # without a driver: GitHub is asked for what was merged too
HEAD, OLD = "a1" * 20, "b2" * 20
SINCE = {"timelineItems": {"nodes": [{"createdAt": "2030-01-01T10:00:00Z", "label": {"name": "mine"}}]}}


def issue(number: int, **blockers: str) -> dict:
    """`blockers`: the state of each task it waits on, as `n3="CLOSED"`."""
    return {"number": number, "title": f"Paint door {number}", "state": "OPEN", "body": "", "labels": {"nodes": [{"name": "ready"}]},
            "blockedBy": {"nodes": [{"number": int(name[1:]), "state": state} for name, state in blockers.items()]}}


def release(tag: str, draft: bool = False, commit: str | None = OLD) -> dict:
    return {"tagName": tag, "isDraft": draft, "isPrerelease": False, "tagCommit": commit and {"oid": commit}}


def listed(*nodes: dict, total: int | None = None) -> dict:
    return {"totalCount": len(nodes) if total is None else total, "nodes": list(nodes)}


def pr(number: int, state: str = "OPEN", **more) -> dict:
    return {"number": number, "state": state, "mergedAt": None, "baseRefName": "main", "headRefOid": HEAD, "mergeCommit": None} | more


def page(**more) -> dict:
    return {"defaultBranchRef": {"name": "main", "target": {"oid": HEAD}}, "waiting": listed(), "ready": listed(), "opened": listed(),
            "milestones": listed(), "open": listed(), "refs": listed(), "releases": {"nodes": []}, "merged": {"nodes": []}} | more


def lacking(part, at: str = "") -> Iterator[tuple[str, dict]]:
    """The answer again and again, each time without another one of its parts, and the name of that part."""
    for key, inside in part.items() if isinstance(part, dict) else enumerate(part) if isinstance(part, list) else ():
        if isinstance(part, dict):
            yield f"{at}{key}", {other: value for other, value in part.items() if other != key}
        for name, less in lacking(inside, f"{at}{key}."):
            copy = part.copy()
            copy[key] = less
            yield name, copy


class Answers(unittest.TestCase):
    def ask(self, what, answer: dict, *args, after: str = "", local: str = "") -> dict:
        """`after`: the commits that came after the release. `local`: the branches on this computer."""
        self.asked = []

        def run(command: list[str]) -> str:
            self.asked.append(command)
            return local if command[0] == "git" else json.dumps({"data": {"repository": answer}}) if command[2] == "graphql" else after

        with mock.patch.object(github, "run", run):
            return what(PROJECT, *args)

    def silent(self, what, answer: dict, *args) -> set[str]:
        """The parts that can be missing with nothing raised."""
        self.ask(what, answer, *args)  # whole, it is read
        found = set()
        for name, less in lacking(answer):
            try:
                self.ask(what, less, *args)
            except (KeyError, TypeError):
                continue
            found.add(name)
        return found


class Look(Answers):
    def answer(self, state: str | None, commit: str = HEAD) -> dict:
        closer = {"state": "MERGED", "repository": {"nameWithOwner": "demo/doors"}}
        return {"nameWithOwner": "demo/doors", "issue": issue(7, n3="OPEN") | SINCE | {"state": "CLOSED", "closers": {"nodes": [closer]},
                "comments": {"nodes": [{"createdAt": "2030-01-08T10:00:00Z", "lastEditedAt": None, "authorAssociation": "OWNER", "author": None, "body": "Which door?"}]}},
                "pr": {"title": "Doors are blue", "state": "OPEN", "isCrossRepository": False, "headRefOid": HEAD,
                       "commits": {"nodes": [{"commit": {"oid": commit, "statusCheckRollup": state and {"state": state}}}]}}}

    def test_each_state_of_the_checks_and_never_the_one_of_an_older_commit(self):
        for state, says in (("SUCCESS", "green"), ("FAILURE", "failed"), ("ERROR", "failed"), ("PENDING", "pending"), ("EXPECTED", "pending"),
                            ("A_NEW_ONE", "pending"), (None, "none")):
            with self.subTest(state):
                self.assertEqual(self.ask(github.look, self.answer(state), 7, 101)["pr"]["checks"], says)
                old = self.ask(github.look, self.answer(state, OLD), 7, 101)["pr"]
                self.assertEqual((old["checks"], old["commit"]), ("pending", HEAD))

    def test_an_answer_that_lacks_a_part_raises(self):
        label = "issue.timelineItems.nodes.0.label"  # without it, since when it waits is not known
        self.assertLessEqual(self.silent(github.look, self.answer("SUCCESS"), 7, 101), {"issue.body", label, f"{label}.name"})  # it does not use the body


class Changed(unittest.TestCase):
    def page(self, *files: tuple, rollup: dict | None = None, head: str = HEAD) -> dict:
        nodes = [{"path": path, "additions": added, "deletions": removed} for path, added, removed in files]
        return {"data": {"repository": {"pr": {"headRefOid": head, "files": {"pageInfo": {"hasNextPage": False, "endCursor": None}, "nodes": nodes}}, "commit": {"statusCheckRollup": rollup}}}}

    def change(self, *pages: dict) -> dict:
        with mock.patch.object(github, "run", return_value=json.dumps(pages)) as run:
            found = github.change(PROJECT, 101, HEAD)
        self.assertIn(f"commit={HEAD}", run.call_args.args[0])
        return found

    def rollup(self, *nodes: dict, total: int | None = None, state: str = "SUCCESS") -> dict:
        return {"state": state, "contexts": listed(*nodes, total=total)}

    def test_the_lines_of_every_page_and_only_of_the_commit_on_screen(self):
        pages = self.page(("a.py", 3, 2), ("b.png", 0, 0)), self.page(("c.py", 1, 0))
        self.assertEqual(self.change(*pages)["lines"], {"a.py": 5, "b.png": 0, "c.py": 1})
        self.assertIsNone(self.change(pages[0], self.page(("c.py", 1, 0), head=OLD))["lines"])  # somebody pushed meanwhile

    def test_failed_running_skipped_and_nobody_recorded_are_not_the_same(self):
        for given, says in (("SUCCESS", "green"), ("FAILURE", "failed"), ("TIMED_OUT", "failed"), ("CANCELLED", "failed"), ("SKIPPED", "skipped"), ("NEUTRAL", "skipped"),
                            (None, "pending"), ("A_NEW_ONE", "pending")):
            with self.subTest(given):
                self.assertEqual(self.change(self.page(rollup=self.rollup({"name": "tests", "conclusion": given})))["checks"], [{"name": "tests", "state": says}])
        old = [{"name": "one", "state": "ERROR"}, {"name": "two", "state": "EXPECTED"}, {"name": "three", "state": "SUCCESS"}]  # of a status, as older services write it
        self.assertEqual([one["state"] for one in self.change(self.page(rollup=self.rollup(*old)))["checks"]], ["failed", "pending", "green"])
        self.assertEqual(self.change(self.page())["checks"], [])

    def test_a_run_that_a_newer_one_replaced_does_not_count(self):
        def ran(conclusion: str | None, minute: int | None, workflow: int = 1, event: str = "pull_request") -> dict:
            return {"name": "tests", "conclusion": conclusion, "startedAt": minute and f"2030-01-09T10:0{minute}:00Z",
                    "checkSuite": {"app": {"databaseId": 1}, "workflowRun": {"event": event, "workflow": {"databaseId": workflow}}}}

        states = lambda *nodes: [one["state"] for one in self.change(self.page(rollup=self.rollup(*nodes)))["checks"]]
        old, new = ran("CANCELLED", 1), ran("SUCCESS", 2)
        self.assertEqual((states(old, new), states(new, old)), (["green"], ["green"]))
        self.assertEqual(states(ran(None, None), new), ["pending"])  # it did not start yet
        self.assertEqual(states(old, ran("SUCCESS", 2, workflow=2), ran("SUCCESS", 3, event="push")), ["failed", "green", "green"])  # others of the same name

    def test_a_check_that_was_not_read_does_not_look_like_one_that_passed(self):
        found = self.change(self.page(rollup=self.rollup({"name": "tests", "conclusion": "SUCCESS"}, total=4, state="FAILURE")))
        self.assertEqual(found["checks"][1:], [{"name": "+3", "state": "failed"}])

    def test_an_answer_without_the_commit_raises(self):
        page = self.page(("a.py", 3, 2))
        page["data"]["repository"]["commit"] = None
        self.assertRaises(TypeError, self.change, page)


class Called(unittest.TestCase):
    def test_the_name_and_the_sentence_of_an_issue(self):
        whole, part = ("Porta azul", "Você vê a porta de longe."), "### Em português\n\nPorta azul\nVocê vê a porta de longe.\n"
        for name, text, found in (
                ("both", f"### Outcome\n\nIt is blue.\n\n{part}\n### Files\n\nx", whole), ("a line between", part.replace("azul\n", "azul\r\n\r\n"), whole),
                ("another level, and closed", part.replace("### Em português", "## em Português ##"), whole), ("more lines", f"{part}And more.", whole),
                ("only the name", "### Em português\n\nPorta azul\n\n### Files\n\nx", ("Porta azul", None)),
                ("no section", "### Outcome\n\nIt is blue.", (None, None)), ("no text", "", (None, None)),
                ("empty", "### Em português\n\n### Files\n\nx", (None, None)), ("a form left empty", "### Em português\n\n_No response_\n", (None, None)),
                ("a hint that GitHub hides", part.replace("\n\n", "\n\n<!-- the name -->\n\n"), whole), ("hidden whole", f"<!--\n{part}-->", (None, None)),
                ("in a block", f"```\n{part}```\n", (None, None)), ("in a longer block", f"~~~~\n~~~\n{part}~~~~\n", (None, None)),
                ("indented", "\n".join(f"    {line}" for line in part.splitlines()), (None, None)),
                ("a block, and then the true one", f"```md\n### Em português\n\nExemplo\n```\n\n{part}", whole),
                ("another heading that begins so", "### Em português, para decidir\n\nx", (None, None)),
                ("data", "### Em português\n\n<b>Porta</b>", ("<b>Porta</b>", None))):
            with self.subTest(name):
                self.assertEqual(github.called(text), found)


class Fetch(Answers):
    def fetch(self, answer: dict, issues=(), **more) -> dict:
        return self.ask(github.fetch, answer, set(issues), set(), **more)

    def test_the_release_that_counts_is_the_newest_with_a_commit_that_is_no_draft(self):
        releases = {"nodes": [release("v4", draft=True), release("v3", commit=None), release("v2"), release("v1")]}
        found = self.fetch(page(releases=releases), after=f"{HEAD}\n{OLD}\n")
        self.assertEqual((found["release"], found["unreleased"]), ({"tag": "v2", "pre": False}, {HEAD, OLD}))
        self.assertIn("repos/demo/doors/compare/v2...main?per_page=100", self.asked[1])
        self.assertEqual(self.fetch(page(releases=releases))["unreleased"], set())  # nothing came after it: all is published

    def test_without_a_release_nothing_is_said_of_what_is_published(self):
        for nodes in ([], [release("v2", draft=True)], [release("v1", commit=None)], [release("v2", draft=True), release("v1", commit=None)]):
            with self.subTest(nodes):
                found = self.fetch(page(releases={"nodes": nodes}))
                self.assertEqual((found["release"], found["unreleased"]), (None, None))

    def test_only_a_list_with_more_than_what_was_read_is_cut(self):
        lists, fronts = ("waiting", "ready", "open", "refs"), ("opened", "milestones")
        for over in ((), *((one,) for one in (*lists, *fronts)), ("ready", "refs"), (*lists, *fronts)):
            with self.subTest(over):
                found = self.fetch(page(**{one: listed(total=101 if one in over else 100) for one in (*lists, *fronts)}))
                # What only the fronts need whole is apart: `cut` says that the queue may lack something, and an act believes it.
                self.assertEqual((found["cut"], found["fronts_cut"]), ([one for one in lists if one in over], [one for one in fronts if one in over]))
        milestone = {"number": 1, "title": "Front 1", "description": "", "open": {"totalCount": 0}, "done": listed(total=101), "goals": {"nodes": []}}
        found = self.fetch(page(milestones=listed(milestone)))
        self.assertEqual((found["cut"], found["fronts_cut"], found["milestones"][0]["cut"]), ([], [], True))

    def test_the_branch_of_a_task_is_found_by_its_whole_number(self):
        others = ("main", "12-door", "feat/door-3", "v1.2")
        found = self.fetch(page(refs=listed(*({"name": name} for name in ("feat/12-door", *others)))), local="\n".join(("fix/7-lock", *others)) + "\n")
        self.assertEqual(found["branches"], {12: "feat/12-door", 7: "fix/7-lock"})

    def test_a_task_that_waits_on_a_closed_one_is_not_blocked(self):
        free, held = issue(5, n3="CLOSED"), issue(6, n3="CLOSED", n4="OPEN")
        waiting = listed(*(task | SINCE | {"comments": {"nodes": []}} for task in (free, held)))
        found = self.fetch(page(waiting=waiting, ready=listed(free, held), i5=free, i6=held), [5, 6])
        for tasks in (found["waiting"], found["ready"], found["issues"].values()):
            self.assertEqual({task["issue"]: task["blocked"] for task in tasks}, {5: [], 6: [4]})

    def test_the_name_of_a_delivery_comes_from_the_issue_that_its_pull_request_closes(self):
        body = "### Em português\n\nPorta azul"
        closes = lambda number, *numbers: pr(number, closingIssuesReferences={"nodes": [{"number": one, "body": body} for one in numbers]})
        found = self.ask(github.fetch, page(p101=closes(101, 3, 5), p102=closes(102, 9), p103=pr(103), ready=listed(issue(7) | {"body": body})), set(), {101, 102, 103}, set(), {101: 5, 102: 6})
        self.assertEqual(found["names"], {5: "Porta azul", 6: None, 7: "Porta azul"})  # 9 is not the one that the driver noted
        self.assertEqual(" ".join(self.asked[0]).count("{ ...pull ...closes }"), 2)  # and only of the two that were asked for

    def test_a_long_ledger_is_asked_in_parts_that_windows_takes(self):
        prs, last = set(range(100001, 101001)), dict.fromkeys(range(100901, 101001), 5)
        whole = page(i5=issue(5), **{f"p{number}": pr(number, title="", body="", isCrossRepository=False, closingIssuesReferences={"nodes": []}) for number in prs})
        for held, unnamed in ((set(), last), (prs, dict.fromkeys(prs, 5)), (set(), {})):  # as `Project` asks, the longest there can be, and with no name
            with self.subTest(held=len(held), unnamed=len(unnamed)):
                self.assertEqual(self.ask(github.fetch, whole, {5}, prs, held, unnamed)["prs"].keys(), prs)
                self.assertLess(max(len(subprocess.list2cmdline(command)) for command in self.asked), 32_767)
                commands = [command for command in self.asked if "graphql" in command]
                questions = [next(part for part in command if part.startswith("query=")) for command in commands]
                self.assertEqual(sorted(re.findall(r"\bp(\d+): pullRequest", " ".join(questions))), sorted(map(str, prs)))  # each one once
                for question, command in zip(questions, commands):
                    self.assertEqual(set(re.findall(r"\.\.\.(\w+)", question)), set(re.findall(r"fragment (\w+)", question)))  # GitHub refuses one not used
                    for name in ("waits", "ready", "goal"):
                        self.assertEqual(f"${name}:" in question, any(part.startswith(f"{name}[]=") for part in command))

    def unnoticed(self) -> set[str]:
        """What `fetch` does not miss, in an answer with one of each thing it asks for."""
        said = {"createdAt": "2030-01-01T10:00:00Z", "lastEditedAt": None, "body": "Blue", "authorAssociation": "OWNER", "author": {"login": "ana"}}
        closes = {"number": 101, "isCrossRepository": False, "headRefOid": HEAD, "closingIssuesReferences": {"nodes": [{"number": 5}]}}
        pull = pr(101, "MERGED", mergedAt="2030-01-01T10:00:00Z", mergeCommit={"oid": OLD}, title="Blue doors", body="All blue", isCrossRepository=False)
        merged = {"number": 90, "title": "Red doors", "mergedAt": "2030-01-01T10:00:00Z", "headRefOid": OLD}
        task = issue(5, n4="OPEN")
        opened = task | {"updatedAt": "2030-01-01T10:00:00Z", "subIssuesSummary": {"total": 0}, "milestone": {"number": 1, "state": "OPEN"}}
        milestone = {"number": 1, "title": "Front 1", "description": "### Em português\n\nFrente 1\nUma frase.", "open": {"totalCount": 1},
                     "done": listed({"number": 3, "stateReason": "COMPLETED", "closedAt": "2030-01-01T10:00:00Z", "subIssuesSummary": {"total": 0}}),
                     "goals": {"nodes": [{"number": 4}]}}
        whole = page(waiting=listed(task | SINCE | {"comments": {"nodes": [said]}}), ready=listed(task), opened=listed(opened),
                     milestones=listed(milestone), open=listed(closes), refs=listed({"name": "feat/5-door"}),
                     releases={"nodes": [release("v1")]}, merged={"nodes": [merged]}, i5=task, p101=pull)
        return self.silent(github.fetch, whole, {5}, {101}, {101})

    def test_an_answer_that_lacks_a_part_raises(self):
        first = "waiting.nodes.0."
        not_known = {f"{first}comments.nodes.0.author.login", f"{first}timelineItems.nodes.0.label", f"{first}timelineItems.nodes.0.label.name",
                     "releases.nodes.0.tagCommit.oid"}  # who wrote, since when, which version: said as not known
        self.assertLessEqual(self.unnoticed(), not_known)
        for nothing in (None, {}):
            with self.subTest(nothing), self.assertRaises((KeyError, TypeError)):
                self.fetch(nothing)

    def test_an_answer_that_lacks_what_was_merged_raises(self):
        self.assertNotIn("merged", self.unnoticed())
        less = {key: value for key, value in page().items() if key != "merged"}
        with mock.patch.object(github, "run", lambda command: "" if command[0] == "git" else json.dumps({"data": {"repository": less}})):
            self.assertEqual(github.fetch(PROJECT | {"records": "logs"}, set(), set())["merged"], [])  # with a driver, its ledger says it

    def test_a_pull_request_that_lacks_a_part_raises(self):
        self.assertEqual({name for name in self.unnoticed() if name.startswith("p101.")}, set())

    def test_a_question_edited_after_the_answer_shows_as_a_new_question(self):
        label = {"timelineItems": {"nodes": [{"createdAt": "2030-01-02T10:00:00Z", "label": {"name": "mine"}}]}}
        comment = lambda at, text, edited=None: {"createdAt": at, "lastEditedAt": edited, "authorAssociation": "OWNER", "author": {"login": "ana"}, "body": text}
        answer = comment("2030-01-01T11:00:00Z", f"{github.OURS}a -->\nBlue")
        for edited, shown in ((None, False), ("2030-01-01T10:30:00Z", False), ("2030-01-01T11:00:00Z", False),
                              ("2030-01-02T09:00:00Z", True), ("2030-01-02T11:00:00Z", True)):
            task = issue(5) | label | {"comments": {"nodes": [comment("2030-01-01T10:00:00Z", "Which wall?", edited), answer]}}
            with self.subTest(edited):
                waiting, = self.fetch(page(waiting=listed(task)))["waiting"]
                looked = self.ask(github.look, {"nameWithOwner": "demo/doors", "issue": task | {"closers": {"nodes": []}}}, 5)
                if shown:
                    self.assertEqual((waiting["comment"]["text"], waiting["comment"]["at"], waiting["version"]),
                                     ("Which wall?", datetime.fromisoformat(edited), looked["version"]))
                    self.assertIsNotNone(looked["version"])
                else:
                    self.assertEqual((waiting["comment"], waiting["version"], looked["version"]), (None, None, None))
        # Edited after an answer, then answered again before the label returned: counts as answered.
        again = {"timelineItems": {"nodes": [{"createdAt": "2030-01-03T10:00:00Z", "label": {"name": "mine"}}]}}
        answered = issue(5) | again | {"comments": {"nodes": [comment("2030-01-01T10:00:00Z", "Which wall?", "2030-01-02T09:00:00Z"),
                                                              answer, comment("2030-01-02T12:00:00Z", f"{github.OURS}b -->\nRed")]}}
        self.assertIsNone(self.fetch(page(waiting=listed(answered)))["waiting"][0]["comment"])
        # Edited after a request to explain better: no longer waits for a better request.
        explained = issue(5) | label | {"comments": {"nodes": [comment("2030-01-01T10:00:00Z", "Which wall?", "2030-01-01T12:00:00Z"),
                                                               comment("2030-01-01T11:00:00Z", f"{github.OURS}a -->\n{github.asking.EXPLAIN}")]}}
        found, = self.fetch(page(waiting=listed(explained)))["waiting"]
        self.assertEqual((found["comment"]["text"], found["explained"]), ("Which wall?", None))
        self.assertIn("lastEditedAt", " ".join(self.asked[0]))
        self.ask(github.look, {"nameWithOwner": "demo/doors", "issue": answered | {"closers": {"nodes": []}}}, 5)
        self.assertIn("lastEditedAt", " ".join(self.asked[0]))

    def test_an_edit_that_asks_nothing_new_neither_hides_a_question_nor_brings_one_back(self):
        def comment(at: str, text: str, edited: str | None = None) -> dict:
            day = lambda when: when and f"2030-01-0{when}:00Z"
            return {"createdAt": day(at), "lastEditedAt": day(edited), "authorAssociation": "OWNER", "author": None, "body": text}

        blue, wall, roof = f"{github.OURS}a -->\nBlue", "Which wall?", "Which roof?"
        better = f"{github.OURS}b -->\n{github.asking.EXPLAIN}"
        for name, label, shown, *comments in (
                ("the answer edited after a new question", "1T13:00", roof, ("1T10:00", wall), ("1T11:00", blue, "1T12:30"), ("1T12:00", roof)),
                ("the answer edited after the label came back", "2T10:00", None, ("1T10:00", wall), ("1T11:00", blue, "3T10:00")),
                ("an older comment edited while the question waits", "1T09:00", wall, ("1T10:00", "Half done", "1T12:00"), ("1T11:00", wall)),
                ("the same, after the wish for a better request", "1T09:00", wall, ("1T10:00", "Half done", "1T13:00"), ("1T11:00", wall), ("1T12:00", better)),
                ("an older comment edited after the answer", "2T10:00", roof, ("1T09:00", roof, "1T12:00"), ("1T10:00", wall), ("1T11:00", blue)),
                ("edited and answered again, with the label still on", "2T10:00", wall, ("1T10:00", wall, "2T09:00"), ("1T11:00", blue), ("2T11:00", blue))):
            with self.subTest(name):
                found = github._comments({"comments": {"nodes": [comment(*one) for one in comments]}}, datetime.fromisoformat(f"2030-01-0{label}:00Z"))
                self.assertEqual(found["comment"] and found["comment"]["text"], shown)
                self.assertEqual(found["explained"] is not None, comments[-1][1] == better)


if __name__ == "__main__":
    unittest.main()
