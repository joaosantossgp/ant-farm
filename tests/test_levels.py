"""The level of a project from four answers, and what its folder lacks for it. Every folder is invented."""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from ant_farm import levels

ROOT = Path(__file__).resolve().parents[1]
LIGHT = ["only-me", "my-time", "no", "weeks"]
WHOLE = {
    "README.md": "Paint shop", "AGENTS.md": "Rules", ".github/workflows/checks.yml": "on:\n  pull_request:\njobs: {}\n",
    "docs/decisions.md": "Blue", "shop/sell.py": "", "shop/AGENTS.md": "Sells", "docs/data-sources.md": "The till", "docs/rollback.md": "Undo",
}


class Level(unittest.TestCase):
    def test_each_answer_has_its_level_and_the_heaviest_wins(self):
        self.assertEqual(levels.level(LIGHT), ("light", [f"{question}: {answer}" for question, answer in zip(levels.QUESTIONS, LIGHT)]))
        for at, (question, answers) in enumerate(levels.QUESTIONS.items()):
            for answer, its_level in list(answers.items())[1:]:
                with self.subTest(answer):
                    self.assertEqual(levels.level([*LIGHT[:at], answer, *LIGHT[at + 1:]]), (its_level, [f"{question}: {answer}"]))
        self.assertEqual(levels.level(["others-too", "my-time", "yes", "months-or-more"]), ("critical", ["whether it touches money or private data: yes"]))
        self.assertEqual(levels.level(["others-too", "my-time", "no", "months-or-more"]), ("standard", ["who uses it: others-too", "how long it lives: months-or-more"]))

    def test_an_answer_that_is_missing_or_unknown_is_refused_with_the_list(self):
        for answers in ([], [""], LIGHT[:3], [*LIGHT, "no"], ["", *LIGHT[1:]], ["nobody", *LIGHT[1:]], LIGHT[::-1]):
            with self.subTest(answers), self.assertRaises(ValueError) as refused:
                levels.level(answers)
            for answer in (answer for of in levels.QUESTIONS.values() for answer in of):
                self.assertIn(answer, str(refused.exception))


