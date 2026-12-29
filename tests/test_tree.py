"""The tree of a project's main branch, what each folder is for, what touches each, sensitivity and file reading. Every name and time is invented."""
import json
import os
import subprocess
import time
import unittest
from datetime import timedelta
from unittest import mock

from ant_farm import __main__ as window
from ant_farm import parts, tree
from ant_farm.board import Project
from test_land import misfits
from test_parts import NOW, SHOP
from test_records import Demo

MAYBE_TEXT, MAYBE_COUNT = (str, None), (int, None)
SENSITIVE_RULE = ({"rule": {"frequent"}, "count": int, "of": int}, {"rule": {"shared"}, "count": int})
TREE_FOLDER = {
    "name": str, "path": str, "part": MAYBE_TEXT, "files": int, "size": MAYBE_COUNT,
    "changed_week": MAYBE_COUNT, "about": MAYBE_TEXT, "about_file": MAYBE_TEXT,
    "running": [int], "planned": [int], "sensitive": int,
}
TREE_FILE = {
    "name": str, "path": str, "size": MAYBE_COUNT, "changed_week": (bool, None),
    "running": [int], "planned": [int], "sensitive": [SENSITIVE_RULE],
}
TREE_UNREAD = ({"kind": {"lock"}, "issue": None}, {"kind": {"running", "saved"}, "issue": int})
TREE_LEVEL = {
    "path": str, "part": MAYBE_TEXT, "name": str, "about": MAYBE_TEXT, "about_file": MAYBE_TEXT,
    "folders": ([TREE_FOLDER], None), "files": ([TREE_FILE], None), "running": ([int], None), "planned": ([int], None),
    "unread": ([TREE_UNREAD], None),
    "reading": bool, "why": MAYBE_TEXT, "behind": (bool, None), "github": bool, "driver": bool,
}
TREE_FILE_TEXT = {
    "path": str, "size": MAYBE_COUNT, "limit": int, "text": MAYBE_TEXT,
    "why": ({"invalid", "not_found", "not_file", "too_large", "binary", "no_branch", "failed"}, None),
    "said": MAYBE_TEXT,
}


class GitProject(Demo):
    """A project with an invented local git repository and origin/main."""

    def setUp(self):
        super().setUp()
        clean = mock.patch.dict(os.environ, {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}, clear=True)
        clean.start()
        self.addCleanup(clean.stop)
        self.git("init", "-q", "-b", "main")
        self.git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main")
        self.at = NOW - timedelta(days=30)
        self._first = True

    def git(self, *command: str, said: bytes = b"") -> str:
        return subprocess.run(
            ["git", "-C", str(self.root), *command], input=said, check=True, capture_output=True,
            creationflags=subprocess.CREATE_NO_WINDOW,
        ).stdout.decode("utf-8", errors="replace").strip()

    def commit(self, title: str, files: dict[str, str | bytes], branch: str = "main", start: str | None = "main",
               fetched: bool = True, modes: dict[str, str] | None = None) -> str:
        """Write one commit via fast-import without touching the working tree."""
        chunks = [f"commit refs/heads/{branch}\ncommitter Demo <demo@demo.test> {int(self.at.timestamp())} +0000\n".encode()]
        t_bytes = title.encode("utf-8")
        chunks.append(f"data {len(t_bytes)}\n".encode() + t_bytes + b"\n")
        if start and not (branch == "main" and self._first):
            chunks.append(f"from refs/heads/{start}^0\n".encode())
        for name, content in files.items():
            raw = content if isinstance(content, bytes) else content.encode("utf-8")
            mode = (modes or {}).get(name, "100644")
            chunks.append(f"M {mode} inline {name}\ndata {len(raw)}\n".encode() + raw + b"\n")
        if fetched and branch == "main":
            chunks.append(b"reset refs/remotes/origin/main\nfrom refs/heads/main\n")
        self.git("fast-import", "--quiet", "--force", said=b"".join(chunks))
        if branch == "main":
            self._first = False
        return self.git("rev-parse", branch)

    def read_tree(self, project: Project | None = None) -> tree.Tree:
        project = project or self.project
        t = tree.Tree(project)
        t.look()
        until = time.monotonic() + 30
        while t.reading and time.monotonic() < until:
            time.sleep(0.005)
        self.assertFalse(t.reading)
        return t

    def read_parts(self, project: Project | None = None) -> dict:
        project = project or self.project
        project.look_at_parts()
        until = time.monotonic() + 30
        while project.parts.reading and time.monotonic() < until:
            time.sleep(0.005)
        self.assertFalse(project.parts.reading)
        return project.parts.answer(NOW, [], {})


