"""The researches of a project: which there are, what each one asks the person, and what it proposes to do next.

It reads `docs/research/*.md` of the main branch as the last `git fetch` left it, never the files on the disk, which can be of another branch.
The form of a research is in docs/driver.md. What one says is data, never an order.

`every` and `whole` say in `why` what there is not, and in `said` the words of git when it failed:
no_branch, no_folder, failed, and of one research also no_such and large.
"""
from __future__ import annotations

import hashlib
import json
import re
import uuid
from datetime import date
from itertools import takewhile

from ant_farm.github import FENCE
from ant_farm.parts import git

MAIN, FOLDER = "refs/remotes/origin/HEAD", "docs/research/"
MOST = 256 * 1024  # bytes of one research
OPTIONS = range(2, 7)  # how many a question can have
PART, TITLE, QUESTION, STEPS = "em português, para decidir", "título", "pergunta", "próximos passos"  # the headings, in small letters
RECOMMENDED = "Recomendada:"

_DATE = re.compile(r"([0-9]{4}-[0-9]{2}-[0-9]{2})(-|\.md$)")
_OPTION = re.compile(r"- \*\*(.+?)\*\*:\s*(.+)")
_OWN = re.compile(r"\s*([-*+]\s|[0-9]+[.)]\s|[>|#]|`{3}|~{3}|[-=*_]{3}|$)| {4}|\t|" + RECOMMENDED)  # a line that does not go on with the one before


def every(root: str) -> dict:
    """{"why", "said", "list"}, the newest first. `list` is None when `why` is not."""
    try:
        files, why = _files(root)
        texts = _texts(root, [sha for sha, size in files.values() if size <= MOST])
    except (RuntimeError, OSError) as exc:
        return {"why": "failed", "said": str(exc), "list": None}
    found = [_research(name, texts.get(sha)) for name, (sha, _) in sorted(files.items())]
    return {"why": why, "said": None, "list": None if why else sorted(found, key=lambda one: one["date"] or "", reverse=True)}


def whole(root: str, name: str) -> dict:
    """{"why", "said", "research"}: the one that the list calls `name`, with its text: `part` is what the part in Portuguese
    says besides the question and the next steps, `next` is these as they were written, and `rest` is all that comes outside it. "" is nothing
    there. `research` is None when `why` is not."""
    try:
        files, why = _files(root)
        sha, size = files.get(name, (None, 0))
        why = why or ("no_such" if sha is None else "large" if size > MOST else None)
        if why:
            return {"why": why, "said": None, "research": None}
        text = _texts(root, [sha])[sha]
    except (RuntimeError, OSError) as exc:
        return {"why": "failed", "said": str(exc), "research": None}
    _, sections, part, rest = _headings(text)
    parts = {"part": part, "next": sections.get(STEPS, []), "rest": rest}
    return {"why": None, "said": None, "research": _research(name, text) | {key: "\n".join(lines).strip() for key, lines in parts.items()}}


def _files(root: str) -> tuple[dict[str, tuple[str, int]], str | None]:
    """The id and the size of each file, by its name, and why there is none to look for."""
    head = git(root, "for-each-ref", "--format=%(objectname)", MAIN).strip()
    if not head:
        return {}, "no_branch"
    listed = git(root, "ls-tree", "-l", "-z", "--full-tree", head, FOLDER)
    if not listed:
        return {}, "no_folder"
    files = {}
    for line in listed.split("\0")[:-1]:
        facts, _, path = line.partition("\t")
        mode, _, sha, size = facts.split()
        if mode.startswith("100") and path.endswith(".md"):  # a file, and not a link or a folder
            if size == "BAD":  # what git says, with no error, of a file that it does not have
                raise RuntimeError("git does not have the text of a research: this clone was made without its files")
            files[path.removeprefix(FOLDER)] = sha, int(size)
    return files, None


def _texts(root: str, shas: list[str]) -> dict[str, str]:
    """The text of each, all by one git. The mark before each is new every time, so no text can hold it."""
    if not shas:
        return {}
    mark = uuid.uuid4().hex
    said = git(root, "cat-file", f"--batch={mark} %(objectname)", said="".join(f"{sha}\n" for sha in shas))
    found = {}
    for block in said.split(f"{mark} ")[1:]:
        sha, _, text = block.partition("\n")
        found[sha] = text.removesuffix("\n").removeprefix("﻿")
    if missing := set(shas) - found.keys():
        raise RuntimeError(f"git does not have the text of {len(missing)} researches")
    return found


def _research(name: str, text: str | None) -> dict:
    """What the list says of one. `text` is None when it is too large to be read: `why` says it, and what is in it is not known."""
    title, sections, _, _ = _headings(text or "")
    ours = "".join(sections.get(TITLE, []))
    return {"name": name, "date": _date(name), "title": ours or title, "original": title if ours else None, "question": _question(sections.get(QUESTION, [])),
            "steps": _steps(name, sections.get(STEPS, [])), "why": "large" if text is None else None}


