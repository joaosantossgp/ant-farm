"""What the person does to a task from the window: puts it first, starts it, answers it, stops it, lets it in. And files one:
a next step of a research. And turns the queue of a project on or off: `turn_queue`, which keeps nothing in the file below.

`act` is one click. What it left is kept in `acts.json` of the shared folder, which every window of this computer reads and
writes, one at a time: so nothing is sent twice, and an act goes on being looked at after its answer. An entry, by its `step`:
  line      waits for its turn: no more runs at once than its project and the computer allow, in the order of the clicks. With `not_before`:
            the driver refused it for the plan limit or for want of room, and until then the others go before. `beside`: the tasks that ran
            in its project at that refusal; when one of them ends it does not wait for that hour
  opened    the driver was opened for it, as `pid`, at `moved`, and did not say yet that it has the task. `asked`: the click that had put it
            in the line, from which its day counts if it goes back there: for an answer that is tried again, not `at`
  told      a stop lies in the folder of commands of the driver, or an answer that no start of the driver took. `because` in the `why`
            of that answer: what kept the last try
  held      an answer to a task without a run, before its comment: the person can still call it back until `not_before`. Its text is in
            `answers/<id>.json` until it goes. The one to a run waits the same time in the line
  sending   its comment, or the issue of a step, is on the way to GitHub; `label`: the comment is there, and the label is on its way off
  None      it ended, as `state` and `why` say. `known`: the person saw that this start was refused, or asked for the task again,
            or the driver took it since the click
An answer has the `version` of the question it is for, when that is in a comment (`_comments` in ant_farm/github.py).
The entry of a step has none of its text: `said` is the mark of its words (ant_farm/reports.py), and `issue` is 0 until it has one.
A command is `commands/inbox/<id>.json` in the records of the project. The driver moves it to `taken` and answers in `receipts`.
The states and the codes of `why` are in ui/src/lib/bridge.ts.
"""
from __future__ import annotations

import contextlib
import ctypes
import hashlib
import json
import os
import re
import secrets
import subprocess
import sys
import threading
import time
import unicodedata
from collections.abc import Iterator
from datetime import datetime, timedelta, timezone
from pathlib import Path

from ant_farm import asking, failures, github, kept, records, reports, settings, shared, usage
from ant_farm.board import Project, _active, _running, _saved, _split, _waits, opened_queues

TEXT_LIMIT = 10_000  # characters: the driver takes no more
TITLE_LIMIT = 256  # characters: GitHub takes no more
FILED = 100  # shortcut: the steps whose task is remembered here; an older one shows its button again, and a click finds the task on GitHub
DAY = 24 * 3600
CLOSE_S = 10  # how long the program stays, with its window gone, for the answers that did not go yet
BACK_S = 10  # an answer goes this long after its click: until then the person can call it back
OLD_S = {"line": DAY, "opened": 120, "sending": 90, "label": 90}  # how long a step may take before nobody knows, or it is over
OPENS_S = 3600  # a driver that works has its lock by then: after it, the number of its process may be of any other program
DIED_S = 300  # a command that the driver took this long ago is over, once that driver is gone without a receipt
LOST_S = 60  # a comment that is not on GitHub this long after it was sent never got there
AGAIN_S = 30 * 60  # a start refused for the plan limit is tried again this long after, when nobody said when the limit renews
# Why the driver had no room for one more run, by words of its line in the log, and how long after that it is asked again if no run ends before.
ROOM = (("shares ", "shares_file", AGAIN_S), ("place is taken", "no_place", AGAIN_S), ("memory", "low_memory", 5 * 60))
LOOK_S = 5  # how often the window looks at the line
OPEN = ("sent", "unknown")
FIELDS = {"id", "at", "moved", "repo", "root", "folder", "issue", "kind", "said", "conversation", "pr", "since", "seen", "pid", "round", "step", "state", "why"}
# What each kind brings besides the project and the issue.
KINDS = {"first": set(), "start": set(), "stop": set(), "answer": {"text", "conversation", "since", "version"}, "let_in": {"pr", "commit"}, "file": {"research", "mark"},
         "again": {"act"}, "back": {"act"}}  # no acts of their own: `act` is the id of an answer that waits for the driver, or that the person calls back
# What each click on a queue brings besides the project.
TURNS = {"on": {"at_once", "until"}, "change": {"at_once", "until"}, "off": set()}
# The reasons of the driver, by words that are in them. The page never gets the text itself.
RECEIPTS = (("task is over", "over"), ("already ended", "over"), ("already merged", "merged"), ("another author session", "other_session"),
            ("no author session", "no_session"), ("was not running", "not_running"))
_user = ctypes.WinDLL("user32")
_dialog = threading.Lock()


class Refused(Exception):
    def __init__(self, code: str, **more) -> None:
        super().__init__(code)
        self.why = {"code": code} | more


def act(projects: list[Project], config: Path, asked: dict) -> dict:
    """Do what one click asks, and say its first state. Raises ValueError for what no page of ours asks."""
    project, entry, text = _entry(projects, asked)
    if entry["kind"] in ("again", "back"):
        return kept.surely(lambda: (_again if entry["kind"] == "again" else _back)(projects, project, asked))
    try:
        if entry["kind"] == "first":
            _first(project, config, entry["issue"])
            return _view(projects, entry | {"state": "done"}, [])
        if entry["kind"] == "answer":
            _check_text(text)
        with _book() as entries:
            taken_back = entry["kind"] == "stop" and _take_back(entries, entry)
            twin = _twin(entries, entry)
        if taken_back:
            return _view(projects, entry | {"state": "done"}, [])
        facts = None
        if not twin:
            facts = _step(project, entry, asked["research"]) if entry["kind"] == "file" else _check(project, entry)
            if entry["kind"] == "let_in":
                _ask(project, entry, facts)
        return kept.surely(lambda: _go(projects, project, twin or entry, not twin, text, facts))
    except Refused as no:
        why = no.why
    except (OSError, ValueError) as exc:
        print(f"An act could not be kept: {exc!r}", file=sys.stderr)
        failures.caught(exc)
        why = {"code": "disk"}
    return _view(projects, entry | {"step": None, "state": "refused", "why": why}, [])


