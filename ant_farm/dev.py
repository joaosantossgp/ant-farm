"""Dev mode only: the owner's picks, the queue of decisions, and how an agent's command reaches the page.

In the folder of `ant_farm.shared`:
  picks.json                         {prototype: {"variant", "comment", "picked_at", "by", "branch"}}
  queue.json                         {"items": [{"id", "title", "note"?, "prototype"?, "state"}]}
  windows/<pid>/window.json          {"root", "config"} of an open window, written by `listen` in __main__.py
  windows/<pid>/<id>.command.json    what an agent asks of it, gone when taken
  windows/<pid>/<id>.answer.json     what came back
Any program of this user can write there: what is read is checked for shape and size, and is never run.
"""
from __future__ import annotations

import base64
import json
import os
import re
import shutil
import tempfile
import threading
import time
from collections.abc import Callable
from datetime import datetime
from pathlib import Path

from ant_farm import shared
from ant_farm.github import run
from ant_farm.records import pid_alive

SIZE = 256 * 1024  # of a file, in bytes
NAME, TEXT, ITEMS = 200, 2000, 100  # characters of a name and of a comment or note, items of the queue
TAKE_S = 2.5  # the window looks twice a second
ANSWER_S = 15  # a page that enters dev mode loads its code first
STATES = ("building", "next")
COMMANDS = {"status": (), "enter": (), "leave": (), "show": ("page", "enlarge", "state"),
            "pick": ("prototype", "option", "comment")}
# The command goes in encoded, so no text of it can be read as code.
TO_PAGE = """{ const said = "%s";
if (window.antFarm) window.antFarm(said);
else window.pywebview.api.dev_answer({ id: JSON.parse(atob(said)).id,
  answer: { ok: false, error: "The page is loading, or is older than this command." } }); }"""

_saving = threading.Lock()  # each call of the page comes in a thread of its own
_asked: dict[str, tuple[Path, dict]] = {}  # the commands the page has not answered: where to, and what


def _patiently(action: Callable):
    """`action`, tried again while Windows refuses it because another process has the file open."""
    for left in range(20, -1, -1):
        try:
            return action()
        except PermissionError:
            if not left:
                raise
            time.sleep(0.05)


def load(path: Path):
    """The JSON of a file. Raises OSError, or ValueError when it is broken or too large."""
    def read() -> bytes:
        with open(path, "rb") as file:
            return file.read(SIZE + 1)

    data = _patiently(read)
    if len(data) > SIZE:
        raise ValueError(f"it has more than {SIZE} bytes")
    try:
        return json.loads(data.decode("utf-8-sig"))  # PowerShell writes the mark in front
    except RecursionError:
        raise ValueError("it is nested too deep") from None


def _kept(name: str, empty, check: Callable):
    """What a file of ours holds, or `empty` when there is none. A broken one is never written over."""
    path = shared() / name
    try:
        return check(load(path))
    except FileNotFoundError:
        return empty
    except ValueError as exc:
        raise ValueError(f"{path} cannot be read, and was left as it is: {exc}") from exc


def _write(path: Path, value) -> None:
    """Whole or not at all."""
    data = json.dumps(value, indent=2).encode()
    if len(data) > SIZE:
        raise ValueError(f"{path.name} would have more than {SIZE} bytes. Nothing was written.")
    handle, draft = tempfile.mkstemp(".tmp", dir=path.parent)
    try:
        with open(handle, "wb") as file:
            file.write(data)
            file.flush()
            os.fsync(file.fileno())
        _patiently(lambda: os.replace(draft, path))
    except BaseException:
        os.unlink(draft)
        raise


def _save(name: str, value) -> None:
    shared().mkdir(parents=True, exist_ok=True)
    _write(shared() / name, value)


def _text(value, what: str, most: int = NAME) -> str:
    if not isinstance(value, str) or not value.strip() or len(value) > most:
        raise ValueError(f"{what} must be a text of 1 to {most} characters")
    return value


# Picks


