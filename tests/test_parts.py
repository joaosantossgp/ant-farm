"""The parts of a project, what was delivered in each and the part of a task. Every name, number and time here is invented."""
import hashlib
import json
import os
import subprocess
import tempfile
import threading
import time
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from unittest import mock

from ant_farm import __main__ as window
from ant_farm import github, parts, records, standard, turns
from ant_farm.board import Project
from test_land import misfits
from test_records import LOG, Demo, ledger_line

EXAMPLE = Path(__file__).resolve().parents[1] / "ui/src/lib/parts.example.json"
MAYBE_COUNT = (int, None)
# `Parts` of ui/src/lib/bridge.ts, without `tasks`, whose keys are numbers. As in test_land.py: a tuple is one of these shapes.
PARTS = {"list": ([{"id": str, "name": str, "size": MAYBE_COUNT, "delivered": MAYBE_COUNT, "recent": MAYBE_COUNT}], None),
         "lost": ({"delivered": int, "recent": int}, None), "behind": (bool, None), "reading": bool, "why": (str, None), "done": [int]}
TASK = ({"part": (str, None), "cut": (float, None)}, {"cut": (float, None)})  # without its part it was not read yet


def wrong(answer: dict) -> list[str]:
    """Where `answer` is not as the page knows it."""
    ids = {part["id"] for part in answer["list"] or ()}
    return (misfits({key: value for key, value in answer.items() if key != "tasks"}, PARTS)
            + [found for number, task in answer["tasks"].items() for found in misfits(task, TASK, f"task {int(number)}")]
            + [f"task {number}: no such part" for number, task in answer["tasks"].items() if task.get("part") not in {*ids, None}])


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

    def test_a_very_long_word_does_not_stop_the_window(self):
        start = time.perf_counter()
        self.assertEqual(github.named("## Files it touches\n" + "a" * 32_000 + "\n`shop/a.py`"), ["shop/a.py"])
        self.assertEqual(github.named("## Files" + " " * 32_000 + "x\n`shop/a.py`"), [])
        self.assertLess(time.perf_counter() - start, 1)
        self.assertEqual(github.named("### Files it touches: ##\n`shop/a.py`"), ["shop/a.py"])
        self.assertEqual(len(github.named("## Files it touches\n" + " ".join(f"a/{n}.py" for n in range(500)))), 100)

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

    def test_a_stage_that_is_no_number_is_said(self):
        with tempfile.TemporaryDirectory() as folder:
            config = Path(folder) / "demo.json"
            for works, said in (({"build": "carrier"}, "has the stage build"), ({"4a": "carrier"}, "has the stage 4a"), ({"4": "carrier"}, None)):
                config.write_text(json.dumps({"projects": [{"name": "Demo", "repo": "demo/demo", "root": folder, "records": "logs", "worktrees": ".trees",
                                                            "stages": 10, "labels": {}, "works": works}]}), encoding="utf-8")
                self.assertIn(said or "None", str(window.Api(config).land({"stamp": None}).get("error")))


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

    def test_what_was_discarded_is_not_built(self):
        first = """10:00:00 --- 2030-01-01, issue #7
10:00:01 stage 1 started: Check
10:00:02 stage 1 done
10:00:03 stage 3 started: Make the work folder
10:00:04 stage 3 done
10:00:05 stage 4 started: Build
10:20:05 stage 4 done
"""
        self.assertEqual(self.built(first), 1)
        again = first + first.replace("10:", "11:")
        upto = lambda text: again[:again.rindex(text) + len(text)] + "\n"
        self.assertEqual([self.built(upto("stage 3 done")), self.built(upto("stage 4 started: Build"), 5)], [0, 0.25])
        goes_on = first + "11:00:00 --- 2030-01-01, issue #7\n11:00:01 stage 1 started: Check\n11:00:02 stage 1 done\n"
        self.assertEqual(self.built(goes_on), 1)  # the same run, that only checks again whether it can go on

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
        self.commit("By hand, after what was merged (#11)", "tools/b.py")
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
        self.project.parts._tried -= parts.AGAIN_S
        self.assertNotEqual(self.look(), [])
        self.git("update-ref", "refs/remotes/origin/main", head)
        self.look()
        self.assertIsNone(self.answer()["why"])

    def test_the_reason_is_in_plain_words(self):
        self.git("update-ref", "-d", "refs/remotes/origin/main")
        self.look()
        self.assertIn("does not know origin/HEAD. Either it has no remote", self.answer()["why"])
        with tempfile.TemporaryDirectory() as folder:
            self.project = Project(self.project.config | {"root": folder})
            self.look()
            self.assertEqual(self.answer()["why"], "The folder of the project is not a git repository")

    def test_names_with_an_accent_or_a_space_and_files_that_moved(self):
        self.shop(parts=[{"name": "Avisos", "paths": ["Avisos e ações/"]}, {"name": "Tools", "paths": ["tools/"]}])
        self.commit("One (#11)", "Avisos e ações/a b.py")
        # A move is the old place and the new: git told as one rename would give only the new, and the part of it
        self.git("fast-import", "--quiet", "--force", said=f"commit refs/heads/main\ncommitter Demo <demo@demo.test> {int(self.at.timestamp())} +0000\ndata 9\nTwo (#12)\n"
                 "from refs/heads/main^0\nR tools/a.py \"Avisos e a\\303\\247\\303\\265es/c.py\"\nreset refs/remotes/origin/main\nfrom refs/heads/main\n")
        self.look()
        self.assertEqual((self.counts(), self.answer()["lost"]), ({"Avisos": (2, 1, 0), "Tools": (0, 0, 0)}, {"delivered": 1, "recent": 0}))

    def test_a_project_in_a_folder_of_its_repository(self):
        self.shop()
        (self.root / "shop").mkdir()
        self.project = Project(self.project.config | {"root": str(self.root / "shop")})
        self.look()
        self.assertEqual(self.counts(), {"Baskets": (1, 0, 0), "Shop": (1, 0, 0), "Tools": (1, 0, 0)})

    def test_one_git_at_a_time_in_the_whole_window(self):
        other, working, most = Project(self.project.config), [], []

        def run(command, *more, **place):
            working.append(1)
            most.append(len(working))
            time.sleep(0.01)
            working.pop()
            return ""

        with mock.patch.object(github, "run", run):
            each = [threading.Thread(target=lambda one=one: [one.parts._git("log") for _ in range(5)]) for one in (self.project, other)]
            for one in each:
                one.start()
            for one in each:
                one.join()
        self.assertEqual(max(most), 1)

    def clone(self, *how: str) -> None:
        """The project becomes a clone of the one that was made here."""
        folder = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(folder.cleanup)
        for key in ("allowFilter", "allowAnySHA1InWant"):
            self.git("config", f"uploadpack.{key}", "true")
        subprocess.run(["git", "clone", "-q", "--no-checkout", *how, self.root.as_uri(), folder.name], check=True, capture_output=True, creationflags=subprocess.CREATE_NO_WINDOW)
        self.source, self.root = self.root, Path(folder.name)
        self.project = Project(self.project.config | {"root": folder.name})

    def test_a_clone_with_only_the_newest_history_has_no_numbers(self):
        self.shop()
        for number in (11, 12, 13):
            self.commit(f"One (#{number})", f"tools/{number}.py")
        self.clone("--depth", "2")
        self.look()
        answer = self.answer()
        self.assertEqual((self.counts()["Tools"], answer["lost"], answer["why"]), ((4, None, None), None, parts.SHORT))
        self.assertEqual(list(self.project.parts.history["prs"]), [13])  # the oldest there shows every file as its own
        self.assertEqual(self.look(), [])
        self.git("fetch", "-q", "--unshallow")
        self.look()
        self.assertEqual((self.counts()["Tools"], self.answer()["why"]), ((4, 3, 0), None))

    def test_a_clone_of_one_change_does_not_know_its_folders(self):
        self.commit("One (#1)", "shop/a.py", "tools/b.py")
        self.commit("Two (#2)", "shop/a.py")
        self.clone("--depth", "1")
        self.look()
        self.assertEqual((self.answer()["list"], self.answer()["why"]), (None, parts.SHORT))
        self.git("fetch", "-q", "--unshallow")
        self.look()
        self.assertEqual([part["name"] for part in self.answer()["list"]], ["Shop", "Basket", "Tools"])

    def test_what_a_held_run_changed_says_why_a_clone_of_one_change_has_no_parts(self):
        self.commit("One (#1)", "shop/a.py")
        self.commit("Two (#2)", "shop/a.py")
        self.clone("--depth", "1")
        self.github()
        with mock.patch.object(github, "change", return_value={"lines": {"shop/a.py": 5}, "checks": []}):
            self.assertEqual(self.project.change(101, "1" * 40), {"parts": None, "checks": [], "why": parts.SHORT})

    def test_a_clone_without_the_files_downloads_nothing(self):
        self.shop()
        self.commit("One (#11)", "tools/b.py")
        self.clone("--filter=blob:none")
        source, self.root = self.root, self.source
        head = self.branch("feat/1-sum", "tools/sum.py")
        self.root = source
        self.github([(1, ["ready"])], heads={1: head})
        self.project.github["ready"][0]["names"] = ["shop/a.py"]
        state = lambda: {path for path in self.root.rglob("*")}
        before = state()
        self.assertTrue(any(command.startswith("diff") and head in command for command in self.look()))
        self.assertEqual(state(), before)
        self.assertEqual(self.counts()["Tools"], (2, 1, 0))
        self.assertEqual(self.project.parts.answer(NOW, [], {1: 0.0})["tasks"][1]["part"], "Shop")  # by its text

    def test_whether_what_is_here_is_behind_github(self):
        self.shop()
        self.look()
        self.assertIsNone(self.answer()["behind"])  # GitHub did not tell yet
        old = self.git("rev-parse", "main")
        self.commit("One (#11)", "tools/b.py")
        for head, behind in ((self.git("rev-parse", "main"), False), (old, False), ("1" * 40, True)):
            self.github(head=head)
            self.look()
            self.assertEqual(self.answer()["behind"], behind, head)
        self.git("update-ref", "refs/remotes/origin/main", old)
        self.github(head=self.git("rev-parse", "main"))
        self.look()
        self.assertTrue(self.answer()["behind"])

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
        built = {item["issue"]: 0.0 for item in self.project._next([], self.project.github, [])}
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

    def test_an_open_task_that_nobody_planned_has_its_part_for_its_front(self):
        self.shop()
        self.github()
        task = {"title": "Paint", "open": True, "labels": [], "blocked": [], "parent": False, "milestone": 3, "updated": NOW}
        self.project.github["opened"] = [task | {"issue": 1, "names": ["tools/a.py"]}, task | {"issue": 2, "names": []}]
        self.look()
        found = self.project.board()["parts"]["tasks"]
        self.assertEqual([found[number]["part"] for number in (1, 2)], ["Tools", None])

    def test_a_delivered_task_that_is_still_open_stays_where_its_pull_request_went_in(self):
        self.shop()
        self.commit("Paint (#11)", "tools/b.py")
        self.github()
        self.project.github["opened"] = [{"issue": 1, "title": "Paint", "open": True, "labels": [], "blocked": [], "parent": False, "milestone": 3, "updated": NOW, "names": ["shop/a.py"]}]
        (self.records / "ledger.jsonl").write_text(ledger_line(1, "08:00", 5, pr=11), encoding="utf-8")
        self.look()
        self.assertEqual(self.project.board()["parts"]["tasks"][1], {"part": "Tools", "cut": 1})

    def test_what_a_held_run_changed_is_by_part_also_when_github_does_not_answer(self):
        self.shop()
        head, check = self.branch("feat/1-sum", "tools/sum.py", "shop/basket/x.py", "README.md"), {"name": "tests", "state": "green"}
        self.github()

        def ask(commit: str = head, **said) -> tuple:
            with mock.patch.object(github, "change", **said):
                found = self.project.change(101, commit)
            return {part["name"]: {file["path"]: file["lines"] for file in part["files"]} for part in found["parts"] or ()}, found["checks"], found["why"]

        lines = {"tools/sum.py": 5, "shop/basket/x.py": 0, "README.md": 2}
        self.assertEqual(ask(return_value={"lines": lines, "checks": [check]}), ({"Tools": {"tools/sum.py": 5}, "Baskets": {"shop/basket/x.py": 0}, None: {"README.md": 2}}, [check], None))
        unsized = {"Tools": {"tools/sum.py": None}, "Baskets": {"shop/basket/x.py": None}, None: {"README.md": None}}
        self.assertEqual(ask(return_value={"lines": None, "checks": []}), (unsized, [], None))  # another commit is on GitHub by now
        self.assertEqual(ask(side_effect=RuntimeError("no network")), (unsized, None, "no network"))
        self.assertEqual(ask("1" * 40, side_effect=RuntimeError("no network")),({}, None, "no network"))  # nor is it here

    def test_the_parts_that_the_folders_make_are_read_when_the_nest_did_not_yet(self):
        head = self.branch("feat/1-sum", "tools/sum.py")
        self.github()
        with mock.patch.object(github, "change", return_value={"lines": {"tools/sum.py": 5}, "checks": []}):
            self.assertEqual(self.project.change(101, head)["parts"], [{"name": "Tools", "files": [{"path": "tools/sum.py", "lines": 5}]}])
            self.git("update-ref", "-d", "refs/remotes/origin/main")
            found = self.project.change(101, head)
        self.assertEqual((found["parts"], found["checks"]), (None, []))
        self.assertIn("does not know origin/main", found["why"])

    def test_a_branch_that_is_only_on_github_is_known_by_its_name_there(self):
        self.shop()
        self.git("update-ref", "refs/remotes/origin/feat/1-sum", self.branch("feat/1-sum", "tools/sum.py"))
        self.git("update-ref", "-d", "refs/heads/feat/1-sum")
        self.github([(1, ["ready"])], branches={1: "feat/1-sum"})
        self.look()
        self.assertEqual(self.task(1), "Tools")

    def test_until_github_answered_the_parts_of_the_tasks_are_on_their_way(self):
        self.shop()
        reading = lambda: self.project.board()["parts"]["reading"]
        self.assertTrue(reading())
        self.look()
        self.assertTrue(reading())  # git was read, and no task was looked at
        self.project.failed = {"at": NOW, "why": "no network"}
        self.assertFalse(reading())
        self.project.failed = None
        self.github([(1, ["ready"])])
        self.assertTrue(reading())
        self.look()
        self.assertFalse(reading())

    def test_only_what_was_merged_counts_before_it_is_fetched(self):
        self.shop()
        heads = {number: self.branch(f"feat/{number}-x", "tools/x.py") for number in (1, 2, 3)}
        state = {1: "MERGED", 2: "CLOSED", 3: "OPEN"}
        self.github(prs={number + 10: {"number": number + 10, "state": state[number], "headRefOid": head, "baseRefName": "main", "mergeCommit": None, "mergedAt": None}
                         for number, head in heads.items()})
        self.look()
        self.assertEqual(self.project.parts._late, {11: "Tools"})

    def test_two_tasks_of_one_pull_request_are_one_grain(self):
        self.shop()
        head = self.branch("feat/1-sum", "tools/sum.py")
        at = NOW - timedelta(minutes=1)
        self.github(merged=[{"issue": number, "title": "Paint", "pr": 11, "head": head, "at": at} for number in (1, 2)])
        self.look()
        answer = self.project.parts.answer(NOW, self.project.github["merged"], {})
        self.assertEqual((answer["list"][2]["delivered"], [answer["tasks"][number]["part"] for number in (1, 2)]), (1, ["Tools", "Tools"]))

    def test_all_that_were_merged_without_their_number_are_looked_for_a_few_at_each_look(self):
        self.shop()
        head = self.branch("feat/1-x", "tools/x.py")
        merged = [{"issue": number, "title": "Paint", "pr": number + 100, "head": head, "at": NOW} for number in range(1, 14)]
        for known in (10, 13):
            self.github(merged=merged)
            self.look()
            self.assertEqual(self.project.parts.answer(NOW, merged, {})["list"][2]["delivered"], known)

    def test_a_commit_that_comes_later_is_looked_for_again(self):
        self.shop()
        head = self.branch("feat/1-sum", "tools/sum.py")
        self.github(merged=[{"issue": 1, "title": "Paint", "pr": 11, "head": "1" * 40, "at": NOW}])
        self.look()
        self.assertEqual(self.project.parts._late, {11: None})
        self.commit("Paint without its number", "tools/sum.py")
        self.github(merged=[{"issue": 1, "title": "Paint", "pr": 11, "head": head, "at": NOW}])
        self.look()
        self.assertEqual(self.project.parts._late, {11: "Tools"})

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


