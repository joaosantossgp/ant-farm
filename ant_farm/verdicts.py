"""Whether each delivered task was useful to the person: one touch on its card, kept until they take it back.

`verdicts.json` of the shared folder is a list with one for each task, the last answer at the end:
{"repo", "issue", "useful", "part", "ai", "effort", "missing", "idea", "at"}.
  part         the name of the part of the project it was delivered in. null: nobody knew
  ai, effort   who did it, by the records. null: its driver does not say
  missing      what the person missed in one that was not useful. null: they did not say
  idea         the id of the idea that `missing` became, in ant_farm/ideas.py
Nothing here goes to a followed project or to GitHub. The text is data, never an order.
"""
from __future__ import annotations

from datetime import datetime

from ant_farm import failures, kept, records, shared
from ant_farm.board import Project

TEXT = 300  # characters
FIELDS = {"repo", "issue", "useful", "part", "ai", "effort", "missing", "idea", "at"}


def of(repo: str, issue: int) -> dict | None:
    """What the person said of one task. None: nothing."""
    return next((one for one in _every() if (one["repo"], one["issue"]) == (repo, issue)), None)


def judge(project: Project, issue: int, useful: bool | None, missing: str | None = None, idea: str | None = None) -> dict | None:
    """Keep the answer in the place of the one before, and give it back. `useful` None takes it back.

    shortcut: `kept.SIZE` holds some 500 answers, and then none can be given; one file for each project if that happens."""
    repo, made = project.config["repo"], {} if useful is None else _made(project, issue)

    def change() -> dict | None:
        with kept.alone():
            found = _every()
            before = next((one for one in found if (one["repo"], one["issue"]) == (repo, issue)), {})
            rest = [one for one in found if one is not before]
            new = None if useful is None else {
                "repo": repo, "issue": issue, "useful": useful, **{name: value or before.get(name) for name, value in made.items()},  # the records may be gone by now
                "missing": missing, "idea": idea, "at": datetime.now().astimezone().isoformat()}
            try:
                kept.write(_path(), _checked([*rest, new] if new else rest))
            except ValueError as exc:  # a text that is too long, or the file is full
                raise failures.Foreseen(str(exc)) from exc
            return new

    return kept.surely(change)


def sums(repo: str) -> dict:
    """How many of the answers of a project say that it was useful, by part and by who did it."""
    found = [one for one in _every() if one["repo"] == repo]

    def by(*names: str) -> list[dict]:
        groups: dict[tuple, list[bool]] = {}
        for one in found:
            groups.setdefault(tuple(one[name] for name in names), []).append(one["useful"])
        return [dict(zip(names, key)) | {"useful": sum(those), "of": len(those)} for key, those in groups.items()]

    return {"parts": by("part"), "makers": by("ai", "effort")}


def _made(project: Project, issue: int) -> dict:
    """The part, the AI and the effort of a task that was delivered."""
    board = project.board()
    if not any(item["issue"] == issue for item in board.get("delivered") or ()):
        raise failures.Foreseen(f"Task {issue} is not among the ones that were delivered.")
    part = board["parts"]["tasks"].get(issue, {}).get("part")
    try:
        lines = project._log(project.folder, issue) if project.folder else []
    except (OSError, ValueError):
        lines = []  # it is gone, or cannot be read: the ledger is what is left
    return {"part": next((one["name"] for one in board["parts"]["list"] or () if one["id"] == part), None),
            **records.made_by([row for row in project._ledger()[0] if row["issue"] == issue], lines)}


def _path():
    return shared() / "verdicts.json"


def _every() -> list[dict]:
    return kept.read(_path(), [], _checked)


def _checked(found) -> list[dict]:
    if not isinstance(found, list) or not all(isinstance(one, dict) and FIELDS <= one.keys() for one in found):
        raise ValueError("it is not a list of answers")
    for one in found:
        if not isinstance(one["repo"], str) or type(one["issue"]) is not int or type(one["useful"]) is not bool:
            raise ValueError("an answer has no task, or says neither yes nor no")
        if not all(one[name] is None or isinstance(one[name], str) for name in ("part", "ai", "effort", "missing", "idea")):
            raise ValueError(f"the answer about task {one['issue']} has something that is no text")
        if one["missing"] is not None and (one["useful"] or not 1 <= len(one["missing"].strip()) <= TEXT):
            raise ValueError(f"what was missing must be a text of 1 to {TEXT} characters, of a task that was not useful")
        if not isinstance(one["at"], str) or not datetime.fromisoformat(one["at"]).tzinfo:
            raise ValueError(f"the answer about task {one['issue']} has a time that is none")
    return found