def every(projects: list[Project]) -> list[dict]:
    """The acts of these projects that are on their way, ended in the last day, are still `_unsaid` or filed a step, the newest first."""
    with _book() as entries:
        return [_view(projects, entry, entries) for entry in reversed(entries) if _project(projects, entry)]


def saw(act_id: str) -> None:
    """The person saw that this start was refused: no nest says it any more."""
    def mark() -> None:
        with _book() as entries:
            for entry in entries:
                if entry["id"] == act_id and _unsaid(entry):
                    entry |= {"known": True, "moved": _now().isoformat()}  # its card tells it for one day more

    kept.surely(mark)


def _unsaid(entry: dict) -> bool:
    """A start refused after its click that the person may not know of. What they took back themselves is not one."""
    return (entry["kind"], entry["state"]) == ("start", "refused") and entry["why"]["code"] != "taken_back" and not entry.get("known")


def tend(projects: list[Project], closed: threading.Event) -> None:
    """While the window is open: give each of the line its turn, and find out what is not known."""
    while not closed.wait(LOOK_S):
        try:
            if any(entry["step"] in ("line", "opened", "held", "sending", "label") for entry in _load()):  # one that was opened may come back to the line
                look_after(projects)
        except Exception as exc:  # the next look must still come
            print(f"The line of acts failed: {exc!r}", file=sys.stderr)
            failures.caught(exc)


def look_after(projects: list[Project]) -> None:
    _turn(projects)  # first: a GitHub that hangs in what follows holds nobody's turn
    _send(projects)
    with _book() as entries:
        lost = [entry for entry in entries if entry["step"] in ("sending", "label") and entry["state"] == "unknown" and _age(entry["moved"]) > LOST_S]
    for entry in lost:
        if project := _project(projects, entry):
            (_find_filed if entry["kind"] == "file" else _find_comment)(project, entry)


def close(projects: list[Project], tending: threading.Thread) -> None:
    """The window closes: nobody can call an answer back any more, so each goes now, after what `tending` is at. One that does not go in
    `CLOSE_S` stays in the book, and the next window goes on with it."""
    def rest() -> None:
        tending.join()
        with _book() as entries:
            held = [entry for entry in entries if _is_held(entry)]
            for entry in held:
                entry["not_before"] = _now().isoformat()
        for _ in held:  # each opens one driver
            _turn(projects)
        if held:
            _send(projects)

    last = threading.Thread(target=rest, daemon=True)  # Python waits for no daemon
    last.start()
    last.join(CLOSE_S)


# The book of the acts.

def _load() -> list[dict]:
    return kept.read(shared() / "acts.json", [], _checked)


def _checked(found) -> list[dict]:
    if not isinstance(found, list) or not all(isinstance(entry, dict) and FIELDS <= entry.keys() for entry in found):
        raise ValueError("it is not a list of acts")
    return found


def _save(entries: list[dict]) -> None:
    kept.write(shared() / "acts.json", entries)


@contextlib.contextmanager
def _book() -> Iterator[list[dict]]:
    """Every act, as things stand now, for one window at a time. What is changed inside is kept, unless it fails."""
    with kept.alone():
        entries = _load()
        before = json.dumps(entries)
        for entry in entries:
            if entry["state"] in OPEN:
                _settle(entry)
            if _unsaid(entry) and _went_on(entry | {"moved": entry["at"]}):  # the driver took it since the click, maybe before the refusal
                entry["known"] = True
        filed = [entry["id"] for entry in entries if (entry["kind"], entry["state"]) == ("file", "done")][-FILED:]
        entries[:] = [entry for entry in entries if entry["id"] in filed or _age(entry["moved"]) < (7 * DAY if entry["state"] in OPEN or _unsaid(entry) else DAY)]
        yield entries
        if json.dumps(entries) != before:
            _save(entries)


def _put(entry: dict, state: str, code: str | None, step: str | None = None) -> dict:
    entry |= {"state": state, "why": code and {"code": code}}
    if entry["step"] != step:
        entry |= {"step": step, "moved": _now().isoformat()}
        for old in ("not_before", "beside"):  # that wait is over: who puts it back in the line for another one says it anew
            entry.pop(old, None)
    return entry


def _mark(entry: dict, *how, **more) -> None:
    """`_put` for an act that is in the book, with what `more` is known of it."""
    with _book() as entries:
        for found in entries:
            if found["id"] == entry["id"]:
                _put(found, *how).update(more)


def _now() -> datetime:
    return datetime.now().astimezone()


def _age(at: str) -> float:
    return (_now() - datetime.fromisoformat(at)).total_seconds()


def _project(projects: list[Project], entry: dict) -> Project | None:
    return next((one for one in projects if (one.config["repo"], one.config["root"]) == (entry["repo"], entry["root"])), None)


def _view(projects: list[Project], entry: dict, entries: list[dict]) -> dict:
    """An act as the page gets it."""
    why = entry["why"]
    if _waits_driver(entry):
        because = "no_driver" if "driver" not in _project(projects, entry).config else None if Path(entry["folder"]).is_dir() else "run_unreadable"
        why = why | {"because": because or why.get("because")}
    if _in_line(entry) and ((front := _front(projects, entries, entry)) or why != {"code": "waits_github"}):
        line = [other["id"] for other in entries if _in_line(other)]
        why = {"code": "in_line", "front": front, "ahead": line.index(entry["id"])}
    return {"project": projects.index(_project(projects, entry)), "why": why, "unsaid": _unsaid(entry),
            "mark": entry["said"] if entry["kind"] == "file" else None} | {key: entry[key] for key in ("id", "issue", "kind", "at", "state")}