class Cut(Repository):
    """How much of a task is built, on the board."""

    def cuts(self) -> dict:
        return {number: task["cut"] for number, task in self.project.board()["parts"]["tasks"].items()}

    def test_what_somebody_may_have_begun_is_not_known(self):
        (self.root / ".trees/4-door").mkdir(parents=True)
        self.github([(number, ["ready"]) for number in range(1, 5)], closing={2: 12}, branches={3: "feat/3-x"})
        self.assertEqual(self.cuts(), {1: 0, 2: None, 3: None, 4: None})

    def test_a_branch_past_the_first_page_is_not_known(self):
        for page, cut in (("refs", None), ("open", None), ("ready", 0)):
            self.github([(1, ["ready"])], cut=[page])
            self.assertEqual(self.cuts(), {1: cut}, page)

    def test_without_a_driver_nobody_knows(self):
        self.project = Project({key: value for key, value in self.project.config.items() if key not in ("records", "worktrees", "stages")})
        self.github([(1, ["ready"])])
        self.assertEqual(self.cuts(), {1: None})

    def test_the_one_that_runs(self):
        self.project = Project(self.project.config | {"works": {"4": "carrier"}})
        self.lock(os.getpid(), 7)
        self.github([(1, ["ready"])])
        self.assertEqual(self.cuts(), {7: 0, 1: 0})  # its log is not there yet
        for number, text in ((3, LOG), (7, "".join(LOG.splitlines(keepends=True)[:4]).replace("2030", "2020"))):
            (self.records / "runs" / str(number)).mkdir()
            (self.records / "runs" / str(number) / "run.log").write_text(text, encoding="utf-8")
        self.assertIsNone(self.cuts()[7])  # it builds, and nothing says how long that takes
        (self.records / "ledger.jsonl").write_text(ledger_line(3, "10:00", 12), encoding="utf-8")
        self.assertEqual(self.cuts(), {7: 0.95, 1: 0, 3: 1})  # it began long ago

    def test_one_that_was_discarded_and_starts_again_is_not_built(self):
        self.project = Project(self.project.config | {"works": {"4": "carrier"}})
        self.lock(os.getpid(), 7)
        self.github([])
        folder = self.records / "runs/7"
        folder.mkdir()
        built = "10:00:00 --- 2030-01-01, issue #7\n10:00:01 stage 3 started: Make the work folder\n10:00:02 stage 3 done\n10:00:03 stage 4 started: Build\n10:20:03 stage 4 done\n"
        again = "11:00:00 --- 2030-01-01, issue #7\n11:00:01 stage 1 started: Check\n"
        (folder / "run.log").write_text(built + again, encoding="utf-8")
        self.assertEqual(self.cuts(), {7: 0})  # nothing of it is saved: the run above was thrown away
        (folder / "state.json").write_text("{}", encoding="utf-8")
        self.assertEqual(self.cuts(), {7: 1})  # it goes on with it

    def test_one_that_was_just_merged_is_built(self):
        self.project = Project(self.project.config | {"works": {"4": "carrier"}})
        self.lock(os.getpid(), 7)  # till the driver goes
        self.github([])
        folder = self.records / "runs/7"
        folder.mkdir()
        built = "10:00:00 --- 2030-01-01, issue #7\n10:00:01 stage 3 started: Make the work folder\n10:00:02 stage 3 done\n10:00:03 stage 4 started: Build\n10:20:03 stage 4 done\n10:21:00 stopped\n"
        went_on = "11:00:00 --- 2030-01-01, issue #7\n11:00:01 stage 9 started: Merge\n11:00:09 stage 9 done\n11:00:10 stage 10 started: Clean up\n"
        (folder / "run.log").write_text(built + went_on, encoding="utf-8")
        self.assertEqual(self.cuts(), {7: 1})  # the end of a run takes its saved state away

    def test_a_saved_one_whose_log_is_gone(self):
        self.project = Project(self.project.config | {"works": {"4": "carrier"}})
        self.save(2, stopped="which color?", stage=4)
        self.assertEqual(self.cuts(), {2: None})