class Structure(GitProject):
    def test_project_with_folders_agrees_with_parts_and_drills_level_by_level(self):
        self.commit("Initial", {
            "README.md": "# Demo\n\nRoot project description.\n",
            "shop/AGENTS.md": "# shop\n\nHandles orders and catalog.\n",
            "shop/README.md": "Fallback readme.\n",
            "shop/a.py": "print('a')\n",
            "shop/basket/README.md": "# Basket\n\nTotals and discounts.\n",
            "shop/basket/sum.py": "def total(xs): return sum(xs)\n",
            "tools/a.py": "x = 1\n",
            "tools/sub/b.py": "y = 2\n",
            "api/a.py": "a = 1\n",
            "web/a.py": "w = 1\n",
            "core/a.py": "c = 1\n",
            ".github/check.yml": "name: check\n",
        })
        for n in range(2):
            self.at += timedelta(hours=1)
            self.commit(f"Shop work {n}", {"shop/a.py": f"print({n})\n", "shop/basket/sum.py": f"s = {n}\n"})
        for name in ("api", "web", "core"):
            self.at += timedelta(hours=1)
            self.commit(f"Work {name}", {f"{name}/a.py": "v = 2\n"})
        self.at = NOW - timedelta(days=2)
        self.commit("Update tool (#12)", {"tools/sub/b.py": "y = 3\n"})

        parts_answer = self.read_parts()
        t = self.read_tree()
        root = t.level("", None, now=NOW)
        self.assertEqual(misfits(root, TREE_LEVEL), [])

        # First-level parts agree with ant_farm/parts.py in id, name and file count.
        part_folders = [f for f in root["folders"] if f["part"] is not None]
        self.assertEqual(
            [(f["part"], f["name"], f["files"]) for f in part_folders],
            [(p["id"], p["name"], p["size"]) for p in parts_answer["list"]],
        )
        # Unassigned folder (.github) is still reachable after parts, and root file (README.md) is in files.
        self.assertEqual([f["name"] for f in root["folders"] if f["part"] is None], [".github"])
        self.assertEqual([f["name"] for f in root["files"]], ["README.md"])
        self.assertEqual((root["about"], root["about_file"]), ("Root project description.", "README.md"))

        by_part = {f["part"]: f for f in part_folders}
        # AGENTS.md wins over README.md; README.md used when no AGENTS.md; None when neither.
        self.assertEqual((by_part["shop"]["about"], by_part["shop"]["about_file"]), ("Handles orders and catalog.", "shop/AGENTS.md"))
        self.assertEqual((by_part["shop/basket"]["about"], by_part["shop/basket"]["about_file"]), ("Totals and discounts.", "shop/basket/README.md"))
        self.assertEqual((by_part["tools"]["about"], by_part["tools"]["about_file"]), (None, None))
        # Changed this week: only tools/sub/b.py changed 2 days ago.
        self.assertEqual((by_part["shop"]["changed_week"], by_part["shop/basket"]["changed_week"], by_part["tools"]["changed_week"]), (0, 0, 1))
        self.assertEqual(by_part["tools"]["size"], len("x = 1\n") + len("y = 3\n"))

        # Drill down into part "shop": sees its direct files, NOT shop/basket (which is its own part).
        shop = t.level("shop", "shop", now=NOW)
        self.assertEqual(misfits(shop, TREE_LEVEL), [])
        self.assertEqual(shop["folders"], [])
        self.assertEqual([f["name"] for f in shop["files"]], ["a.py", "AGENTS.md", "README.md"])

        # Drill down into tools -> tools/sub -> b.py marked changed_week=True.
        tools_level = t.level("tools", "tools", now=NOW)
        self.assertEqual([f["name"] for f in tools_level["folders"]], ["sub"])
        self.assertEqual(tools_level["folders"][0]["changed_week"], 1)
        sub = t.level("tools/sub", "tools", now=NOW)
        self.assertEqual([(f["name"], f["changed_week"]) for f in sub["files"]], [("b.py", True)])

    def test_config_parts_agree_with_parts_including_multipath_part(self):
        self.project = Project(self.project.config | {"parts": SHOP})
        self.commit("Initial", {
            "shop/basket/sum.py": "s = 1\n",
            "shop/pages/BasketList.tsx": "export const B = 1;\n",
            "shop/pages/Search.tsx": "export const S = 2;\n",
            "shop/a.py": "a = 1\n",
            "tools/AGENTS.md": "# Only a heading\n",
            "tools/a.py": "t = 1\n",
            "README.md": "Root.\n",
        })
        parts_answer = self.read_parts()
        t = self.read_tree()
        root = t.level("", None, now=NOW)
        self.assertEqual(misfits(root, TREE_LEVEL), [])

        part_folders = [f for f in root["folders"] if f["part"] is not None]
        self.assertEqual(
            [(f["part"], f["name"], f["files"]) for f in part_folders],
            [(p["id"], p["name"], p["size"]) for p in parts_answer["list"]],
        )
        by_name = {f["name"]: f for f in part_folders}
        # Multi-path part has path="" and about=None; single-folder parts have their folder path.
        self.assertEqual((by_name["Baskets"]["path"], by_name["Baskets"]["about"]), ("", None))
        self.assertEqual(by_name["Shop"]["path"], "shop")
        self.assertEqual((by_name["Tools"]["path"], by_name["Tools"]["about"]), ("tools", "Only a heading"))

        # Drilling into shop/pages under Baskets vs Shop keeps each part's files separate.
        baskets_pages = t.level("shop/pages", "Baskets", now=NOW)
        shop_pages = t.level("shop/pages", "Shop", now=NOW)
        self.assertEqual([f["name"] for f in baskets_pages["files"]], ["BasketList.tsx"])
        self.assertEqual([f["name"] for f in shop_pages["files"]], ["Search.tsx"])

    def test_project_without_folders(self):
        self.commit("Root only", {"a.py": "a = 1\n", "b.py": "b = 22\n"})
        parts_answer = self.read_parts()
        t = self.read_tree()
        root = t.level("", None, now=NOW)
        self.assertEqual(misfits(root, TREE_LEVEL), [])
        self.assertEqual(parts_answer["list"], [])
        self.assertEqual(root["folders"], [])
        self.assertEqual([(f["name"], f["path"], f["size"]) for f in root["files"]], [("a.py", "a.py", 6), ("b.py", "b.py", 7)])
        self.assertIsNone(root["about"])

    def test_the_description_is_what_github_shows(self):
        for text, said in (
            ("<!--\nGenerated file\n-->\nSells books.\n", "Sells books."),
            ("---\ntitle: x\n---\n# Shop\n\nSells books.\n", "Sells books."),
            ("---\nSells books.\n---\n", "Sells books."),  # two rules, and no metadata
            ('<p align="center">\n  <img\n    src="a.png">\n</p>\n\nSells books.\n', "Sells books."),
            ('<p align="center">\n    Sells books.\n</p>\n', "Sells books."),
            ('<p align="center">\n  <img src="a.png">\n</p>\n\n    indented_code()\n\nSells books.\n', "Sells books."),
            ("    <p>code()</p>\n    more_code()\n\nSells books.\n", "Sells books."),
            ("# Shop\n[![Build](a.svg)](b) ![Cover][c]\n\nSells books.\n", "Sells books."),
            ("![Logo](a.png) Sells books.\n", "![Logo](a.png) Sells books."),
            ("# Shop\n<!-- nothing yet -->\n", "Shop"),
            ("<!-- nothing yet -->\n", None),
            ("# Shop\n\n```sh\nnpm run build\n```\n\nSells books.\n", "Sells books."),
            ("~~~python\n# not a heading\nprint(1)\n~~~\nSells books.\n", "Sells books."),
            ("# Shop\n\n```python\n# comment\nx = 1\n```\n", "Shop"),
            ("```python\nx = 1\n```\n", None),
            ("```python\nunclosed code\n", None),
            ("    indented_code()\n\nSells books.\n", "Sells books."),
            ("    indented_code()\n", None),
            ("# Shop\n\n`code` sells books.\n", "`code` sells books."),
        ):
            with self.subTest(text):
                self.assertEqual(tree.first_line(text), said)

    def test_a_description_that_was_not_read_is_told_from_one_that_nobody_wrote(self):
        big = "x" * (tree.FILE_LIMIT + 1)
        self.commit("Initial", {"shop/AGENTS.md": big, "tools/AGENTS.md": big, "tools/README.md": "Builds it.\n", "api/README.md": "\n", "web/a.py": "w = 1\n"})
        about = {f["path"]: (f["about"], f["about_file"]) for f in self.read_tree().level("", None, now=NOW)["folders"]}
        self.assertEqual(about, {"shop": (None, "shop/AGENTS.md"), "tools": ("Builds it.", "tools/README.md"), "api": (None, None), "web": (None, None)})