# One click.

def _said(conversation: str | None, text: str) -> str:
    return hashlib.sha256(f"{conversation}\n{text}".encode()).hexdigest()


def _entry(projects: list[Project], asked: dict) -> tuple[Project, dict, str]:
    index, issue, kind = (asked.get(key) for key in ("project", "issue", "kind"))
    if type(index) is not int or not 0 <= index < len(projects) or type(issue) is not int or \
            (issue != 0 if kind == "file" else issue < 1) or kind not in KINDS or asked.keys() != {"project", "issue", "kind"} | KINDS[kind]:
        raise ValueError("this is no act on a task of the config")
    text, conversation, since, version, pr, commit, mark = (asked.get(key) for key in ("text", "conversation", "since", "version", "pr", "commit", "mark"))
    if kind == "answer" and not (isinstance(text, str) and isinstance(conversation, str | None) and isinstance(since, str | None) and isinstance(version, str | None)) or \
            kind == "let_in" and not (type(pr) is int and isinstance(commit, str) and re.fullmatch("[0-9a-f]{40}", commit)) or \
            kind == "file" and not (isinstance(asked["research"], str) and isinstance(mark, str) and re.fullmatch("[0-9a-f]{64}", mark)) or \
            "act" in asked and not isinstance(asked["act"], str):
        raise ValueError(f"this is no {kind}")
    project, now = projects[index], _now()
    said = _said(conversation, text) if kind == "answer" else mark or commit
    return project, {
        "id": f"{now.astimezone(timezone.utc):%Y%m%dT%H%M%S.%fZ}-{secrets.token_hex(4)}", "at": now.isoformat(), "moved": now.isoformat(),
        "repo": project.config["repo"], "root": project.config["root"], "folder": str(project.folder) if project.folder and kind != "file" else None,
        "issue": issue, "kind": kind, "said": said, "conversation": conversation, "pr": pr,
        "since": since and datetime.fromisoformat(since).isoformat(), "version": version, "seen": None, "pid": None, "round": None,
        "step": None, "state": "sent", "why": None}, text


def _check_text(text: str) -> None:
    if not text.strip():
        raise Refused("no_text")
    if len(text) > TEXT_LIMIT:
        raise Refused("too_long", limit=TEXT_LIMIT)


def _first(project: Project, config: Path, issue: int) -> None:
    locks, runs, unread, unlisted = project._saved_runs()
    queue = [item["issue"] for item in project._next(_split(runs, project.github)[0], project.github, _active(locks))]
    if issue not in queue:
        raise Refused("not_in_queue")
    whole = project.github and not project.github["cut"] and not unlisted and not unread  # else one that is missing may still be in it
    try:
        settings.first(config, project.config["repo"], issue, queue if whole else None)
    except ValueError:
        raise Refused("settings_broken") from None


def _same_task(entry: dict, other: dict) -> bool:
    return (entry["repo"], entry["issue"]) == (other["repo"], other["issue"])


def _take_back(entries: list[dict], entry: dict) -> bool:
    for other in entries:
        if _same_task(entry, other) and other["step"] == "line" and other["kind"] != "answer":  # an answer is with the driver already
            _put(other, "refused", "taken_back")
            return True
    return False


def _twin(entries: list[dict], entry: dict) -> dict | None:
    """The same act, when it is on its way: a second click, or another window. A stop goes beside any other. A step is filed once for good."""
    if entry["kind"] == "file":
        return next((other for other in entries if other["state"] != "refused" and all(entry[key] == other[key] for key in ("repo", "kind", "said"))
                     and (other["state"] != "done" or other["root"] == entry["root"])), None)  # after the project moved, GitHub says which task it is
    for other in entries:
        if not _same_task(entry, other) or (entry["kind"] == "stop") != (other["kind"] == "stop"):
            continue
        same = all(entry[key] == other.get(key) for key in ("kind", "said", "version"))  # the same words to another question are another answer
        if other["state"] in OPEN and not same:
            raise Refused("other_act", kind=other["kind"])
        # An answer that arrived is the same one while the task waits for the reason it did then.
        if same and (other["state"] in OPEN or other["state"] == "done" and entry["round"] and entry["round"] == other["round"]):
            return other
    return None


def _run(project: Project, issue: int) -> dict | None:
    """The saved run of a task, if it has one. Without knowing it, a start could be taken for a yes."""
    locks, runs, unread, unlisted = project._saved_runs()
    if issue in _active(locks):
        raise Refused("running")
    if unlisted or issue in unread or project.folder and not project.folder.is_dir():
        raise Refused("run_unreadable")
    return next((run for run in runs if run["issue"] == issue), None)


def _look(project: Project, entry: dict) -> dict:
    try:
        facts = github.look(project.config, entry["issue"], entry["pr"])
    except Exception as exc:
        if not re.search("Could not resolve to an? (Issue|PullRequest)", str(exc)):
            failures.caught(exc)
            raise Refused("github") from None
        facts = None
    state = facts and facts["pr"] and facts["pr"]["state"]
    if facts and facts["open"] and state in (None, "OPEN"):
        return facts
    project.look_at_github(now=True)  # what is on the screen is older than this
    if facts and (facts["merged"] or state == "MERGED"):
        raise Refused("merged")
    if facts and facts["open"]:
        raise Refused("pr_closed")
    raise Refused("not_open")