class Turns(Repository):
    """The parts of every project are read while the person is on the land, and those of the opened one first."""

    def test_the_opened_one_goes_first_and_one_is_read_at_a_time(self):
        go, order = threading.Event(), []

        def fetch(config, *_):
            order.append(f"github {config['name']}")
            return self.project.github | {"names": {}}

        def read(asked: parts.Parts, _):
            order.append(asked.root)
            go.wait(10)

        self.github()
        first, second, third, last = (Project(self.project.config | {"name": name, "root": name}) for name in ("first", "second", "third", "last"))
        with mock.patch.object(github, "fetch", fetch), mock.patch.object(parts.Parts, "_read", read), mock.patch.object(parts.Parts, "_place"):
            for project in (first, second, third, last):
                project.look_at_github()  # and nobody opened any
            until = time.monotonic() + 10
            while not (last.github and "first" in order) and time.monotonic() < until:
                time.sleep(0.005)
            last.look_at_parts(first=True)
            last.look_at_parts(first=True)  # as the page does each few seconds
            go.set()
            while any(project.parts.reading for project in (first, second, third, last)) and time.monotonic() < until:
                time.sleep(0.005)
        self.assertEqual([one for one in order if "github" not in one], ["first", "last", "second", "third"])

    def test_what_github_answers_while_git_is_read_is_read_too(self):
        self.shop()
        entered, go, real = threading.Event(), threading.Event(), parts.Parts._read

        def read(asked: parts.Parts, main: str) -> None:
            entered.set()
            go.wait(10)
            real(asked, main)

        with mock.patch.object(parts.Parts, "_read", read):
            self.project.look_at_parts(first=True)
            self.assertTrue(entered.wait(10))
            self.github([(1, ["ready"])])
            self.project.github["ready"][0]["names"] = ["shop/a.py"]
            self.project.look_at_parts()  # once, when it answered: on the land nobody asks again
            go.set()
            until = time.monotonic() + 10
            while not self.project.parts._places and time.monotonic() < until:
                time.sleep(0.005)
        self.assertEqual(self.project.parts._places, {1: "Shop"})


    def test_another_try_after_a_failure_is_not_a_first_reading(self):
        self.git("update-ref", "-d", "refs/remotes/origin/main")
        self.github([(1, ["ready"])])
        self.look()
        entered, go, real = threading.Event(), threading.Event(), parts.Parts._read

        def read(asked: parts.Parts, main: str) -> None:
            entered.set()
            go.wait(10)
            real(asked, main)

        self.project.parts._tried -= parts.AGAIN_S
        with mock.patch.object(parts.Parts, "_read", read):
            self.project.look_at_parts()
            self.assertTrue(entered.wait(10))
            meanwhile = self.project.parts.answer(NOW, [], {1: 0.0}, waits=True)
            going = self.project.parts.reading
            go.set()
            self.ends()
        self.assertEqual((going, meanwhile["reading"], bool(meanwhile["why"])), (True, False, True))

    def test_a_look_that_breaks_is_not_being_read_for_ever(self):
        self.github([(1, ["ready"])])
        with mock.patch.object(parts.Parts, "_keep", side_effect=KeyError("x")), mock.patch.object(turns.failures, "caught"):
            self.project.look_at_parts()
            self.ends()

    def test_a_git_that_hangs_is_asked_once(self):
        self.github([(number, ["ready"]) for number in range(1, 9)], branches={number: f"feat/{number}" for number in range(1, 9)})
        with mock.patch.object(parts, "git", side_effect=RuntimeError("git timed out after 60 s")) as git:
            self.project.look_at_parts()
            self.ends()
        self.assertEqual(git.call_count, 1)

    def ends(self) -> None:
        until = time.monotonic() + 10
        while self.project.parts.reading and time.monotonic() < until:
            time.sleep(0.005)
        self.assertFalse(self.project.parts.reading)


