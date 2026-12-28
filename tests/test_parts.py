"""The parts of a project, what was delivered in each and the part of a task. Every name, number and time here is invented."""
import json
import subprocess
import time
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from unittest import mock

from ant_farm import __main__ as window
from ant_farm import github, parts, records, standard
from ant_farm.board import Project
from test_land import misfits
from test_records import LOG, Demo, ledger_line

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


NOW = datetime(2030, 1, 8, 12).astimezone()
SHOP = [{"name": "Baskets", "paths": ["shop/basket", "shop/pages/Basket"]}, {"name": "Shop", "paths": ["shop/"]}, {"name": "Tools", "paths": ["tools/"]}]
FIND = parts.finder({path: part["name"] for part in SHOP for path in part["paths"]})


class Rules(unittest.TestCase):
    def test_the_longest_path_that_fits_wins(self):
        for path, part in (("shop/basket/sum.py", "Baskets"), ("shop/pages/BasketList.tsx", "Baskets"), ("shop/pages/Search.tsx", "Shop"), ("shop", "Shop"),
                           ("tools-old/x.py", None), ("package.json", None)):
            self.assertEqual(FIND(path), part, path)

    def test_most_files_win_and_a_tie_is_nobody(self):
        self.assertEqual(parts.most(["shop/a.py", "shop/b.py", "tools/c.py", "package.json"], FIND), "Shop")
        self.assertIsNone(parts.most(["shop/a.py", "tools/c.py"], FIND))
        self.assertIsNone(parts.most(["package.json"], FIND))
        self.assertIsNone(parts.most([], FIND))

    def test_tests_and_documents_count_only_when_there_is_nothing_else(self):
        beside = ["tools/tests/test_a.py", "tools/README.md", "tools/a.test.ts", "tools/conftest.py", "tools/__tests__/b.tsx"]
        self.assertEqual(parts.most(["shop/a.py", *beside], FIND), "Shop")
        self.assertEqual(parts.most(beside, FIND), "Tools")
        self.assertIsNone(parts.most(["package.json", *beside], FIND))
        self.assertEqual(parts.voting(["shop/latest.py", "shop/contest.ts", "shop/doctor/x.py"]), ["shop/latest.py", "shop/contest.ts", "shop/doctor/x.py"])

    def test_the_files_an_issue_names_are_those_of_its_section(self):
        text = """### Outcome
`shop/not_this.py` is wrong.

### Files it touches

- `shop\\basket\\sum.py` (new), `tools/*`, `./shop/a.py`, `run_all`, and tools/b.py.
- the words and their order

## How we know
`shop/nor_this.py`"""
        self.assertEqual(github.named(text), ["shop/basket/sum.py", "tools/", "shop/a.py", "tools/b.py"])
        self.assertEqual(github.named(text, ["how we KNOW"]), ["shop/nor_this.py"])
        self.assertEqual(github.named("nothing"), [])

    def test_the_folders_where_the_work_lands_are_the_parts(self):
        work = [["app/web/src/screens/a.tsx", "app/web/tests/a.test.tsx"], ["app/web/src/data/b.ts"], ["app/web/src/screens/c.tsx", "docs/c.md"], ["server/x.py"],
                ["server/y.py", "server/tests/test_y.py"], ["old/gone.py"], [".github/check.yml"], ["docs/only.md"]] * 4
        tree = ["app/web/src/screens/a.tsx", "app/web/src/data/b.ts", "app/web/tests/a.test.tsx", "server/x.py", "server/tests/test_y.py", "docs/only.md", ".github/check.yml", "rare/z.py"]
        found = parts.from_folders(work, tree)
        self.assertEqual(found, ["app/web/src/data", "app/web/src/screens", "docs", "server"])
        for more in range(1, 5):  # the newest do not count yet
            self.assertEqual(parts.from_folders(work + [["rare/z.py"]] * more, tree), found)
        self.assertIn("rare", parts.from_folders(work + [["rare/z.py"]] * 9, tree))
        self.assertEqual(parts.from_folders([["a.py"]], ["a.py"]), [])
        self.assertEqual(parts.from_folders([], []), [])

    def test_there_are_never_more_than_twelve(self):
        tree = [f"top{n}/in{m}/x.py" for n in range(4) for m in range(5)]
        self.assertEqual(parts.from_folders([[path] for path in tree] * 4, tree), ["top0", "top1", "top2", "top3"])
        wide = [f"top{n}/x.py" for n in range(20)]
        self.assertEqual(len(parts.from_folders([[path] for path in wide] * 4, wide)), 12)

    def test_a_wrong_list_in_the_config_is_said(self):
        self.assertIsNone(parts.wrong({}))
        self.assertIsNone(parts.wrong({"parts": SHOP, "file_sections": ["Files"]}))
        for given, said in (([], "is empty"), ({}, "must be a list"), ([{"name": "A"}], "a name and its paths"), ([{"name": "A", "paths": []}], "a name and its paths"),
                            ([{"name": " ", "paths": ["a"]}], "a name"), ([{"name": "A", "paths": "a/"}], "a name"), ([{"name": "A", "paths": ["a"], "id": 1}], "a name"),
                            ([{"name": "A", "paths": ["a"]}, {"name": "A", "paths": ["b"]}], "two parts are called A"),
                            ([{"name": "A", "paths": ["a"]}, {"name": "B", "paths": ["a"]}], "two parts have the path a"),
                            ([{"name": "A", "paths": ["a\\b"]}], "between its folders"), ([{"name": "A", "paths": ["/a"]}], "between its folders")):
            self.assertIn(said, parts.wrong({"parts": given}) or "", given)
        self.assertIn("file_sections", parts.wrong({"file_sections": "Files"}))


