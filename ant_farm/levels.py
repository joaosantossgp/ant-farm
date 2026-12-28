"""The level of a project, and what its folder lacks for it: python -m ant_farm.levels FOLDER --answers a,b,c,d

By the rule of the owner alone (2026-12-27, #25), without an AI, and it only reads. Each answer has its level and the heaviest one wins.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path, PurePosixPath

from ant_farm import parts

LEVELS = ("light", "standard", "critical")  # each asks for what the ones before it ask, too
# In the order of --answers
QUESTIONS = {
    "who uses it": {"only-me": "light", "others-too": "standard", "many-people": "critical"},
    "what a mistake costs": {"my-time": "light", "time-of-others-or-redo": "standard", "money-or-trust": "critical"},
    "whether it touches money or private data": {"no": "light", "yes": "critical"},
    "how long it lives": {"weeks": "light", "months-or-more": "standard"},
}
# shortcut: a folder with only other kinds of file is not seen as code, add the ending when a project has one
CODE = (".c", ".cpp", ".cs", ".go", ".h", ".java", ".js", ".jsx", ".kt", ".mjs", ".php", ".ps1", ".py", ".rb", ".rs", ".sh", ".sql", ".svelte", ".swift", ".ts", ".tsx", ".vue")


def _named(pattern: str, lacks: str):
    """Looks for a file with this name that is not blank. What it says is a file, and not what is written there."""
    def look(folder: Path, files: list[str]) -> tuple[bool, str]:
        found = next((name for name in files if re.fullmatch(pattern, name, re.IGNORECASE) and (folder / name).read_bytes().strip()), None)
        return found is not None, found or lacks
    return look


def _page(words: str, like: str):
    """A page with these words in its name or, only in docs/, in the name of its folder: elsewhere that is a folder of code."""
    return _named(rf"((.+/)?[^/]*{words}[^/]*|docs/(.+/)?[^/]*{words}[^/]*/.+)\.md", f"no page with such a name, like {like}")


def _events(on: str) -> list[str]:
    """What is under `on:` of a workflow, one text for each event, with its name first."""
    if re.match(r"\s*[\[{]| *\S", on):
        # shortcut: in {braces} an inner name counts as an event too, read it as YAML when a project writes it so
        return re.split(r"[\s\[\]{},]+", on)
    first = re.search(r"^ *(?=\S)", on, re.MULTILINE)
    return re.split(rf"^{first[0]}(?=\S)", on, flags=re.MULTILINE) if first else []


def _by_a_change(event: str) -> bool:
    """A push with tags and no branches starts only for a tag."""
    return bool(re.match(r"""(- *)?["']?(pull_request|push)\b""", event)
                and (re.search(r"\bbranches(-ignore)?\s*:", event) or not re.search(r"\btags(-ignore)?\s*:", event)))


def _checks(folder: Path, files: list[str]) -> tuple[bool, str]:
    """A workflow that a pull request or a push starts. That it checks something useful is not seen."""
    for name in files:
        if re.fullmatch(r"\.github/workflows/[^/]+\.ya?ml", name):
            text = re.sub(r"#.*", "", (folder / name).read_text(encoding="utf-8", errors="replace"))
            starts = re.search(r"""^(?:on|"on"|'on')\s*:(.*?)(?=^[^\s-]|\Z)""", text, re.DOTALL | re.MULTILINE)
            if starts and any(map(_by_a_change, _events(starts[1]))):
                return True, name
    return False, "no file in .github/workflows starts with a pull request or a push"


def _contexts(folder: Path, files: list[str]) -> tuple[bool, str]:
    paths = [PurePosixPath(name) for name in files]
    code = {path.parent for path in paths if path.suffix.lower() in CODE}
    told = {path.parent for path in paths if path.name.lower() == "agents.md" and (folder / path).read_bytes().strip()}
    if without := sorted("the folder itself" if place == PurePosixPath(".") else str(place) for place in code - told):
        return False, f"none in {', '.join(without)}"
    return True, f"{len(code)} with code" if code else "there is no folder of code yet"