def _check(project: Project, entry: dict) -> dict | None:
    """What must hold when the person clicks, and again when its turn comes. What GitHub said, when it was asked."""
    kind, labels = entry["kind"], project.config["labels"]
    if "driver" not in project.config and (kind != "answer" or entry["conversation"] is not None):
        raise Refused("no_driver")
    if (kind != "answer" or entry["conversation"] is not None) and records.version(project.folder) not in (None, records.VERSION):
        raise Refused("other_version")
    if kind == "stop":
        lock = _lock_of(records.read_locks(project.folder), entry["issue"])
        if not lock:
            with _book() as entries:
                raise Refused("opening" if any(_same_task(entry, other) and _opening(other) for other in entries) else "not_running")
        entry["pid"] = lock["pid"]
        return None
    run = _run(project, entry["issue"])
    if kind == "answer":
        if (run and (run["conversation"] or "")) != entry["conversation"]:
            raise Refused("changed")
        if run:
            if not _waits(run):
                raise Refused("not_waiting")
            if not entry["round"]:  # at the click. At its turn it is with the driver already, which may have saved the run again meanwhile
                _same_question(entry, _saved(run))
            entry["round"] = str(run["saved"])
            return None
        facts = _look(project, entry)
        if labels["waits"] not in facts["labels"]:
            raise Refused("not_waiting")
        _same_question(entry, facts["since"])
        entry["round"] = str(facts["since"])
        if facts["version"] != entry.get("version"):
            raise Refused("changed")
        return facts
    if kind == "let_in":
        if not run or not run["held"]:
            raise Refused("not_held")
        if run["pr"] != entry["pr"]:
            raise Refused("changed")
        facts = _look(project, entry)
        if facts["pr"]["fork"]:
            raise Refused("from_fork")
        if facts["pr"]["commit"] != entry["said"]:
            raise Refused("changed")
        if facts["pr"]["checks"] != "green" and not (facts["pr"]["checks"] == "none" and project.config.get("ci") is False):
            raise Refused("not_green", checks=facts["pr"]["checks"])
        says = project.config.get("publishes", {})
        _unchanged(entry, "\n".join(says[label] for label in facts["labels"] if label in says) or "Não se sabe se isto publica uma versão.")
        return facts
    if run and run["held"]:  # the driver would take the start for the yes
        raise Refused("held")
    if run and run["question"]:
        raise Refused("asks")
    _unchanged(entry, str(run["saved"]) if run else "no run")  # else it could go past a stop that the person never saw
    facts = _look(project, entry)
    if not run and labels["waits"] in facts["labels"]:
        raise Refused("waits_for_you")
    if not run and labels["ready"] not in facts["labels"]:
        raise Refused("not_ready")
    if reason := run and project._broken(run) or project._refusal(
            facts, project.github or {"closing": {}, "branches": {}}, None if run else project._trees()):
        raise Refused("cannot_start", reason=reason)
    return facts


def _same_question(entry: dict, since: datetime | None) -> None:
    """The task waits since the instant that was on screen. If not, it was answered, and waits for something else."""
    if (entry["since"] and datetime.fromisoformat(entry["since"])) != since:
        raise Refused("changed")


def _unchanged(entry: dict, seen: str) -> None:
    """At the turn of an act, what counts must be as it was at the click."""
    if entry["seen"] not in (None, seen):
        raise Refused("changed")
    entry["seen"] = seen


def _ask(project: Project, entry: dict, facts: dict) -> None:
    """The yes of the person, in a dialog that no page can draw or answer."""
    def plain(text: str) -> str:  # a title could turn the line around, or bring lines of its own
        return " ".join("".join(" " if unicodedata.category(sign)[0] in "CZ" else sign for sign in text).split())[:120]

    follows = entry["seen"]
    if facts["pr"]["checks"] == "none":
        follows += "\nO GitHub não confere este projeto: quem conferiu foi o executor."
    if not _dialog.acquire(blocking=False):
        raise Refused("asking")
    try:
        if not yes(f"{plain(project.config['name'])}\n\nTarefa #{entry['issue']}: {plain(facts['title'])}\n"
                   f"Pull request #{entry['pr']}: {plain(facts['pr']['title'])}\nCommit {entry['said'][:7]}\n\n{follows}\n\nDeixar entrar?"):
            raise Refused("said_no")
    finally:
        _dialog.release()


def yes(words: str) -> bool:
    """OK or Cancel, in the language of Windows, with Cancel as the choice of the Enter key, in front of the other windows. Not Yes and
    No: a letter alone presses those, and it can come from what the person was typing when the dialog opened."""
    return _user.MessageBoxW(None, words, "Ant Farm", 0x1 | 0x30 | 0x100 | 0x10000 | 0x40000) == 1


