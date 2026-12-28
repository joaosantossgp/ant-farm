"""The researches of a project, read from repositories made for the test. Every text here is invented."""
import os
import re
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from ant_farm import reports
from ant_farm.__main__ import Api

EXAMPLE = (Path(__file__).parent / "research.example.txt").read_text(encoding="utf-8")
NAME = "2026-12-28-settings.md"
OPTIONS = "- **A**: one\n- **B**: two\n"


def asking(question: str) -> str:
    return f"# T\n\n## Em português, para decidir\n\n### Pergunta\n\n{question}\n\n### Próximos passos\n\n- Do it: it is done\n"


class Researches(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(folder.cleanup)
        # Inside a hook git says by variables which repository to use: without this the test would write in the real one.
        clean = mock.patch.dict(os.environ, {name: value for name, value in os.environ.items() if not name.startswith("GIT_")}, clear=True)
        clean.start()
        self.addCleanup(clean.stop)
        self.root = Path(folder.name) / "main"
        self.root.mkdir()
        self.git("init", "-q", "-b", "main")
        self.git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main")

    def git(self, *args):
        subprocess.run(["git", "-C", str(self.root), "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "maintenance.auto=false",
                        "-c", "core.autocrlf=false", *args], check=True, capture_output=True)

    def put(self, files: dict[str, str | bytes]) -> None:
        for name, text in files.items():
            (self.root / name).parent.mkdir(parents=True, exist_ok=True)
            (self.root / name).write_bytes(text if isinstance(text, bytes) else text.encode())

    def fetched(self, files: dict[str, str | bytes]) -> None:
        self.put(files)
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "x")
        self.git("update-ref", "refs/remotes/origin/main", "HEAD")

    def every(self) -> list[dict]:
        answer = reports.every(str(self.root))
        self.assertEqual((answer["why"], answer["said"]), (None, None))
        return answer["list"]

    def test_a_whole_research(self):
        self.fetched({f"docs/research/{NAME}": EXAMPLE})
        found = {
            "name": NAME, "date": "2026-12-28", "title": "Where a small program keeps its settings", "original": None, "why": None,
            "question": {
                "text": "Onde ficam as preferências do programa?",
                "options": [
                    {"name": "Arquivo simples", "meaning": "um arquivo que dá para abrir e corrigir; dois programas não podem escrever juntos"},
                    {"name": "Banco pequeno", "meaning": "aguenta dois programas ao mesmo tempo; para corrigir é preciso outra ferramenta"}],
                "recommended": "Arquivo simples", "why": "Só um programa escreve hoje, e quem usa consegue corrigir sozinho."},
            "steps": [
                {"title": "Passar as preferências para o arquivo", "changes": "a pessoa abre e corrige sem ajuda"},
                {"title": "Avisar quando o arquivo está errado", "changes": "um erro de digitação aparece com a linha, e o programa abre assim mesmo"}]}
        marks = [step["mark"] for step in self.every()[0]["steps"]]
        self.assertTrue(len(set(marks)) == 2 and all(re.fullmatch("[0-9a-f]{64}", mark) for mark in marks))
        found["steps"] = [step | {"mark": mark} for step, mark in zip(found["steps"], marks)]
        self.assertEqual(self.every(), [found])
        api = Api(Path("none.json"))
        api._projects = [mock.Mock(config={"root": str(self.root)})]
        self.assertEqual(api.researches({"project": 0}), {"why": None, "said": None, "list": [found]})
        one = api.research({"project": 0, "name": NAME})["research"]
        self.assertEqual({key: one[key] for key in found}, found)
        self.assertEqual(one.keys() - found.keys(), {"part", "next", "rest"})
        self.assertRegex(one["part"], r"^O programa guarda .* do projeto, resolve o mesmo .* ao mesmo tempo\.$")
        self.assertRegex(one["next"], r"^- Passar .*\n- Avisar .* abre assim mesmo$")
        self.assertRegex(one["rest"], r"(?s)^## Question\n.*\n\| Text file \|.*\n\| Small .*\n2\. \[When .*2026-12-28$")

    def test_the_newest_first_and_one_with_the_title_alone(self):
        self.fetched({
            "docs/research/2026-01-02-old.md": "# Old\n", "docs/research/2026-03-04-new.md": b"\xef\xbb\xbf# New\r\n\r\nWords\r\n",
            "docs/research/2026-02-31-no-such-day.md": "no title", "docs/research/ação.md": "# By hand",
            "docs/research/notes.txt": "# Not one", "docs/research/more/2026-05-05-inside.md": "# Not one"})
        self.assertEqual([(one["name"], one["date"], one["title"]) for one in self.every()], [
            ("2026-03-04-new.md", "2026-03-04", "New"), ("2026-01-02-old.md", "2026-01-02", "Old"),
            ("2026-02-31-no-such-day.md", None, None), ("ação.md", None, "By hand")])
        self.assertEqual({(one["question"], len(one["steps"]), one["why"]) for one in self.every()}, {(None, 0, None)})
        self.assertEqual(reports.whole(str(self.root), "ação.md")["research"]["title"], "By hand")

    def test_what_is_only_in_the_working_copy_is_not_read(self):
        self.fetched({"docs/research/a.md": "# Fetched"})
        self.put({"docs/research/a.md": "# Changed here", "docs/research/b.md": "# Only here"})
        self.assertEqual([one["title"] for one in self.every()], ["Fetched"])
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "not fetched")
        self.assertEqual([one["title"] for one in self.every()], ["Fetched"])

    def test_only_a_name_of_the_list_is_read(self):
        self.fetched({"docs/research/a.md": "# A", "docs/other.md": "# Other"})
        for name in ("b.md", "../other.md", "docs/other.md", "a", "", "--help"):
            with self.subTest(name):
                self.assertEqual(reports.whole(str(self.root), name), {"why": "no_such", "said": None, "research": None})

    def test_one_that_is_too_large_is_said(self):
        self.fetched({"docs/research/a.md": b"# A\n".ljust(reports.MOST, b"x"), "docs/research/b.md": b"# B\n".ljust(reports.MOST + 1, b"x")})
        self.assertEqual([(one["name"], one["title"], one["why"]) for one in self.every()], [("a.md", "A", None), ("b.md", None, "large")])
        self.assertEqual(reports.whole(str(self.root), "a.md")["research"]["rest"], "x" * (reports.MOST - 4))
        self.assertEqual(reports.whole(str(self.root), "b.md"), {"why": "large", "said": None, "research": None})

    def test_no_branch_no_folder_and_a_git_that_fails_are_not_an_empty_list(self):
        root = str(self.root)
        self.assertEqual(reports.every(root), {"why": "no_branch", "said": None, "list": None})
        self.fetched({"docs/a.md": "# A"})
        self.put({"docs/research/b.md": "# Only here"})
        self.assertEqual(reports.every(root), {"why": "no_folder", "said": None, "list": None})
        self.assertEqual(reports.whole(root, "b.md"), {"why": "no_folder", "said": None, "research": None})
        gone = str(self.root / "gone")
        for answer in (reports.every(gone), reports.whole(gone, "b.md")):
            self.assertEqual((answer["why"], answer.get("list", answer.get("research"))), ("failed", None))
            self.assertIn("gone", answer["said"])
        with mock.patch("ant_farm.github.run", side_effect=FileNotFoundError("no git")):
            self.assertEqual(reports.every(root), {"why": "failed", "said": "no git", "list": None})

    def test_a_clone_without_the_files_says_that_it_failed(self):
        self.fetched({"docs/research/a.md": "# A"})
        self.git("config", "uploadpack.allowFilter", "true")
        clone = self.root.parent / "clone"
        self.git("clone", "-q", "--no-checkout", "--filter=blob:none", self.root.as_uri(), str(clone))
        for answer in (reports.every(str(clone)), reports.whole(str(clone), "a.md")):
            self.assertEqual((answer["why"], answer.get("list", answer.get("research"))), ("failed", None))
            self.assertIn("without its files", answer["said"])

    def test_a_text_that_looks_like_what_git_says_stays_in_its_file(self):
        self.fetched({"docs/research/a.md": f"# A\n\n{'0' * 40} blob 3\n", "docs/research/b.md": "# B"})
        self.assertEqual([one["title"] for one in self.every()], ["A", "B"])