# What each level adds: the words, and who looks. None: a program cannot see it, so the person confirms it.
ASKS = {
    "light": (
        ("a README.md", _named(r"README\.md", "not found, or blank")),
        ("an AGENTS.md", _named(r"AGENTS\.md", "not found, or blank")),
        ("checks that run on GitHub", _checks),
    ),
    "standard": (
        ("decisions written in docs/", _named(r"docs/(.+/)?([^/]*decision[^/]*|adrs?([-_][^/]*)?)(/.+)?\.md", "no page with such a name, like docs/decisions.md")),
        ("a file of context, AGENTS.md, in each folder of code", _contexts),
        ("a reviewer who is not the author", None),
    ),
    "critical": (
        ("a page on where the data comes from", _page(r"data[-_ ]?sources?", "docs/data-sources.md")),
        ("a page on how to go back after a failure", _page(r"(roll[-_ ]?back|recover|restor|go(ing)?[-_ ]back)", "docs/rollback.md")),
        ("a review of security", None),
    ),
}


def level(answers: list[str]) -> tuple[str, list[str]]:
    """The heaviest level, and each answer that has it. One that is missing or not in the list is refused: there is no level by default."""
    if len(answers) != len(QUESTIONS) or any(answer not in of for answer, of in zip(answers, QUESTIONS.values())):
        raise ValueError("Give one answer to each question, in this order, with commas between them:\n"
                         + "\n".join(f"  {question}: {', '.join(of)}" for question, of in QUESTIONS.items()))
    given = [(of[answer], f"{question}: {answer}") for answer, (question, of) in zip(answers, QUESTIONS.items())]
    heaviest = max((each for each, _ in given), key=LEVELS.index)
    return heaviest, [said for each, said in given if each == heaviest]


def look(folder: Path, wanted: str) -> dict[str, list[str]]:
    """What the level asks for, as `there`, `missing` and `confirm`: what only the person can say."""
    files, found = _files(folder), {"there": [], "missing": [], "confirm": []}
    for each in LEVELS[:LEVELS.index(wanted) + 1]:
        for words, looks in ASKS[each]:
            if looks is None:
                found["confirm"].append(words)
            else:
                there, detail = looks(folder, files)
                found["there" if there else "missing"].append(f"{words}: {detail}")
    return found


def _files(folder: Path) -> list[str]:
    """What git follows or would follow, so nothing installed or built. Without git, every file."""
    try:
        names = parts.git(str(folder), "ls-files", "-coz", "--exclude-standard").split("\0")
    except RuntimeError as exc:
        if "not a git repository" not in str(exc):
            raise
        names = [path.relative_to(folder).as_posix() for path in folder.rglob("*")]
    return sorted({name for name in names if (folder / name).is_file()})


def main() -> int:
    parser = argparse.ArgumentParser(prog="python -m ant_farm.levels", description="Say the level of a project, and what its folder lacks for it.")
    parser.add_argument("folder", type=Path, metavar="FOLDER")
    parser.add_argument("--answers", default="", metavar="a,b,c,d", help="; ".join(f"{question}: {', '.join(of)}" for question, of in QUESTIONS.items()))
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # a name of a file can have any letter
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    try:
        wanted, decided = level([answer.strip() for answer in args.answers.split(",")])
        if not args.folder.is_dir():
            raise ValueError(f"There is no folder {args.folder}")
        found = look(args.folder, wanted)
    except (ValueError, RuntimeError, OSError) as exc:
        print(exc, file=sys.stderr)
        return 1
    print(f"Level: {wanted}")
    for title, lines in (("Decided by", decided), ("There", found["there"]), ("Missing", found["missing"]), ("To be confirmed by the person", found["confirm"])):
        print("\n".join([f"{title}:", *(f"  {line}" for line in lines or ["nothing"])]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