def _go(projects: list[Project], project: Project, entry: dict, new: bool, text: str, facts: dict | None = None) -> dict:
    """Send the act, or what is left of the one before. From here on, what fails leaves it not known."""
    by_file = entry["kind"] == "stop" or entry["conversation"] is not None
    if new:
        with _book() as entries:
            twin = _twin(entries, entry)  # it can have come between the look and now, and the driver can have the task by now
            if not twin:
                if entry["kind"] not in ("stop", "file") and project.folder and _lock_of(records.read_locks(project.folder), entry["issue"]):
                    raise Refused("running")
                answers = entry["kind"] == "answer"
                _put(entry, "sent", "held" if answers else "sending", "told" if entry["kind"] == "stop" else "sending" if entry["kind"] == "file" else "held" if answers and not by_file else "line")
                if answers:
                    entry |= {"not_before": (_now() + timedelta(seconds=BACK_S)).isoformat(), "beside": []}
                for other in entries:
                    if _same_task(entry, other) and _unsaid(other):
                        other["known"] = True
                entries.append(entry)
                _save(entries)  # before anything is sent: a window that dies now leaves a trace
                if by_file or answers:
                    try:
                        _words(entry).parent.mkdir(exist_ok=True)
                        _tell(entry, text or "") if by_file else kept.write(_words(entry), {"text": text})
                    except OSError as exc:
                        print(f"A command could not be written: {exc!r}", file=sys.stderr)
                        failures.caught(exc)
                        _put(entry, "refused", "disk")
        entry, new = twin or entry, not twin
    try:
        if entry["step"] == "sending" and new:
            _file(project, entry, facts)
        elif entry["state"] == "done" and entry["why"]:
            _unlabel(project, entry)
        elif entry["step"] == "told" and entry["kind"] == "answer" and _command(entry) == "inbox":
            _mark(entry, "sent", None, "line")
        _turn(projects)
        _send(projects)
        with _book() as entries:
            return _view(projects, next(found for found in entries if found["id"] == entry["id"]), entries)
    except (OSError, ValueError) as exc:
        print(f"An act may have been sent: {exc!r}", file=sys.stderr)
        failures.caught(exc)
        return _view(projects, entry | {"step": None, "state": "unknown", "why": {"code": "no_sign"}}, [])


# An answer in its first seconds.

def _is_held(entry: dict) -> bool:
    """Whether it did not go yet, also when its time is over."""
    return entry["step"] == "held" or entry["step"] == "line" and entry["why"] == {"code": "held"}


def _words(entry: dict) -> Path:
    """The text of an answer that waits to be a comment."""
    return shared() / "answers" / f"{entry['id']}.json"


def _back(projects: list[Project], project: Project, asked: dict) -> dict:
    """The person calls an answer back. One that went meanwhile is left alone, and says how it is."""
    with _book() as entries:
        found = _answer_of(projects, project, asked, entries)
        if _is_held(found):
            path = _words(found) if found["step"] == "held" else Path(found["folder"]) / "commands/inbox" / f"{found['id']}.json"
            with contextlib.suppress(FileNotFoundError):  # a driver took it
                kept.patiently(path.unlink)
                _put(found, "refused", "taken_back")
        return _view(projects, found, entries)


def _send(projects: list[Project]) -> None:
    """Write the comment of each answer whose time to be called back is over, if the task still asks the same."""
    with _book() as entries:
        due = [entry for entry in entries if entry["step"] == "held" and _age(entry["not_before"]) >= 0 and _project(projects, entry)]
    for entry in due:
        project, why = _project(projects, entry), None
        try:
            _check(project, entry)
        except Refused as no:
            why = no.why
        with _book() as entries:
            found = next((one for one in entries if one["id"] == entry["id"] and one["step"] == "held"), None)
            if not found:
                continue  # called back, or sent by another window
            if why == {"code": "github"}:
                _put(found, "sent", "waits_github", "held")  # the next look asks again
                continue
            try:
                text = kept.load(_words(found))["text"]
            except (OSError, ValueError, KeyError, TypeError):
                why = why or {"code": "not_sent"}
            if why:
                _put(found, "refused", None)["why"] = why
            else:
                _put(found, "sent", "sending", "sending")
        if not why:
            _comment(project, found, text)
        with contextlib.suppress(OSError):
            _words(found).unlink()


# An answer that no start of the driver took.

def _waits_driver(entry: dict) -> bool:
    return entry["step"] == "told" and entry["why"] is not None and entry["why"]["code"] == "waits_driver"


def _keep(entry: dict, because: str | None = None) -> None:
    _put(entry, "sent", "waits_driver", "told")["why"]["because"] = because


def _answer_of(projects: list[Project], project: Project, asked: dict, entries: list[dict]) -> dict:
    found = next((entry for entry in entries if (entry["id"], entry["issue"], entry["kind"]) == (asked["act"], asked["issue"], "answer")
                  and _project(projects, entry) is project), None)
    if not found:
        raise ValueError("this answer is not kept here")
    return found


def _again(projects: list[Project], project: Project, asked: dict) -> dict:
    """Try it again as it was written. One that went on since it was on screen is left alone, and says how it is."""
    with _book() as entries:
        found = _answer_of(projects, project, asked, entries)
        if not _waits_driver(found) or _command(found) != "inbox":
            return _view(projects, found, entries)
        _put(found, "sent", None, "line")
    return _go(projects, project, found, False, "")


# The driver: its line, its start, its commands.

def _front(projects: list[Project], entries: list[dict], entry: dict) -> dict | None:
    """Who keeps this one in the line: a run, or one about to, when its project or the computer takes no more; or a lock that cannot be read."""
    places = {str(project.folder): index for index, project in reversed(list(enumerate(projects))) if project.folder}
    folders = dict.fromkeys((*places, *(other["folder"] for other in entries if other["folder"])))
    runs = [(folder, lock.get("issue")) for folder in folders for lock in records.read_locks(Path(folder)) if lock["state"] in ("alive", "unreadable")]
    runs += [run for other in entries if _opening(other) and (run := (other["folder"], other["issue"])) not in runs]
    project, here = _project(projects, entry), [run for run in runs if run[0] == entry["folder"]]
    full = here if len(here) >= project.config.get("at_once", 1) else runs if len(runs) >= project.computer else [run for run in runs if run[1] is None]
    return {"project": places.get(full[0][0]), "issue": full[0][1]} if full else None


def _lock_of(locks: list[dict], issue: int) -> dict | None:
    """The lock of the live run that has this task."""
    return next((lock for lock in locks if _running(lock) == issue), None)


def _opening(entry: dict) -> bool:
    """Whether its driver was opened and may still take the task."""
    if entry["step"] != "opened":
        return False
    age = _age(entry["moved"])
    return age < OPENS_S and records.pid_alive(entry["pid"]) if entry["pid"] else age < OLD_S["opened"]