class Built(unittest.TestCase):
    """How much of the building is done. In LOG the author, stage 4, works 10 minutes and then again, to correct."""

    def built(self, text: str, minutes: float = 0, usual: float | None = 20, **more) -> float | None:
        lines = records.parse_log(text)
        return records.built(lines, lines[-1]["at"] + timedelta(minutes=minutes), {4}, usual, **more)

    def test_it_goes_with_the_time_and_is_whole_only_when_the_building_ended(self):
        start = "".join(LOG.splitlines(keepends=True)[:4])
        self.assertEqual([self.built(start, minutes) for minutes in (0, 5, 10, 19, 500)], [0, 0.25, 0.5, 0.95, 0.95])
        self.assertIsNone(self.built(start, 5, usual=None))
        self.assertIsNone(records.built(records.parse_log(start), None, set(), 20))  # the config does not say which stage builds
        ended = "".join(LOG.splitlines(keepends=True)[:-2])
        self.assertEqual((self.built(ended), self.built(ended, usual=None)), (1, 1))
        self.assertEqual(self.built(LOG), 0.95)  # it is corrected
        self.assertEqual(records.built(records.parse_log(ended), None, {4}, 20, stopped_at=4), 0.95)  # its driver says that it stopped in it

    def test_before_it_there_is_nothing(self):
        self.assertEqual(self.built("10:00:00 --- 2030-01-01, issue #7\n10:00:01 stage 1 started: Check\n", 5, usual=None), 0)

    def test_the_time_between_two_starts_is_out(self):
        text = "10:00:00 --- 2030-01-01, issue #7\n10:00:00 stage 4 started: Build\n10:05:00 stopped\n"
        self.assertEqual(records.log_minutes(text + text.replace("10:0", "15:0"))[1], {4: 10})


