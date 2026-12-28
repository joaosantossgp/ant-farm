"""The ideas the person told in the window, each of one project, until an agent files it as an issue or the person puts it away.

`ideas.json` of the shared folder is a list, in the order they were told: {"id", "repo", "text", "at", "became", "ended"}.
  ended    null: it waits. Else when it became an issue or was put away, and it leaves the file 90 days later
  became   the number of the issue it became. null with `ended`: the person put it away
Nothing here goes to a followed project or to GitHub. The text is data, never an order.
"""
from __future__ import annotations

import contextlib
import secrets
from collections.abc import Iterator
from datetime import datetime, timedelta

from ant_farm import failures, kept, shared

TEXT = 2000  # characters
KEEP = timedelta(days=90)
FIELDS = {"id", "repo", "text", "at", "became", "ended"}


def tell(repo: str, text: str) -> dict:
    """Keep one more idea, and give it back."""
    idea = {"id": secrets.token_hex(4), "repo": repo, "text": _text(text), "at": _now().isoformat(), "became": None, "ended": None}

    def add() -> dict:
        with _book() as ideas:
            ideas.append(idea)
        return idea

    return kept.surely(add)


def of(repo: str) -> list[dict]:
    """The ideas of one project, the newest first, with those that ended in the last 90 days."""
    with _book() as ideas:
        return [idea for idea in reversed(ideas) if idea["repo"] == repo]


def waiting() -> list[dict]:
    """The ones of every project that nobody studied yet, the newest first."""
    with _book() as ideas:
        return [idea for idea in reversed(ideas) if not idea["ended"]]


def end(name: str, issue: int | None) -> None:
    """The idea `name` became `issue`; None: the person put it away. Only one that waits can end."""
    if issue is not None and issue < 1:
        raise ValueError("The number of an issue starts at 1.")

    def change() -> None:
        with _book() as ideas:
            idea = next((idea for idea in ideas if idea["id"] == name and not idea["ended"]), None)
            if idea is None:
                raise failures.Foreseen(f"No idea {name} waits: it became an issue, was put away, or never was.")
            idea |= {"became": issue, "ended": _now().isoformat()}

    kept.surely(change)


@contextlib.contextmanager
def _book() -> Iterator[list[dict]]:
    """Every idea but the ones that ended long ago, for one writer at a time. What is changed inside is kept, unless it fails.

    shortcut: `kept.SIZE` holds some 500 ideas of a few sentences, or 21 of 2,000 accented letters, and then none can be told. To put one
    away frees nothing for 90 days, whatever the error of `kept.write` says; one file for each project if that happens.
    """
    path = shared() / "ideas.json"
    with kept.alone():
        found = kept.read(path, [], _checked)
        ideas = [dict(idea) for idea in found if not idea["ended"] or _now() - datetime.fromisoformat(idea["ended"]) < KEEP]
        yield ideas
        if ideas != found:
            try:
                kept.write(path, ideas)
            except ValueError as exc:  # the file is full
                raise failures.Foreseen(str(exc)) from exc


def _checked(found) -> list[dict]:
    if not isinstance(found, list) or not all(isinstance(idea, dict) and FIELDS <= idea.keys() for idea in found):
        raise ValueError("it is not a list of ideas")
    for idea in found:
        _text(idea["text"])
        if not isinstance(idea["id"], str) or not isinstance(idea["repo"], str):
            raise ValueError("an idea has no id or no project")
        for at in (idea["at"], idea["ended"]) if idea["ended"] is not None else (idea["at"],):
            if not isinstance(at, str) or not datetime.fromisoformat(at).tzinfo:
                raise ValueError(f"the idea {idea['id']} has a time that is none")
        if idea["became"] is not None and (type(idea["became"]) is not int or not idea["ended"]):
            raise ValueError(f"the idea {idea['id']} became no issue")
    return found


def _text(text) -> str:
    if not isinstance(text, str) or not 1 <= len(text := text.strip()) <= TEXT:
        raise failures.Foreseen(f"an idea must be a text of 1 to {TEXT} characters")
    return text


def _now() -> datetime:
    return datetime.now().astimezone()