def _in_line(entry: dict) -> bool:
    """Whether only its turn is missing. One that waits for the plan limit to renew, or for room, keeps nobody else waiting."""
    if entry["step"] != "line" or "not_before" not in entry or _age(entry["not_before"]) >= 0:
        return entry["step"] == "line"
    beside = entry.get("beside")
    return bool(beside) and not set(beside) <= set(_active(records.read_locks(Path(entry["folder"]))))


def _turn(projects: list[Project]) -> None:
    """Open the driver for the first of the line that has a place. A project that is full, or whose GitHub is silent now, keeps nobody else waiting."""
    silent: list[Project] = []

    def first(entries: list[dict]) -> dict | None:
        return next((entry for entry in entries if _in_line(entry) and (project := _project(projects, entry)) and project not in silent
                     and not _front(projects, entries, entry)), None)

    while True:
        with _book() as entries:
            entry = first(entries)
        if not entry:
            return
        project, why = _project(projects, entry), None
        try:
            _check(project, entry)
        except Refused as no:
            why = no.why
        with _book() as entries:
            found = first(entries)
            if not found or found["id"] != entry["id"]:
                return
            if why == {"code": "github"}:
                _put(found, "sent", "waits_github", "line")  # it keeps its place, and the next look asks again
                silent.append(project)
                continue
            if found["kind"] == "answer" and (why or _command(found) != "inbox"):
                _keep(found, why and why["code"])  # with no answer to take, the driver would take the start for a yes
            elif why:
                _put(found, "refused", None)["why"] = why
            else:
                found["asked"] = found["moved"]
                _put(found, "sent", "starting", "opened")["pid"] = None
                _save(entries)  # before the driver: a window that dies now must not open it twice
                try:
                    found["pid"] = _open_driver(project, found["issue"])
                except OSError as exc:
                    print(f"The driver could not be opened: {exc!r}", file=sys.stderr)
                    failures.caught(exc)
                    if found["kind"] == "answer":
                        _keep(found, "no_driver")
                    else:
                        _put(found, "refused", "driver_refused")
            return


def _open_driver(project: Project, issue: int) -> int:
    return _open(project, [part.replace("{issue}", str(issue)) for part in project.config["driver"]], str(issue))


def _open(project: Project, command: list[str], name: str) -> int:
    """Open a command of the config, without a console and without a tie to this window. What it says is in a file of its own."""
    environment = {name: value for name, value in os.environ.items() if name != "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"}  # of our window alone
    for old in shared().glob("driver*.log"):
        with contextlib.suppress(OSError):  # a driver that still runs holds its own
            if time.time() - old.stat().st_mtime > DAY:
                old.unlink()
    with open(shared() / f"driver-{project.config['repo'].replace('/', '-')}-{name}.log", "wb") as log:
        def start(more: int = 0) -> int:
            return subprocess.Popen(command, cwd=project.config["root"], env=environment, stdin=subprocess.DEVNULL, stdout=log,
                                    stderr=log, creationflags=subprocess.CREATE_NO_WINDOW | more).pid
        try:
            return start(subprocess.CREATE_BREAKAWAY_FROM_JOB)  # who opened the window may end all it opened together with itself
        except PermissionError:
            return start()  # and may not let one leave


def _tell(entry: dict, text: str) -> None:
    inbox = Path(entry["folder"]) / "commands/inbox"
    inbox.mkdir(parents=True, exist_ok=True)
    kept.write(inbox / f"{entry['id']}.json", {key: entry[key] for key in ("id", "issue", "kind")} | {
        "text": text, "conversation": entry["conversation"] or "", "version": records.VERSION})


def _command(entry: dict) -> str | None:
    """Where the command of this act is. Looked for on the way it goes, so one that moves meanwhile is not missed."""
    places = [place for place in ("inbox", "taken", "receipts") if (Path(entry["folder"]) / "commands" / place / f"{entry['id']}.json").exists()]
    return places[-1] if places else None


def _settle(entry: dict) -> None:
    """What became of an act that has not ended, by what is on this computer."""
    step, kind = entry["step"], entry["kind"]
    late = _age(entry["moved"]) > OLD_S.get(step, DAY)
    if step == "held":
        return
    if step in ("sending", "label"):
        if late:
            _put(entry, "unknown", "no_sign", step)
        return
    place = None
    if kind in ("stop", "answer"):
        place = _command(entry)
        if place is None and kind == "answer" and not Path(entry["folder"]).is_dir():  # it may lie there all the same: not lost, nor to be sent again
            return None if _waits_driver(entry) else _keep(entry)
        if place in (None, "receipts"):
            return _receive(entry, place)
    if step == "line":
        if late:
            _put(entry, *(("sent", "waits_driver", "told") if kind == "answer" else ("refused", "too_old")))
        return
    opening = _opening(entry)  # before the lock and the log: when it is over by now, both are written
    locks = records.read_locks(Path(entry["folder"]))
    works = _lock_of(locks, entry["issue"])
    another = works and kind == "stop" and works["pid"] != entry["pid"]  # a later run of the task
    if place == "taken" and (another or not works):  # who took it is gone
        if _command(entry) == "receipts":  # it answered as it ended
            _receive(entry, "receipts")
        elif another or _age(entry["moved"]) > DIED_S and not any(lock["state"] == "unreadable" for lock in locks):
            _put(entry, "refused", "driver_died")
        else:
            _put(entry, "unknown", "no_sign", step)
        return
    if kind == "stop":
        _put(entry, *(("sent", "waits_receipt") if works else ("unknown", "no_sign")), step)
    elif kind == "answer":
        if works or opening:
            _put(entry, "sent", "waits_receipt" if works else "starting", step)
        elif not _waits_driver(entry) and not _wait_for_room(entry):  # else what kept the last try stays
            _keep(entry)
    else:
        went = _went_on(entry)
        if went:
            _put(entry, "done", None)
        elif works or opening and not late:
            _put(entry, "sent", "starting", step)
        elif opening or went is None:
            _put(entry, "unknown", "no_sign", step)
        elif not _wait_for_room(entry) and (kind != "start" or not _wait_for_limit(entry)):
            _put(entry, "refused", "driver_refused")