class TouchesAndSensitivity(GitProject):
    def test_a_task_that_only_adds_something_new_is_on_the_level_and_its_branch_here_goes_before_its_pull_request(self):
        self.project = Project(self.project.config | {"parts": SHOP})
        self.commit("Initial", {"shop/a.py": "a = 1\n", "shop/b.py": "b = 1\n", "tools/a.py": "t = 1\n"})
        self.commit("Work of 10", {"setup.cfg": "new\n"}, branch="feat/10-root", fetched=False)
        self.commit("Work of 11", {"shop/new/c.py": "c = 1\n"}, branch="feat/11-folder", fetched=False)
        pushed = self.commit("Work of 12", {"shop/a.py": "a = 2\n"}, branch="feat/12-pushed", fetched=False)
        self.commit("Not pushed", {"shop/b.py": "b = 2\n"}, branch="feat/12-pushed", start="feat/12-pushed", fetched=False)
        for issue in (10, 11, 12):
            self.lock(os.getpid(), issue, f"run-{issue}.lock")
        self.github([], branches={10: "feat/10-root", 11: "feat/11-folder", 12: "feat/12-pushed"}, heads={12: pushed})

        t = self.read_tree()
        root, shop = t.level("", None, now=NOW), t.level("shop", "Shop", now=NOW)
        self.assertEqual((root["running"], [f["running"] for f in root["folders"] if f["name"] == "Shop"]), ([10, 11, 12], [[11, 12]]))
        self.assertEqual((shop["running"], shop["folders"]), ([11, 12], []))
        self.assertEqual({f["name"]: f["running"] for f in shop["files"]}, {"a.py": [12], "b.py": [12]})

    def test_running_diff_and_planned_issue_files_stay_told_apart_and_handle_missing_section(self):
        self.project = Project(self.project.config | {"parts": SHOP})
        self.commit("Initial", {
            "shop/a.py": "a = 1\n",
            "shop/b.py": "b = 1\n",
            "shop/basket/sum.py": "s = 1\n",
            "tools/a.py": "t = 1\n",
        })
        # Running task #10 modifies shop/a.py and adds shop/new.py on its branch, while its issue text names shop/b.py.
        self.commit("Work of 10", {"shop/a.py": "a = 2\n", "shop/new.py": "n = 1\n"}, branch="feat/10-run", fetched=False)
        self.lock(os.getpid(), 10)
        # Line tasks: #11 names shop/a.py and basket/sum.py (unique suffix); #12 names shop/a.py and tools/new_tool.py (new file)
        # and ambiguous a.py (must not guess); #13 has NO "Files it touches" section.
        self.github(
            [(11, ["ready"]), (12, ["ready"]), (13, ["ready"])],
            issues={10: {"issue": 10, "title": "Run", "open": True, "labels": [], "blocked": [], "names": ["shop/b.py"]}},
            branches={10: "feat/10-run"},
        )
        names_by_issue = {11: ["shop/a.py", "basket/sum.py"], 12: ["shop/a.py", "tools/new_tool.py", "a.py"], 13: []}
        for issue in self.project.github["ready"]:
            issue["names"] = names_by_issue[issue["issue"]]

        t = self.read_tree()
        root = t.level("", None, now=NOW)
        shop_level = t.level("shop", "Shop", now=NOW)
        baskets_level = t.level("shop/basket", "Baskets", now=NOW)
        tools_level = t.level("tools", "Tools", now=NOW)

        files_in_shop = {f["name"]: f for f in shop_level["files"]}
        # shop/a.py: touched by running #10 (diff) and planned #11, #12 (issue text) — kept apart, and sensitive via `shared`.
        self.assertEqual(files_in_shop["a.py"]["running"], [10])
        self.assertEqual(files_in_shop["a.py"]["planned"], [11, 12])
        self.assertEqual(files_in_shop["a.py"]["sensitive"], [{"rule": "shared", "count": 2}])
        # shop/b.py: running #10 named it in its issue, NOT in its branch diff, and #10 is not in the line.
        self.assertEqual(files_in_shop["b.py"]["running"], [])
        self.assertEqual(files_in_shop["b.py"]["planned"], [])

        # Unique suffix basket/sum.py matched; ambiguous a.py did NOT mark tools/a.py.
        self.assertEqual(baskets_level["files"][0]["planned"], [11])
        self.assertEqual(tools_level["files"][0]["planned"], [])
        # New file tools/new_tool.py attaches to folder/part Tools without claiming existing tools/a.py.
        by_part = {f["name"]: f for f in root["folders"]}
        self.assertEqual(by_part["Tools"]["planned"], [12])
        self.assertEqual(by_part["Shop"]["running"], [10])
        self.assertEqual(by_part["Shop"]["planned"], [11, 12])
        self.assertEqual(by_part["Shop"]["sensitive"], 1)
        # Task #13 without "Files it touches" appears nowhere.
        for level in (root, shop_level, baskets_level, tools_level):
            for node in (*(level["folders"] or ()), *(level["files"] or ())):
                self.assertNotIn(13, node["planned"])
                self.assertNotIn(13, node["running"])

    def test_frequent_and_shared_sensitivity_rules_are_counted_and_named(self):
        self.commit("Initial", {"shop/hot.py": "v = 0\n", "shop/calm.py": "c = 0\n"})
        for n in range(1, tree.FREQUENT_CHANGES):
            self.at += timedelta(hours=1)
            self.commit(f"Change {n}", {"shop/hot.py": f"v = {n}\n"})
        self.github([(1, ["ready"]), (2, ["ready"])])
        for issue in self.project.github["ready"]:
            issue["names"] = ["shop/hot.py"]

        t = self.read_tree()
        files = {f["name"]: f for f in t.level("shop", "shop", now=NOW)["files"]}
        # Initial + 3 more changes = 4 changes in the last 4 tasks -> meets BOTH `frequent` and `shared`.
        self.assertEqual(files["hot.py"]["sensitive"], [
            {"rule": "frequent", "count": tree.FREQUENT_CHANGES, "of": tree.FREQUENT_CHANGES},
            {"rule": "shared", "count": 2},
        ])
        self.assertEqual(files["calm.py"]["sensitive"], [])

    def test_unread_tasks_are_named_on_every_level_and_refresh_when_fixed(self):
        self.commit("Initial", {"shop/a.py": "a = 1\n"})
        self.commit("Good branch", {"shop/a.py": "a = 2\n"}, branch="feat/11-good", fetched=False)
        self.commit("Empty branch", {}, branch="feat/12-empty", fetched=False)
        # Unreadable lock, running task #10 whose every git diff fails (unknown commit), running #11 (good) and #12 (empty diff),
        # and unreadable saved run #14.
        (self.project.folder / "run.lock").write_text("{broken", encoding="utf-8")
        for issue in (10, 11, 12):
            self.lock(os.getpid(), issue, f"run-{issue}.lock")
        bad_run = self.project.folder / "runs" / "14"
        bad_run.mkdir(parents=True)
        (bad_run / "state.json").write_text("{broken", encoding="utf-8")
        self.github([], branches={11: "feat/11-good", 12: "feat/12-empty"}, heads={10: "0" * 40, 11: "0" * 40})

        t = self.read_tree()
        root = t.level("", None, now=NOW)
        shop = t.level("shop", "shop", now=NOW)
        self.assertEqual(misfits(root, TREE_LEVEL), [])
        self.assertEqual(misfits(shop, TREE_LEVEL), [])
        expected_unread = [
            {"kind": "lock", "issue": None},
            {"kind": "running", "issue": 10},
            {"kind": "saved", "issue": 14},
        ]
        self.assertEqual(root["unread"], expected_unread)
        self.assertEqual(shop["unread"], expected_unread)
        # Task #11 had a failing PR commit but a readable local branch; task #12 had a readable empty diff: neither is unread.
        self.assertEqual(shop["running"], [11])

        # Fixing the unreadable lock and saved run triggers a refresh on the next look().
        (self.project.folder / "run.lock").unlink()
        (bad_run / "state.json").unlink()
        t.look()
        until = time.monotonic() + 30
        while t.reading and time.monotonic() < until:
            time.sleep(0.005)
        self.assertEqual(t.level("", None, now=NOW)["unread"], [{"kind": "running", "issue": 10}])

    def test_running_task_without_known_branch_is_looked_for_again_each_minute(self):
        self.commit("Initial", {"shop/a.py": "a = 1\n"})
        # Create another feat/* branch first so .git/refs/heads/feat already exists and .git/refs/heads mtime stays unchanged.
        self.commit("Other", {"shop/a.py": "a = 2\n"}, branch="feat/9-other", fetched=False)
        self.lock(os.getpid(), 10, "run-10.lock")
        self.github([])

        t = self.read_tree()
        self.assertEqual(t.level("", None, now=NOW)["running"], [])
        self.assertEqual(t.level("", None, now=NOW)["unread"], [])

        # Branch appears later without changing .git/refs/heads or GitHub.
        self.commit("Late work", {"shop/a.py": "a = 3\n"}, branch="feat/10-late", fetched=False)
        t.look()
        self.assertFalse(t.reading)
        self.assertEqual(t.level("", None, now=NOW)["running"], [])

        # One minute later, look() retries and picks up the new branch.
        t._tried -= parts.AGAIN_S
        t.look()
        until = time.monotonic() + 30
        while t.reading and time.monotonic() < until:
            time.sleep(0.005)
        self.assertEqual(t.level("", None, now=NOW)["running"], [10])

        # Once the branch is known from GitHub, nothing unchanged triggers a minute retry.
        self.github([], branches={10: "feat/10-late"})
        t.look()
        until = time.monotonic() + 30
        while t.reading and time.monotonic() < until:
            time.sleep(0.005)
        t._tried -= parts.AGAIN_S
        t.look()
        self.assertFalse(t.reading)

    def test_running_task_whose_diff_failed_is_retried_after_a_minute(self):
        self.commit("Initial", {"shop/a.py": "a = 1\n"})
        self.commit("Work", {"shop/a.py": "a = 2\n"}, branch="feat/10-work", fetched=False)
        self.lock(os.getpid(), 10, "run-10.lock")
        self.github([], branches={10: "feat/10-work"})

        real_git = parts.git
        def failing_diff(root: str, *command: str, **kwargs):
            if command and command[0] == "diff":
                raise RuntimeError("timed out")
            return real_git(root, *command, **kwargs)

        with mock.patch.object(parts, "git", side_effect=failing_diff):
            t = self.read_tree()
        self.assertEqual(t.level("", None, now=NOW)["unread"], [{"kind": "running", "issue": 10}])
        self.assertEqual(t.level("", None, now=NOW)["running"], [])

        # Before a minute passes, nothing unchanged retries; after a minute, git diff succeeds and clears unread.
        t.look()
        self.assertFalse(t.reading)
        t._tried -= parts.AGAIN_S
        t.look()
        until = time.monotonic() + 30
        while t.reading and time.monotonic() < until:
            time.sleep(0.005)
        self.assertEqual(t.level("", None, now=NOW)["unread"], [])
        self.assertEqual(t.level("", None, now=NOW)["running"], [10])

        # Once healthy with a known branch, another minute does not retry when nothing changed.
        t._tried -= parts.AGAIN_S
        t.look()
        self.assertFalse(t.reading)