class Repository(Demo):
    """A project with a git of its own. Its `origin` is only a name there: nothing is fetched."""

    def setUp(self):
        super().setUp()
        self.git("init", "-q", "-b", "main")
        self.git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main")
        self.at = NOW - timedelta(days=30)
        self.commit("First files", "shop/a.py", "tools/a.py", "shop/basket/a.py", start=None)

    def git(self, *command: str, said: str = "") -> str:
        return subprocess.run(["git", "-C", str(self.root), *command], input=said.encode(), check=True, capture_output=True,
                              creationflags=subprocess.CREATE_NO_WINDOW).stdout.decode().strip()

    def commit(self, title: str, *files: str, branch: str = "main", start: str | None = "main", merges: str | None = None, fetched: bool = True) -> None:
        """One commit on `branch`, after `start`, that writes `files`. No file is on the disk: nothing here looks at one. `fetched`: the main branch
        of origin gets there too."""
        text = lambda said: f"data {len(said)}\n{said}\n"
        self.git("fast-import", "--quiet", "--force", said="".join([
            f"commit refs/heads/{branch}\ncommitter Demo <demo@demo.test> {int(self.at.timestamp())} +0000\n", text(title),
            f"from refs/heads/{start}^0\n" if start else "", f"merge refs/heads/{merges}^0\n" if merges else "",
            *(f"M 100644 inline {name}\n{text(title)}" for name in files),
            "reset refs/remotes/origin/main\nfrom refs/heads/main\n" if fetched else ""]))

    def branch(self, name: str, *files: str) -> str:
        self.commit(f"Work of {name}", *files, branch=name, fetched=False)
        return self.git("rev-parse", name)

    def merge(self, number: int, name: str, *files: str) -> None:
        self.commit(f"Merge pull request #{number} from demo/{name}", *files, merges=name)

    def look(self, project: Project | None = None) -> list[str]:
        """What git was asked while the project was looked at."""
        project, asked, real = project or self.project, [], github.run

        def run(command, *more, **place):
            asked.append(" ".join(command[5:]))
            return real(command, *more, **place)

        with mock.patch.object(github, "run", run):
            project.look_at_parts()
            until = time.monotonic() + 30
            while project.parts.reading and time.monotonic() < until:
                time.sleep(0.005)
        self.assertFalse(project.parts.reading)
        return asked

    def shop(self, **more) -> Project:
        self.project = Project(self.project.config | {"parts": SHOP} | more)
        return self.project

    def answer(self, now: datetime = NOW) -> dict:
        answer = json.loads(json.dumps(self.project.parts.answer(now, [], {})))
        self.assertEqual(wrong(answer), [])
        return answer

    def counts(self) -> dict:
        return {part["name"]: (part["size"], part["delivered"], part["recent"]) for part in self.answer()["list"]}