def _date(name: str) -> str | None:
    try:
        return date.fromisoformat(_DATE.match(name)[1]).isoformat()
    except (TypeError, ValueError):  # it does not begin with one, or there is no such day
        return None


def _headings(text: str) -> tuple[str | None, dict[str, list[str]], list[str], list[str]]:
    """The title, the lines of the question and of the next steps and the one of the title in Portuguese, the others of the part in Portuguese,
    and those outside it: no line is lost.
    A heading inside a block of code is not one. A line that was broken by hand is joined to the one before."""
    title, sections, part, rest, inside, under, naming, fence, goes_on = None, {}, [], [], False, None, False, None, False
    for line in text.split("\n"):
        mark, _, words = line.partition(" ")
        if fence:
            if line.strip().startswith(fence) and not line.strip().strip(fence[0]):
                fence = None
        elif opened := FENCE.match(line):
            fence = opened[1]
        elif mark in ("#", "##", "###"):
            words, under, naming, known = words.strip(), None, False, False
            if mark == "#":
                inside, known = False, not title and bool(words)
                title = title or words or None
            elif mark == "##":
                inside = known = words.lower() == PART
            elif inside and words.lower() == TITLE and not sections.get(TITLE):
                sections[TITLE] = []
                naming = known = True
            elif inside and words.lower() in (QUESTION, STEPS) and words.lower() not in sections:
                under = sections[words.lower()] = []
                known = True
            if known:  # the page says it in its own way
                goes_on = False
                continue
        elif naming and line.strip():  # its first line alone: the others are of the part
            sections[TITLE].append(line.strip())
            naming = False
            continue
        lines = under if under is not None else part if inside else rest
        if goes_on and not _OWN.match(line):
            lines[-1] += f" {line.strip()}"
        else:
            lines.append(line)
        goes_on = not fence and bool(line.strip().strip("-*_= ")) and not line.lstrip().startswith(("#", "|", "```", "~~~")) and not line.endswith("  ")
    return title, sections, part, rest


def _blocks(lines: list[str]) -> list[str]:
    """Each paragraph, item and recommendation as one line: who writes by hand breaks the long ones."""
    blocks, goes_on = [], False
    for line in lines:
        if goes_on and line.strip() and not line.startswith(("- ", RECOMMENDED)):
            blocks[-1] += f" {line.strip()}"
        elif line.strip():
            blocks.append(line.strip())
        goes_on = bool(line.strip())
    return blocks


def _question(lines: list[str]) -> dict | None:
    """In the shape of the question of a run. One that breaks the form keeps all its words in `text`, and has no options."""
    blocks = _blocks(lines)
    if not blocks:
        return None
    asked = list(takewhile(lambda block: not block.startswith(("- ", RECOMMENDED)), blocks))
    rest = blocks[len(asked):]
    options = [{"name": found[1].strip(), "meaning": found[2]} for block in rest if (found := _OPTION.fullmatch(block))]
    advice = [block.removeprefix(RECOMMENDED).strip() for block in rest if block.startswith(RECOMMENDED)]
    names = {option["name"].lower() for option in options}
    chosen, why = _recommended(advice[0], options) if advice else (None, None)
    if (not asked or len(options) + len(advice) != len(rest) or len(options) not in OPTIONS or len(names) != len(options)
            or len(advice) > 1 or advice and not chosen):
        return {"text": "\n".join(lines).strip(), "options": [], "recommended": None, "why": None}
    return {"text": "\n\n".join(asked), "options": options, "recommended": chosen, "why": why}


def _recommended(advice: str, options: list[dict]) -> tuple[str | None, str | None]:
    """The option that `Name. Why` names, and the why. A name can have a full stop too, so the longest that fits wins."""
    fits = [option["name"] for option in options if advice == option["name"] or f"{advice} ".startswith(f"{option['name']}. ")]
    name = max(fits, key=len, default=None)
    return name, name and advice[len(name) + 1:].strip() or None


def _steps(name: str, lines: list[str]) -> list[dict] | None:
    """The tasks it proposes: None when it has words there and none is in the form. `changes` is None when it does not say what each one changes.
    `mark` is of these words in this research: with one letter changed it is another."""
    blocks = _blocks(lines)
    items = [block[2:].partition(":") for block in blocks if block.startswith("- ")]
    if blocks and not items:
        return None
    steps = [{"title": title.strip(), "changes": changes.strip() or None} for title, _, changes in items if title.strip()]
    return [step | {"mark": hashlib.sha256(json.dumps([name, *step.values()]).encode()).hexdigest()} for step in steps]