def _picks(found) -> dict:
    if not isinstance(found, dict):
        raise ValueError("it is not an object")
    for name, pick in found.items():
        _text(name, "the name of a prototype")
        if not isinstance(pick, dict) or pick.keys() != {"variant", "comment", "picked_at", "by", "branch"}:
            raise ValueError(f"the pick of {name} has other fields")
        _text(pick["variant"], "the option")
        _text(pick["picked_at"], "the time")
        datetime.fromisoformat(pick["picked_at"])
        if pick["comment"] != "":
            _text(pick["comment"], "the comment", TEXT)
        if pick["branch"] is not None:
            _text(pick["branch"], "the branch")
        if pick["by"] not in ("owner", "agent"):
            raise ValueError(f"the pick of {name} says neither owner nor agent")
    return found


def picks() -> dict:
    """The last pick of each prototype. It says what was preferred, and approves nothing."""
    return _kept("picks.json", {}, _picks)


def save_pick(prototype: str, variant: str | None, comment: str, by: str, root: Path) -> dict:
    """Keep one pick in place of the one before, or take it back when `variant` is None. Returns all of them.

    shortcut: branches that ask about the same prototype share its pick, and two windows that save in the same instant
    can lose one; key by branch, or lock across processes, when that happens.
    """
    branch = code(root)["branch"]
    with _saving:
        found = picks()
        if variant is None:
            found.pop(prototype, None)
        else:
            found[prototype] = {"variant": variant, "comment": comment, "by": by, "branch": branch,
                                "picked_at": datetime.now().astimezone().isoformat(timespec="milliseconds")}
        _save("picks.json", _picks(found))
    return found


# The queue of decisions


def _items(items) -> list[dict]:
    if not isinstance(items, list) or len(items) > ITEMS:
        raise ValueError(f"the queue must be a list of up to {ITEMS} items")
    kept: list[dict] = []
    for number, item in enumerate(items, 1):
        if not isinstance(item, dict) or not {"id", "title"} <= item.keys() <= {"id", "title", "note", "prototype", "state"}:
            raise ValueError(f"item {number} needs id and title, and may have note, prototype and state, and nothing else")
        for key in item.keys() - {"state"}:
            _text(item[key], f"{key} of item {number}", TEXT if key == "note" else NAME)
        if item.get("state", "next") not in STATES:
            raise ValueError(f"the state of item {number} must be {' or '.join(STATES)}")
        if item["id"] in (other["id"] for other in kept):
            raise ValueError(f"item {number} repeats the id {item['id']}")
        kept.append({"state": "next"} | item)
    return kept


def _queue(found) -> list[dict]:
    if not isinstance(found, dict) or found.keys() != {"items"}:
        raise ValueError("it is not an object with items")
    return _items(found["items"])


def queue() -> list[dict]:
    """The decisions in order, with the state an agent wrote. Decided and ready are worked out from the picks and from
    the prototypes of the page."""
    return _kept("queue.json", [], _queue)


def save_queue(items) -> None:
    """Replace the whole queue.

    shortcut: no lock; two agents that change it in the same instant can lose one change. Lock it if that happens.
    """
    kept = _items(items)
    queue()  # raises when the one there is broken
    _save("queue.json", {"items": kept})


def set_state(name: str, state: str) -> None:
    items = queue()
    item = next((item for item in items if item["id"] == name), None)
    if item is None:
        raise ValueError(f"The queue has no item {name}. It has: {', '.join(item['id'] for item in items) or 'none'}.")
    item["state"] = state
    save_queue(items)


# The agent's side of a command


def windows() -> tuple[list[dict], list[int]]:
    """The open windows, and the ids of those that ended without removing their record, which goes now.

    shortcut: another process that got the id of a killed window passes for it, and the command is then not taken; keep
    the start time of the process in the record if that happens.
    """
    found, gone = [], []
    for folder in (shared() / "windows").glob("*"):
        if not re.fullmatch(r"[0-9]{1,9}", folder.name):
            continue
        if not pid_alive(int(folder.name)):
            shutil.rmtree(folder, ignore_errors=True)
            gone.append(int(folder.name))
            continue
        try:
            record = load(folder / "window.json")
            found.append({"pid": int(folder.name), "root": record["root"], "config": record["config"]})
        except FileNotFoundError:
            continue  # it is opening or closing
        except (ValueError, KeyError, TypeError) as exc:
            raise ValueError(f"{folder / 'window.json'} cannot be read, and was left as it is: {exc!r}") from exc
    return found, gone