class History(Repository):
    def test_each_merged_pull_request_is_a_grain_where_most_of_its_files_are(self):
        self.shop()
        files = "shop/basket/sum.py", "shop/basket/b.py", "shop/a.py", "docs/a.md", "docs/b.md", "docs/c.md"
        self.branch("feat/1-sum", *files)
        self.merge(11, "feat/1-sum", *files)
        self.at = NOW - timedelta(days=2)
        self.commit("Search by name (#5) (#12)", "shop/search.py")
        self.commit("Both of them (#13)", "shop/search.py", "tools/a.py")
        self.commit("By hand, and of no pull request (#5) yet", "tools/b.py")
        before = self.answer()
        self.assertEqual((before["list"], before["lost"]), ([{"id": name, "name": name, "size": None, "delivered": None, "recent": None} for name in ("Baskets", "Shop", "Tools")], None))
        self.look()
        self.assertEqual(self.counts(), {"Baskets": (3, 1, 0), "Shop": (2, 1, 1), "Tools": (2, 0, 0)})
        self.assertEqual(self.answer()["lost"], {"delivered": 1, "recent": 1})
        self.assertEqual(self.answer(NOW + timedelta(days=30))["lost"], {"delivered": 1, "recent": 0})

    def test_it_is_read_once_and_then_only_goes_on(self):
        self.shop()
        self.commit("One (#11)", "tools/b.py")
        first = self.git("rev-parse", "main")
        self.assertIn(first, next(command for command in self.look() if command.startswith("log")))
        self.assertEqual(self.look(), [])
        self.commit("Two (#12)", "tools/c.py")
        self.assertIn(f"{first}..{self.git('rev-parse', 'main')}", next(command for command in self.look() if command.startswith("log")))
        self.assertEqual(self.counts()["Tools"], (3, 2, 0))

    def test_a_history_that_was_written_again_is_read_whole(self):
        self.shop()
        self.commit("One (#11)", "tools/b.py")
        self.look()
        self.commit("Another (#12)", "shop/b.py", start="main~1")
        self.look()
        self.assertEqual(self.counts(), {"Baskets": (1, 0, 0), "Shop": (2, 1, 0), "Tools": (1, 0, 0)})

    def test_without_a_list_the_folders_make_the_parts(self):
        self.look()
        self.assertEqual([(part["id"], part["name"], part["size"]) for part in self.answer()["list"]], [("shop", "Shop", 1), ("shop/basket", "Basket", 1), ("tools", "Tools", 1)])

    def test_what_git_cannot_say_is_not_known_and_the_reason_is_there(self):
        gone = self.project.config | {"root": str(self.root / "gone")}
        for config, said in ((gone, None), (gone | {"parts": SHOP}, [None] * 3)):
            self.project = Project(config)
            self.look()
            answer = self.answer()
            self.assertEqual((answer["list"] and [part["delivered"] for part in answer["list"]], answer["lost"], answer["why"], answer["reading"]),
                             (said, None, "The folder of the project does not exist", False))

    def test_a_failure_later_leaves_the_numbers_of_before(self):
        self.shop()
        self.commit("One (#11)", "tools/b.py")
        self.look()
        head = self.git("rev-parse", "main")
        self.git("update-ref", "-d", "refs/remotes/origin/main")
        self.look()
        self.assertEqual((self.counts()["Tools"], "origin/HEAD" in self.answer()["why"]), ((2, 1, 0), True))
        self.assertEqual(self.look(), [])  # not again at once
        self.git("update-ref", "refs/remotes/origin/main", head)
        self.look()
        self.assertIsNone(self.answer()["why"])

    def test_nothing_is_written_in_the_project(self):
        state = lambda: {path: path.stat().st_mtime_ns for path in self.root.rglob("*")}
        self.branch("feat/1-sum", "shop/sum.py")
        self.github([(1, ["ready"])], branches={1: "feat/1-sum"})
        before = state()
        self.look()
        self.assertEqual(state(), before)