class Form(unittest.TestCase):
    def read(self, text: str) -> dict:
        return reports._research(NAME, text)

    def test_a_question_that_breaks_the_form_comes_as_text(self):
        for name, question in (
                ("no options", "Which one?\n\nIt matters."), ("one option", "Which?\n\n- **A**: one"),
                ("seven", "Which?\n\n" + "".join(f"- **{one}**: x\n" for one in "ABCDEFG").strip()),
                ("another recommended", f"Which?\n\n{OPTIONS}\nRecomendada: C. Because."), ("the beginning of a name", f"Which?\n\n{OPTIONS}\nRecomendada: Another. Why."),
                ("two recommended", f"Which?\n\n{OPTIONS}\nRecomendada: A. x\n\nRecomendada: B. y"), ("the same name twice", "Which?\n\n- **A**: one\n- **a**: two"),
                ("an option of another form", f"Which?\n\n{OPTIONS}- C: three"), ("words after the options", f"Which?\n\n{OPTIONS}\nAnd more."),
                ("no words before the options", OPTIONS.strip())):
            with self.subTest(name):
                found = self.read(asking(question))
                self.assertEqual(found["question"], {"text": question, "options": [], "recommended": None, "why": None})
                self.assertEqual((found["title"], len(found["steps"])), ("T", 1))

    def test_a_question_without_a_recommendation_and_with_the_most_options(self):
        found = self.read(asking("Which?\n\n" + "".join(f"- **{one}**: x\n" for one in "ABCDEF")))["question"]
        self.assertEqual((found["text"], len(found["options"]), found["recommended"], found["why"]), ("Which?", 6, None, None))

    def test_a_name_with_a_full_stop_and_a_recommendation_without_its_why(self):
        options = "Which?\n\n- **Version 2**: x\n- **Version 2. Beta**: y\n\nRecomendada: "
        for advice, chosen, why in (("Version 2. It works.", "Version 2", "It works."), ("Version 2. Beta. It is new.", "Version 2. Beta", "It is new."),
                                    ("Version 2.", "Version 2", None), ("Version 2", "Version 2", None)):
            with self.subTest(advice):
                found = self.read(asking(options + advice))["question"]
                self.assertEqual((found["recommended"], found["why"]), (chosen, why))

    def test_long_lines_that_were_broken_by_hand_are_one(self):
        found = self.read(asking("Which\none?\n\n- **A**: one\n  and more\n- **B**: two\n\nRecomendada: A. It\nworks."))["question"]
        self.assertEqual((found["text"], found["options"][0]["meaning"], found["why"]), ("Which one?", "one and more", "It works."))

    def test_only_the_headings_of_the_part_in_portuguese_count(self):
        text = "```\n# not a title\n```\n# T\n\n### Pergunta\n\nBefore?\n\n## Em português, para decidir\n\n~~~\n### Pergunta\n~~~\n\n## Question\n\n### Próximos passos\n\n- Not one: x\n"
        found = self.read(text)
        self.assertEqual((found["title"], found["question"], found["steps"]), ("T", None, []))

    def test_no_line_is_lost_and_only_one_broken_by_hand_is_joined(self):
        part = "One\ntwo\n\n- a\n  b\n- c\n\n### Custo\n\nLow.\n\n### Pergunta\n\nWhich?\n\n### Pergunta\n\nAgain?"
        rest = "## More\nx\n```\na\nb\n```\nafter\n| a |\n| b |\nend  \nnew\n1. one\n2. two\n---\n> said\n* * *\nunder\n===\nlast"
        title, sections, inside, outside = reports._headings(f"Before\n# T\n## Em português, para decidir\n{part}\n{rest}\n# Another")
        self.assertEqual((title, sections), ("T", {"pergunta": ["", "Which?", ""]}))
        self.assertEqual("\n".join(inside), "One two\n\n- a b\n- c\n\n### Custo\n\nLow.\n\n### Pergunta\n\nAgain?")
        self.assertEqual("\n".join(outside), f"Before\n{rest}\n# Another")

    def test_the_title_in_portuguese_goes_before_the_one_of_the_file(self):
        start, title = "# Doors\n\n## Em português, para decidir\n\n", "### Título\n\nAs portas\n"
        for name, text, found in (
                ("both", start + title, ("As portas", "Doors")), ("none", f"{start}Words.", ("Doors", None)), ("empty", f"{start}### Título\n\n### Custo\n\nLow.", ("Doors", None)),
                ("the first", f"{start}{title}\n### Título\n\nOutras", ("As portas", "Doors")), ("no title of the file", start.removeprefix("# Doors") + title, ("As portas", None)),
                ("outside the part", f"# Doors\n\n{title}", ("Doors", None)), ("in a block", f"{start}```\n{title}```\n", ("Doors", None))):
            with self.subTest(name):
                research = self.read(text)
                self.assertEqual((research["title"], research["original"]), found)
        _, _, inside, _ = reports._headings(f"{start}{title}Uma frase.\n\n### Título\n\nOutras")
        self.assertEqual("\n".join(inside).strip(), "Uma frase.\n\n### Título\n\nOutras")  # no other line is lost

    def test_a_step_that_does_not_say_what_changes(self):
        text = "# T\n## Em português, para decidir\n### Próximos passos\n- Do it\n- Look: at https://example.com\n"
        steps = self.read(text)["steps"]
        self.assertEqual([(step["title"], step["changes"]) for step in steps], [("Do it", None), ("Look", "at https://example.com")])
        self.assertNotEqual(steps[0]["mark"], reports._research("another.md", text)["steps"][0]["mark"])

    def test_steps_in_another_form_are_not_the_same_as_none(self):
        start = "# T\n## Em português, para decidir\n### Próximos passos\n"
        for words, steps in (("1. Do it: done\n", None), ("* Do it: done\n", None), ("Nothing yet.", None), ("\n", [])):
            with self.subTest(words):
                self.assertEqual(self.read(start + words)["steps"], steps)


if __name__ == "__main__":
    unittest.main()