def ask(pid: int, command: dict) -> dict:
    """What the window answers to `command`. Raises ValueError when it does not, OSError when it closes meanwhile."""
    folder, name = shared() / "windows" / str(pid), f"{time.time_ns()}-{os.getpid()}"
    sent, answered = folder / f"{name}.command.json", folder / f"{name}.answer.json"
    _write(sent, command)
    start = time.monotonic()
    while (waited := time.monotonic() - start) < ANSWER_S:
        try:
            said = load(answered)
            _patiently(answered.unlink)
            return said
        except FileNotFoundError:
            pass
        if waited > TAKE_S:
            try:
                sent.unlink()
            except (FileNotFoundError, PermissionError):
                pass  # it was taken, or is being read now
            else:
                raise ValueError("The window did not take the command, and it was taken back. The window may be starting.")
        time.sleep(0.05)
    raise ValueError("The window took the command and did not answer. It may still obey: ask for the status.")


# The window's side of a command


def _command(said) -> dict:
    if not isinstance(said, dict) or not isinstance(said.get("do"), str) or said["do"] not in COMMANDS:
        raise ValueError(f"A command must be one of {', '.join(COMMANDS)}.")
    if other := said.keys() - {"do", *COMMANDS[said["do"]]}:
        raise ValueError(f"{said['do']} does not take {', '.join(sorted(other))}.")
    if said["do"] == "pick" and not {"prototype", "option"} <= said.keys():
        raise ValueError("pick needs a prototype and an option.")
    for key in said.keys() - {"do"}:
        if (key, said[key]) != ("enlarge", None):  # none enlarged: side by side
            _text(said[key], key, TEXT if key == "comment" else NAME)
    return said


def take(folder: Path, window) -> None:
    """Hand the page the commands that wait in `folder`, the oldest first."""
    for path in sorted(folder.glob("*.command.json")):
        name = path.name.removesuffix(".command.json")
        answers = folder / f"{name}.answer.json"
        try:
            try:
                command = _command(load(path))
            finally:
                path.unlink()  # raises when it was taken back meanwhile: then it is not obeyed
            _asked[name] = (answers, command)
            window.run_js(TO_PAGE % base64.b64encode(json.dumps(command | {"id": name}).encode()).decode())
        except OSError:
            continue
        except Exception as exc:  # a wrong command, or a window that is closing
            _asked.pop(name, None)
            _write(answers, {"ok": False, "error": str(exc)})


def answer(name: str, said: dict, root: Path) -> None:
    """Give an agent what the page says to its command. The option it asked to pick is kept here, as an agent's."""
    if name not in _asked:
        raise ValueError(f"No command {name} waits for an answer.")
    path, command = _asked.pop(name)
    if command["do"] == "pick" and said["ok"]:
        try:
            save_pick(said["pick"]["prototype"], said["pick"]["variant"], command.get("comment", ""), "agent", root)
        except (OSError, ValueError) as exc:
            said = {"ok": False, "error": str(exc)}
    if command["do"] == "status":
        said = said | {"code": code(root)}
    _write(path, said)


def code(root: Path) -> dict:
    """Which code the window was opened from. `problem` says why the first three are not known."""
    page = root / "ui/dist/index.html"
    found = {"branch": None, "commit": None, "changed": None, "problem": None,
             "built": datetime.fromtimestamp(page.stat().st_mtime).astimezone().isoformat() if page.exists() else None}
    try:
        lines = run(["git", "--no-optional-locks", "-C", str(root), "status", "--porcelain=v2", "--branch"]).splitlines()
    except Exception as exc:  # git is missing, slow or refuses: a pick must not be lost for that
        return found | {"problem": str(exc)}
    facts = dict(line[2:].split(" ", 1) for line in lines if line.startswith("# branch."))
    commit, branch = facts["branch.oid"], facts["branch.head"]
    return found | {"branch": None if branch.startswith("(") else branch, "commit": None if commit.startswith("(") else commit[:7],
                    "changed": any(not line.startswith("#") for line in lines)}