def _log_since(entry: dict) -> tuple[list[dict], datetime]:
    """The log of its task, and from when on it is of the driver that was opened for it."""
    since = datetime.fromisoformat(entry["moved"]) - timedelta(seconds=1)  # the log has whole seconds
    try:
        return records.parse_log(records.read_text(Path(entry["folder"]) / "runs" / str(entry["issue"]) / "run.log")), since
    except (OSError, ValueError):
        return [], since


def _wait_for_room(entry: dict) -> bool:
    """Put an act back in the line, if having no room for one more run now was all that the driver refused it for."""
    lines, since = _log_since(entry)
    said = [(line["at"], next((room for room in ROOM if room[0] in line["text"]), None))
            for line in lines if line["at"] >= since and line["text"].startswith("refused: ")]
    if not said or not all(room for _, room in said):
        return False
    at, (_, code, again_s) = said[-1]
    beside = _active(records.read_locks(Path(entry["folder"])))
    if code != "low_memory" and not beside:  # the one that was in the way ended before this look
        again_s = 60
    _put(entry, "sent", code, "line")
    entry |= {"moved": entry.get("asked", entry["at"]), "not_before": (at + timedelta(seconds=again_s)).isoformat(), "beside": beside}
    return True


def _wait_for_limit(entry: dict) -> bool:
    """Put a start back in the line, if the plan limit was all that the driver refused it for."""
    refused = records.refused_for_limit(*_log_since(entry))
    if not refused:
        return False
    (at, windows), said = refused, usage._kept().get("windows", {})
    ends = {window: said.get(window, {}).get("resets") for window in windows}
    # A reading of after the renewal has the end of the next window, which says nothing of this one.
    known = all(end and end - records.WINDOWS[window] <= at < end for window, end in ends.items())
    until, clicked = max(ends.values()) if known else None, datetime.fromisoformat(entry["at"])
    if until and until > clicked + timedelta(seconds=DAY):  # by then the click is too old to start anything
        _put(entry, "refused", "limit_far")
        return True
    _put(entry, "sent", "waits_limit", "line")["why"]["until"] = until and until.isoformat()
    entry |= {"moved": entry["at"], "not_before": (until or at + timedelta(seconds=AGAIN_S)).isoformat(), "beside": []}  # its day counts from the click
    return True


def _receive(entry: dict, place: str | None) -> None:
    if place is None:
        _put(entry, "refused", "not_sent")  # the book has it, and the window died before the command was written
        return
    try:
        receipt = json.loads(records.read_text(Path(entry["folder"]) / "commands/receipts" / f"{entry['id']}.json"))
        result, why = receipt["result"], str(receipt["why"])
    except (OSError, ValueError, KeyError, TypeError):
        _put(entry, "unknown", "no_sign", entry["step"])
        return
    if result == "done":
        _put(entry, "done", None)
    else:
        _put(entry, "refused", next((code for words, code in RECEIPTS if words in why), "driver_refused"))


def _went_on(entry: dict) -> bool | None:
    """Whether the driver took the task since it was opened, or closed its run because it was merged meanwhile. The ledger says that and not
    the log: the driver may close another run first, and say so in this one. None: they cannot be read."""
    folder, since = Path(entry["folder"]), datetime.fromisoformat(entry["moved"]) - timedelta(seconds=1)  # both have whole seconds
    try:
        with contextlib.suppress(FileNotFoundError):
            if records.went_on(records.parse_log(records.read_text(folder / "runs" / str(entry["issue"]) / "run.log")), since):
                return True
        with contextlib.suppress(FileNotFoundError):
            rows, _ = records.parse_ledger(records.read_text(folder / "ledger.jsonl"))
            return any(row["issue"] == entry["issue"] and row["ended"] >= since and row["result"].startswith("merged") for row in rows)
    except (OSError, ValueError):
        return None
    return False


# The answer to a task that has no run.

def _comment(project: Project, entry: dict, text: str) -> None:
    said = f"{github.OURS}{entry['id']} -->\nThe owner answered through Ant Farm. This is an answer, not an approval of any change.\n\n{text}\n"
    try:
        github.run(["gh", "issue", "comment", str(entry["issue"]), "--repo", project.config["repo"], "--body-file", "-"], said=said)
    except (RuntimeError, OSError):
        _mark(entry, "unknown", "no_sign", "sending")  # it can be there all the same
    else:
        _unlabel(project, entry)


def _unlabel(project: Project, entry: dict) -> None:
    if entry["said"] == _said(None, asking.EXPLAIN):
        _mark(entry, "done", None)
        return project.look_at_github(now=True)
    _mark(entry, "sent", "sending", "label")
    try:
        github.run(["gh", "issue", "edit", str(entry["issue"]), "--repo", project.config["repo"], "--remove-label", project.config["labels"]["waits"]])
    except (RuntimeError, OSError):
        _mark(entry, "done", "label_stays")
    else:
        _mark(entry, "done", None)
    project.look_at_github(now=True)