class Folder(unittest.TestCase):
    def setUp(self):
        place = tempfile.TemporaryDirectory()
        self.addCleanup(place.cleanup)
        self.folder = Path(place.name)

    def write(self, files: dict[str, str]) -> None:
        for name, text in files.items():
            (self.folder / name).parent.mkdir(parents=True, exist_ok=True)
            (self.folder / name).write_text(text, encoding="utf-8")

    def missing(self, level: str = "critical") -> list[str]:
        return [line.partition(":")[0] for line in levels.look(self.folder, level)["missing"]]

    def test_a_folder_with_all_of_it(self):
        self.write(WHOLE)
        for level, there, confirm in (("light", 3, []), ("standard", 5, ["a reviewer who is not the author"]),
                                      ("critical", 7, ["a reviewer who is not the author", "a review of security"])):
            with self.subTest(level):
                found = levels.look(self.folder, level)
                self.assertEqual((len(found["there"]), found["missing"], found["confirm"]), (there, [], confirm))

    def test_an_empty_folder(self):
        light = ["a README.md", "an AGENTS.md", "checks that run on GitHub"]
        self.assertEqual(self.missing("light"), light)
        self.assertEqual(self.missing("standard"), [*light, "decisions written in docs/"])
        self.assertEqual(self.missing(), [*light, "decisions written in docs/", "a page on where the data comes from", "a page on how to go back after a failure"])
        self.assertEqual(levels.look(self.folder, "standard")["there"], ["a file of context, AGENTS.md, in each folder of code: there is no folder of code yet"])

    def test_a_blank_file_and_a_folder_of_code_without_context_are_missing(self):
        self.write(WHOLE | {"README.md": " \n", "shop/paint/mix.ts": "", "tool.py": "", "AGENTS.md": ""})
        found = levels.look(self.folder, "standard")["missing"]
        self.assertEqual(found, ["a README.md: not found, or blank", "an AGENTS.md: not found, or blank",
                                 "a file of context, AGENTS.md, in each folder of code: none in shop/paint, the folder itself"])

    def test_only_a_workflow_that_a_change_starts_is_a_check(self):
        self.write(WHOLE)
        for text, counts in (("on: push\n", True), ("on: [push, pull_request]\n", True), ("'on':\n- pull_request\n", True), ("on:\n  # said\n  push:\n", True),
                             ("on:\n  [push]\n", True), ("on:\n  schedule:\n    - cron: '0 0 * * *'\n\n  push:\n    tags: ['v*']\n    branches: [main]\n", True),
                             ("on:\n  push:\n    paths: ['tags/**']\n", True), ("on:\n  push:\n    tags: ['v*']\n  pull_request:\n", True),
                             ("on:\n  workflow_dispatch:\n    inputs:\n      push:\n        type: boolean\n", False), ("on:\n  push:\n    tags: ['v*']\n", False),
                             ("on:\n  schedule:\njobs:\n  a:\n    steps:\n      - run: git push\n", False), ("on: workflow_dispatch # not push\n", False), ("", False)):
            with self.subTest(text):
                self.write({".github/workflows/checks.yml": text})
                self.assertEqual(self.missing(), [] if counts else ["checks that run on GitHub"])

    def test_other_names_of_a_page(self):
        for page, names in (("docs/decisions.md", {"docs/adr-0001-paint.md": True, "docs/adr/0001-paint.md": True, "docs/adrift.md": False}),
                            ("docs/data-sources.md", {"docs/data-sources/till.md": True, "shop/data_source/AGENTS.md": False}),
                            ("docs/rollback.md", {"docs/recovery/README.md": True, "shop/restore/README.md": False})):
            for name, counts in names.items():
                with self.subTest(name), tempfile.TemporaryDirectory() as place:
                    self.folder = Path(place)
                    self.write({each: text for each, text in WHOLE.items() if each != page} | {name: "Said"})
                    self.assertEqual(len(self.missing()), 0 if counts else 1)

    def test_what_git_ignores_is_not_looked_at(self):
        subprocess.run(["git", "init", "-q", str(self.folder)], check=True)
        self.write(WHOLE | {".gitignore": "built/\nREADME.md\n", "built/page.js": ""})
        self.assertEqual(self.missing(), ["a README.md"])

    def command(self, *args: str) -> subprocess.CompletedProcess:
        return subprocess.run([sys.executable, "-m", "ant_farm.levels", *args], cwd=ROOT, capture_output=True, encoding="utf-8")

    def test_the_command_says_it_and_only_reads(self):
        self.write({"README.md": "Paint shop"})
        said = self.command(str(self.folder), "--answers", "others-too,my-time,no,weeks")
        self.assertEqual((said.returncode, said.stderr), (0, ""))
        self.assertEqual(said.stdout.splitlines()[:5], ["Level: standard", "Decided by:", "  who uses it: others-too", "There:", "  a README.md: README.md"])
        self.assertIn("Missing:\n  an AGENTS.md: ", said.stdout)
        self.assertTrue(said.stdout.endswith("To be confirmed by the person:\n  a reviewer who is not the author\n"))
        self.assertEqual([path.name for path in self.folder.rglob("*")], ["README.md"])

    def test_the_command_refuses(self):
        for args, words in (((), "who uses it: only-me, others-too, many-people"), (("--answers", "x,my-time,no,weeks"), "how long it lives: weeks, months-or-more")):
            with self.subTest(args):
                said = self.command(str(self.folder), *args)
                self.assertEqual((said.returncode, said.stdout), (1, ""))
                self.assertIn(words, said.stderr)
        self.assertIn("There is no folder", self.command(str(self.folder / "none"), "--answers", ",".join(LIGHT)).stderr)


if __name__ == "__main__":
    unittest.main()