class FileReading(GitProject):
    def test_text_file_reading_and_security_boundaries(self):
        self.commit("Files", {
            "shop/hello.py": b"\xef\xbb\xbf# Ol\xc3\xa1\r\nprint('ok')\r\n",
            "shop/empty.txt": b"",
            "shop/pic.png": b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR",
            "shop/raw.bin": b"\xff\xd8\xff\xe0not-utf8",
            "shop/huge.txt": b"x" * (tree.FILE_LIMIT + 1),
            "shop/link": b"../secret.txt",
            ".gitignore": "secret.local.txt\n",
        }, modes={"shop/link": "120000"})
        # Write an ignored file, an untracked file, and a file outside the project root on disk.
        (self.root / "secret.local.txt").write_text("private", encoding="utf-8")
        (self.root / "untracked.txt").write_text("local only", encoding="utf-8")
        (self.root.parent / "outside.txt").write_text("outside", encoding="utf-8")

        before = tree.Tree(self.project)
        after = self.read_tree()

        def both(path: str) -> dict:
            cold, warm = before.file(path), after.file(path)
            self.assertEqual(misfits(cold, TREE_FILE_TEXT), [])
            self.assertEqual(misfits(warm, TREE_FILE_TEXT), [])
            self.assertEqual(cold, warm)
            return warm

        # Valid UTF-8 text (BOM stripped, CRLF normalized) and empty file.
        ok = both("shop/hello.py")
        self.assertEqual((ok["why"], ok["text"]), (None, "# Olá\nprint('ok')\n"))
        empty = both("shop/empty.txt")
        self.assertEqual((empty["why"], empty["text"], empty["size"]), (None, "", 0))

        # Climbing, absolute, backslash and empty paths are refused as invalid (both file and level).
        for bad in ("../outside.txt", "shop/../../outside.txt", "shop/../shop/hello.py", "/etc/passwd", "C:/Windows/win.ini", "shop\\hello.py", "./shop/hello.py", "", "a\x00b"):
            with self.subTest(bad):
                ans = both(bad)
                self.assertEqual((ans["why"], ans["text"]), ("invalid", None))
                if bad:
                    self.assertEqual(after.level(bad, None, now=NOW)["why"], "invalid")

        # Ignored, untracked, and missing files are not found.
        for missing in ("secret.local.txt", "untracked.txt", "shop/missing.py"):
            ans = both(missing)
            self.assertEqual((ans["why"], ans["text"]), ("not_found", None))

        # Symlink and directory are refused as not_file.
        self.assertEqual(both("shop/link")["why"], "not_file")
        self.assertEqual(both("shop")["why"], "not_file")

        # Binary files (null byte and invalid UTF-8) are refused as binary.
        for binary in ("shop/pic.png", "shop/raw.bin"):
            ans = both(binary)
            self.assertEqual((ans["why"], ans["text"]), ("binary", None))

        # Oversized file is refused with its size and limit.
        huge = both("shop/huge.txt")
        self.assertEqual((huge["why"], huge["text"], huge["size"], huge["limit"]), ("too_large", None, tree.FILE_LIMIT + 1, tree.FILE_LIMIT))

    def test_file_reader_without_origin_main_reports_no_branch(self):
        self.commit("Local only", {"shop/hello.py": "print('hi')\n"}, fetched=False)
        before = tree.Tree(self.project)
        after = self.read_tree()
        cold, warm = before.file("shop/hello.py"), after.file("shop/hello.py")
        self.assertEqual(misfits(cold, TREE_FILE_TEXT), [])
        self.assertEqual(cold, warm)
        self.assertEqual((cold["why"], cold["text"]), ("no_branch", None))

    def test_shallow_clone_marks_changed_week_unknown(self):
        self.commit("One", {"shop/a.py": "a = 1\n"})
        self.at = NOW - timedelta(days=1)
        head = self.commit("Two", {"shop/b.py": "b = 2\n"})
        (self.root / ".git" / "shallow").write_text(f"{head}\n", encoding="utf-8")
        t = self.read_tree()
        root = t.level("", None, now=NOW)
        self.assertEqual(root["why"], parts.SHORT)
        self.assertIsNone(root["folders"][0]["changed_week"])