def _find_comment(project: Project, entry: dict) -> None:
    """Whether a comment nobody heard of again is on GitHub. Its label goes only if the task still waits for this answer: by now it can
    be on for something else, and to take it off a run that is held would be the yes for its merge."""
    try:
        said = github.run(["gh", "issue", "view", str(entry["issue"]), "--repo", project.config["repo"], "--json", "comments", "--jq", ".comments[].body"])
    except (RuntimeError, OSError):
        return  # the next look asks again
    if f"{github.OURS}{entry['id']} -->" not in said:
        if _words(entry).exists():  # the program ended before it was sent
            return _mark(entry, "sent", "held", "held", not_before=_now().isoformat())
        return _mark(entry, "refused", "not_sent")
    with contextlib.suppress(OSError):
        _words(entry).unlink()
    try:
        _check(project, entry)
    except Refused as no:
        if no.why["code"] != "github":  # else the next look asks again
            _mark(entry, "done", None)
    else:
        _unlabel(project, entry)


# A next step of a research, which becomes an issue in its own words.

def _step(project: Project, entry: dict, research: str) -> dict:
    """The step as the main branch has it now, and as `number` the issue that it is already, if any."""
    found = reports.whole(project.config["root"], research)
    if found["why"] == "failed":
        raise Refused("no_git")
    steps = found["research"] and found["research"]["steps"] or []
    step = next((step for step in steps if step["mark"] == entry["said"]), None)
    if not step:
        raise Refused("changed")
    for text, limit in ((step["title"], TITLE_LIMIT), (step["changes"] or "", TEXT_LIMIT)):
        if len(text) > limit:
            raise Refused("too_long", limit=limit)
    try:
        return step | {"research": research, "number": github.filed(project.config, _sign(entry))}
    except Exception as exc:
        failures.caught(exc)
        raise Refused("github") from None


def _sign(entry: dict) -> str:
    return f"<!-- ant-farm-step:{entry['said']} -->"


def _file(project: Project, entry: dict, step: dict) -> None:
    number, labels = step["number"], project.config["labels"]
    if not number:
        command = ["gh", "issue", "create", "--repo", project.config["repo"], f"--title={step['title']}", "--body-file", "-"]
        # Never the one that lets it start, in capitals or not, which are the same for GitHub: somebody plans it first.
        if (new := labels.get("new")) and new.casefold() != labels["ready"].casefold():
            command.append(f"--label={new}")
        try:
            said = github.run(command, said="\n\n".join(filter(None, (_sign(entry), step["changes"], step["research"]))) + "\n")
            number = int(re.search(r"/issues/(\d+)\s*$", said)[1])
        except (RuntimeError, OSError, TypeError):
            return _mark(entry, "unknown", "no_sign", "sending")  # it can be there all the same
    _mark(entry, "done", None, issue=number)


def _find_filed(project: Project, entry: dict) -> None:
    """Whether the issue nobody heard of again is on GitHub."""
    try:
        number = github.filed(project.config, _sign(entry))
    except (RuntimeError, OSError):
        return  # the next look asks again
    if number:
        _mark(entry, "done", None, issue=number)
    else:
        _mark(entry, "refused", "not_sent")


# The queue of a project, which goes on by itself.

def turn_queue(projects: list[Project], asked: dict) -> dict | None:
    """Do what one click asks of the queue of a project. None when it was done, else why not. Raises ValueError for what no page of ours asks."""
    index, kind = asked.get("project"), asked.get("kind")
    if type(index) is not int or not 0 <= index < len(projects) or kind not in TURNS or asked.keys() != {"project", "kind"} | TURNS[kind] or \
            kind != "off" and (type(asked["at_once"]) is not int or asked["at_once"] < 1 or asked["until"] not in records.UNTIL):
        raise ValueError("this is no act on the queue of a project of the config")
    try:
        kept.surely(lambda: _turn_queue(projects[index], asked))
    except Refused as no:
        return no.why
    except (OSError, ValueError) as exc:
        print(f"The queue could not be turned: {exc!r}", file=sys.stderr)
        failures.caught(exc)
        return {"code": "disk"}
    return None


def _turn_queue(project: Project, asked: dict) -> None:
    folder, kind = project.folder, asked["kind"]
    if "queue" not in project.config:
        raise Refused("no_queue")
    if not folder.is_dir():
        raise Refused("no_records")
    if records.version(folder) not in (None, records.VERSION):
        raise Refused("other_version")
    if kind != "off" and asked["at_once"] > (most := records.queue_at_once(folder)):
        raise Refused("too_many", limit=most)
    with kept.alone():  # until it was opened and that is kept: another window waits, and then sees it
        now = project.queue()["is"] if kind == "on" else None
        if now == "unreadable":
            raise Refused("queue_unreadable")  # one may work, and a second must not be opened
        opened = opened_queues() if now == "none" else {}
        before = records.read_automatic(folder)
        # A change leaves it on or off as it is by now: another window may have turned it.
        wanted = {"on": before["on"] if kind == "change" else kind == "on"} | {key: asked.get(key, before[key]) for key in ("at_once", "until")}
        (folder / "commands").mkdir(exist_ok=True)
        # Over a broken one too: it holds only what the person wants, and they just said it.
        kept.write(folder / "commands/automatic.json", {"version": records.VERSION, "queue": wanted, "at": _now().isoformat()})
        if now == "none":
            try:
                pid = _open(project, project.config["queue"], "queue")
            except OSError as exc:
                print(f"The queue could not be opened: {exc!r}", file=sys.stderr)
                failures.caught(exc)
                raise Refused("driver_refused") from None
            try:
                kept.write(shared() / "queues.json", opened | {str(folder): {"pid": pid, "at": _now().isoformat()}})
            except (OSError, ValueError) as exc:  # it is open all the same, and soon says so in its own file
                print(f"That the queue was opened could not be kept: {exc!r}", file=sys.stderr)
                failures.caught(exc)