HASH = hashlib.sha256(b"demo/demo").hexdigest()[:8]


class Line(unittest.TestCase):
    def test_a_git_reserves_only_what_it_uses(self):
        with mock.patch.object(github, "run") as run:
            parts.git("x", "log")
        self.assertEqual(run.call_args.kwargs["env"]["MIMALLOC_EAGER_COMMIT"], "0")

    def test_a_look_that_breaks_does_not_stop_the_ones_behind_it(self):
        line, done = turns.Turns(), threading.Event()
        with mock.patch.object(turns.failures, "caught") as caught:
            line.put(mock.Mock(side_effect=KeyError("x")))
            line.put(done.set)
            self.assertTrue(done.wait(5))
        caught.assert_called_once()


class Kept(Repository):
    """What the last window found, for the next one to begin with."""

    def setUp(self):
        super().setUp()
        self.file = self.root / "shared/parts.json"
        self.file.parent.mkdir()

    def next_window(self, **more) -> dict:
        """A window that opens now, before it read anything: what its page gets of the tasks 1 to 3."""
        self.project = Project(self.project.config | more)
        parts.begin([self.project.parts])
        return self.now()

    def now(self) -> dict:
        answer = json.loads(json.dumps(self.project.parts.answer(NOW, [], dict.fromkeys((1, 2, 3), 0.0), waits=True)))
        self.assertEqual(wrong(answer), [])
        return answer | {"tasks": {number: task.get("part", "not read") for number, task in answer["tasks"].items()}}

    def tell(self, **names: list[str]) -> None:
        self.github([(int(number[1:]), ["ready"]) for number in names])
        for issue in self.project.github["ready"]:
            issue["names"] = names[f"n{issue['issue']}"]
        self.look()

    def test_the_next_window_begins_with_it_and_corrects_it(self):
        before = self.next_window()
        self.assertEqual((before["list"], before["reading"], before["tasks"]), (None, True, dict.fromkeys("123", "not read")))
        self.tell(n1=["shop/basket/a.py"], n2=["package.json"])
        self.assertEqual(self.now()["tasks"], {"1": "shop/basket", "2": None, "3": "not read"})
        self.assertEqual(json.loads(self.file.read_text(encoding="utf-8")),
                         {HASH: {"parts": ["shop", "shop/basket", "tools"], "tasks": {"1": "shop/basket", "2": None}}})  # numbers and parts, and nothing else
        after = self.next_window()
        self.assertEqual(after["tasks"], {"1": "shop/basket", "2": None, "3": "not read"})
        self.assertEqual((after["list"][1], after["reading"]), ({"id": "shop/basket", "name": "Basket", "size": None, "delivered": None, "recent": None}, True))
        self.tell(n1=["tools/a.py"], n3=["shop/a.py"])
        self.assertEqual(self.now()["tasks"], {"1": "tools", "2": None, "3": "shop"})
        self.assertEqual(json.loads(self.file.read_text(encoding="utf-8"))[HASH]["tasks"], {"1": "tools", "3": "shop"})

    def test_a_first_reading_that_fails_leaves_everyone_in_the_place_that_was_kept(self):
        self.branch("feat/1-sum", "shop/basket/sum.py")
        for more in ({}, {"parts": SHOP}):  # by the folders, and by the list of the config
            with self.subTest(more):
                self.next_window(**more)
                self.github([(1, ["ready"]), (2, ["ready"])], branches={1: "feat/1-sum"})
                self.look()
                kept = self.now()["tasks"]
                self.assertEqual((kept["1"], kept["2"]), ("Baskets" if more else "shop/basket", None))
                self.next_window()
                self.github([(1, ["ready"]), (2, ["ready"]), (3, ["ready"])], branches={1: "feat/1-sum"})
                with mock.patch.object(parts, "git", side_effect=RuntimeError("git timed out after 60 s")):
                    self.look()
                failed = self.now()
                self.assertEqual((failed["tasks"], failed["reading"], failed["why"]), (kept | {"3": "not read"}, False, "git timed out after 60 s"))

    def test_a_part_that_is_gone_from_the_config_is_not_read(self):
        self.next_window(parts=SHOP)
        self.tell(n1=["shop/basket/a.py"], n2=["tools/a.py"])
        after = self.next_window(parts=[SHOP[2], {"name": "New", "paths": ["shop/"]}])
        self.assertEqual(([part["name"] for part in after["list"]], after["tasks"]), (["Tools", "New"], {"1": "not read", "2": "Tools", "3": "not read"}))

    def test_a_broken_or_an_old_file_is_as_none_and_is_mended(self):
        good = {"parts": ["shop"], "tasks": {"1": "shop"}}
        for text in ("{", "[]", json.dumps({HASH: []}), *(json.dumps({HASH: good | more}) for more in ({"tasks": {"x": "shop"}}, {"tasks": {"1": 2}}, {"tasks": []}, {"parts": [1]}, {"more": 1}))):
            with self.subTest(text), mock.patch("sys.stderr"):
                self.file.write_text(text, encoding="utf-8")
                self.assertEqual(self.next_window()["tasks"], dict.fromkeys("123", "not read"))
                self.tell(n1=["tools/a.py"])
                self.assertEqual(self.next_window()["tasks"]["1"], "tools")

    def test_the_other_projects_of_the_file_stay_and_it_is_written_only_when_it_changes(self):
        other = {"parts": ["a"], "tasks": {"9": "a"}}
        self.file.write_text(json.dumps({"0123abcd": other}), encoding="utf-8")
        self.next_window()
        self.tell(n1=["tools/a.py"])
        self.assertEqual(json.loads(self.file.read_text(encoding="utf-8"))["0123abcd"], other)
        with mock.patch.object(parts.kept, "write") as write:
            self.commit("Later", "tools/b.py")
            self.look()
        write.assert_not_called()

    def test_a_file_that_cannot_be_written_takes_nothing_from_the_window(self):
        self.next_window()
        with mock.patch.object(parts.kept, "write", side_effect=OSError("the disk is full")):
            self.tell(n1=["tools/a.py"])
        self.assertEqual((self.now()["tasks"]["1"], self.now()["why"]), ("tools", None))

    def test_a_window_that_was_not_told_to_keeps_nothing(self):
        self.tell(n1=["tools/a.py"])
        self.assertFalse(self.file.exists())


class Page(Repository):
    def test_the_page_gets_all_of_it_and_the_land_alone_reads_nothing(self):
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
        self.assertEqual(answer["tasks"], {"1": {"part": "Shop", "cut": 0}, "2": {"cut": 0.42}, "3": {"part": "Tools", "cut": 1}})  # of 2 GitHub did not tell
        self.assertEqual(answer["list"][2], {"id": "Tools", "name": "Tools", "size": 2, "delivered": 1, "recent": 0})

    def test_a_path_that_fits_no_file_is_said(self):
        self.git("read-tree", "main")
        self.git("symbolic-ref", "-d", "refs/remotes/origin/HEAD")  # not every clone has it, and this does not need it
        self.shop(parts=[SHOP[2], {"name": "Old", "paths": ["gone/"]}])
        self.assertEqual(standard._parts(self.project), ["no file of today begins with gone/, a path of the part Old"])


if __name__ == "__main__":
    unittest.main()