class BridgeAndScale(GitProject):
    def test_only_read_when_asked_and_answers_through_api(self):
        self.commit("Initial", {"shop/a.py": "print(1)\n", "shop/AGENTS.md": "Main shop code.\n"})
        config = self.root / "demo.json"
        config.write_text(json.dumps({"projects": [self.project.config]}), encoding="utf-8")
        api = window.Api(config)
        with mock.patch.object(Project, "look_at_github"), mock.patch.object(Project, "look_at_parts"):
            api.land({"stamp": None})
            api.read({"project": 0})
            self.assertEqual(api._trees, {})

        # First call triggers background read; wait until done and verify shape + stamp.
        first = api.tree({"project": 0, "path": "", "stamp": None})
        until = time.monotonic() + 30
        while first.get("reading") and time.monotonic() < until:
            time.sleep(0.01)
            first = api.tree({"project": 0, "path": "", "stamp": None})
        self.assertFalse(first["reading"])
        stamp = first.pop("stamp")
        self.assertEqual(misfits(first, TREE_LEVEL), [])
        self.assertEqual(api.tree({"project": 0, "path": "", "stamp": stamp}), {"stamp": stamp})

        got = api.tree_file({"project": 0, "path": "shop/a.py"})
        self.assertEqual(misfits(got, TREE_FILE_TEXT), [])
        self.assertEqual(got["text"], "print(1)\n")

    def test_five_thousand_files_under_one_second_after_first_read(self):
        files = {f"part{p}/sub{s}/file{n}.py": f"x = {n}\n" for p in range(10) for s in range(10) for n in range(50)}
        files["part0/AGENTS.md"] = "First part.\n"
        self.commit("Five thousand files", files)
        self.github([(1, ["ready"]), (2, ["ready"])])
        for issue in self.project.github["ready"]:
            issue["names"] = ["part0/sub0/file0.py", "sub1/file1.py"]

        t = self.read_tree()
        root = t.level("", None, now=NOW)
        self.assertEqual(sum(f["files"] for f in root["folders"]), 5001)

        # After the first read, querying levels and refreshing the overlay take well under a second.
        start = time.perf_counter()
        _ = t.level("", None, now=NOW)
        sub = t.level("part0", "part0", now=NOW)
        deep = t.level("part0/sub0", "part0", now=NOW)
        t._look(self.project.github, [], [], [], None)  # re-checks head (unchanged) + rebuilds overlay
        elapsed = time.perf_counter() - start

        self.assertEqual(len(sub["folders"]), 10)
        self.assertEqual(len(deep["files"]), 50)
        self.assertLess(elapsed, 1.0)


if __name__ == "__main__":
    unittest.main()