class Places(Repository):
    """The part of each task."""

    def task(self, number: int) -> str | None:
        built = {item["issue"]: 0.0 for item in self.project._next([], self.project.github, None)}
        return self.project.parts.answer(NOW, [], built)["tasks"][number]["part"]

    def test_what_the_branch_changed_counts_before_what_the_issue_names(self):
        self.shop()
        self.branch("feat/1-sum", "tools/sum.py")
        pushed = self.branch("other-name", "shop/basket/x.py")
        self.branch("feat/4-both", "tools/x.py", "shop/x.py")
        self.commit("Later on main", "shop/z.py")
        self.github([(number, ["ready"]) for number in range(1, 7)], branches={1: "feat/1-sum", 4: "feat/4-both", 5: "feat/5-never-fetched"}, heads={2: pushed})
        names = {1: ["shop/a.py"], 2: ["shop/a.py"], 3: ["basket/a.py", "shop/tests/"], 4: ["shop/a.py"], 5: ["tools/new.py"], 6: ["a.py"]}
        for issue in self.project.github["ready"]:
            issue["names"] = names[issue["issue"]]
        self.look()
        # 3: its path has no beginning, and one file ends so. 4: a tie is not looked for elsewhere. 6: files of two parts end so.
        self.assertEqual({number: self.task(number) for number in range(1, 7)}, {1: "Tools", 2: "Baskets", 3: "Baskets", 4: None, 5: "Tools", 6: None})

    def test_what_was_merged_and_not_fetched_yet_counts_at_once(self):
        self.shop()
        head = self.branch("feat/1-sum", "tools/sum.py")
        at = NOW - timedelta(minutes=1)
        self.github(prs={11: {"number": 11, "state": "MERGED", "headRefOid": head, "baseRefName": "main", "mergeCommit": None, "mergedAt": at.isoformat()}})
        (self.records / "ledger.jsonl").write_text(ledger_line(1, "08:00", 5, pr=11), encoding="utf-8")
        self.look()
        merged = self.project.board()["delivered"]
        parts_now = self.project.parts.answer(NOW, merged, {})
        self.assertEqual((parts_now["list"][2]["delivered"], parts_now["list"][2]["recent"], parts_now["tasks"][1]), (1, 1, {"part": "Tools", "cut": 1}))
        self.at = at
        self.merge(11, "feat/1-sum", "tools/sum.py")
        self.look()
        self.assertEqual(self.project.parts.answer(NOW, merged, {})["list"][2]["delivered"], 1)  # and not twice

    def test_a_task_let_in_while_the_window_is_open_is_told_for_some_minutes(self):
        self.project.parts.opened = NOW - timedelta(hours=1)
        merged = [{"issue": number, "pr": None, "at": NOW - timedelta(minutes=minutes)} for number, minutes in ((1, 3), (2, 20), (3, 90))]
        self.assertEqual(self.project.parts.answer(NOW, merged, {})["done"], [1])
        self.project.parts.opened = NOW  # it was let in before the window opened: a grain, and no more
        self.assertEqual(self.project.parts.answer(NOW, merged, {})["done"], [])


class Page(Repository):
    def test_the_page_gets_all_of_it_and_only_for_the_project_that_is_open(self):
        self.save(2, stopped="which color?", stage=4)
        for number, text in ((2, "".join(LOG.splitlines(keepends=True)[:4]) + "10:05:03 stopped\n"), (3, LOG)):
            (self.records / "runs" / str(number)).mkdir(exist_ok=True)
            (self.records / "runs" / str(number) / "run.log").write_text(text, encoding="utf-8")
        (self.records / "ledger.jsonl").write_text(ledger_line(3, "10:00", 12), encoding="utf-8")
        self.at = datetime.now() - timedelta(days=30)
        self.commit("Three (#103)", "tools/b.py")
        config = self.root / "demo.json"
        config.write_text(json.dumps({"projects": [self.project.config | {"parts": SHOP, "works": {"4": "carrier"}}]}), encoding="utf-8")
        api = window.Api(config)
        self.project = api._projects[0]
        self.github([(1, ["ready", "size:s"])])
        self.project.github["ready"][0]["names"] = ["shop/a.py"]
        with mock.patch.object(Project, "look_at_github"):
            with mock.patch.object(Project, "look_at_parts", side_effect=AssertionError("nobody is in a nest")):
                api.land({"stamp": None})
            api.read({"project": 0})
            self.look()
            answer = api.read({"project": 0})["parts"]
        self.assertEqual(wrong(answer), [])
        self.assertEqual(answer["tasks"], {"1": {"part": "Shop", "cut": 0}, "2": {"part": None, "cut": 0.42}, "3": {"part": "Tools", "cut": 1}})
        self.assertEqual(answer["list"][2], {"id": "Tools", "name": "Tools", "size": 2, "delivered": 1, "recent": 0})

    def test_a_path_that_fits_no_file_is_said(self):
        self.shop(parts=[SHOP[2], {"name": "Old", "paths": ["gone/"]}])
        self.assertEqual(standard._parts(self.project), ["no file of today begins with gone/, a path of the part Old"])


if __name__ == "__main__":
    unittest.main()
