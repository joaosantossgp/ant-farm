"""What the person used in the window and where it let them down, only counted, for 90 days: python -m ant_farm.habits prints it.

`habits.json` of the shared folder is {"on", "days"}:
  on     whether it is kept. It starts on, with no question: the owner asked for that on 2026-12-27
  days   {day: {project: {note: how many times}}}. The project is a short hash of its `repo`, or "none". A note is a name of NOTES,
         and after a space which one of its list, as "call_failed read"
**Nothing of what the person wrote or read gets in:** no title, search, answer, number of a task, path or hour has a place here.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

from ant_farm import failures, kept, shared

KEEP = timedelta(days=90)
# A test compares the three lists with the app: what can be `open` in ui/src/screens/Home.tsx and what the sheet can hold, `SheetName` in ui/src/lib/sheet.ts,
PANELS = ("day", "limit", "list", "management", "more", "part", "queue", "reports", "research", "search", "settings", "task", "tasks", "unread", "waiting", "who")
# the codes of `Refusal` and `QueueRefusal` in ui/src/lib/bridge.ts, and the methods of `Api` in __main__.py.
CODES = ("asking", "asks", "cannot_start", "changed", "disk", "driver_died", "driver_refused", "from_fork", "github", "held", "limit_far", "merged",
         "no_driver", "no_git", "no_queue", "no_records", "no_session", "no_text", "not_green", "not_held", "not_in_queue", "not_open", "not_ready", "not_running",
         "not_sent", "not_waiting", "opening", "other_act", "other_session", "other_version", "over", "pr_closed", "queue_unreadable", "replay", "run_unreadable",
         "running", "said_no", "settings_broken", "taken_back", "too_long", "too_many", "too_old", "waits_for_you")
METHODS = ("act", "acts", "delete_failures", "dev_answer", "dev_pick", "dev_picks", "dev_queue", "ideas", "judge", "land", "management", "note_failure", "open_link",
           "put_away_idea", "read", "refresh", "refresh_limit", "replay_runs", "replay_start", "replay_stop", "request_picture", "research", "researches",
           "save_settings", "saw_act", "settings", "task_text", "tasks", "tell_idea", "tree", "tree_file", "turn_queue", "verdict")
NOTES = {
    "panel_opened": PANELS,
    "panel_closed_at_once": PANELS,  # within 2 seconds
    "search_empty": (None,),
    "act_refused": CODES,
    "call_failed": METHODS,
    "call_slow": METHODS,  # the answer took over 3 seconds
}
_DAY, _PROJECT, _NOTE = re.compile(r"\d{4}-\d\d-\d\d"), re.compile(r"none|[0-9a-f]{8}"), re.compile(r"[a-z_]{1,40}( [a-z_]{1,40})?")

lost: str | None = None  # why the last note of this process was not kept. None: nothing went wrong
_beside = ThreadPoolExecutor(1)  # one at a time, in the order they came. Python waits for it when the window closes


def note(name: str, which: str | None = None, repo: str | None = None) -> None:
    """Count one of NOTES once more today, beside: who calls never waits for the file, nor hears of it (`lost`). Raises only for what is no note."""
    if which not in NOTES.get(name, ()):
        raise ValueError("there is no such note")
    project = "none" if repo is None else hashlib.sha256(repo.encode()).hexdigest()[:8]
    try:
        _beside.submit(_count, date.today(), project, f"{name} {which}" if which else name)
    except RuntimeError as exc:  # Python is ending
        _lose(exc)


def every() -> dict:
    """What is kept, and whether it is on. Raises ValueError when the file is broken."""
    return kept.read(_path(), {"on": True, "days": {}}, _checked)


def turn(on: bool) -> None:
    """Off keeps nothing at all: what was there goes too, as with no more notes it would never get old. That also mends a broken file."""
    _change(lambda: {"on": True, "days": every()["days"]} if on else {"on": False, "days": {}})


def clear() -> None:
    """Delete all, a broken file too. Off stays off, and a broken file may hold a no, so it is off after that."""
    def emptied() -> dict:
        try:
            return {"on": every()["on"], "days": {}}
        except ValueError:
            return {"on": False, "days": {}}

    _change(emptied)


def _change(what) -> None:
    def write() -> None:
        with kept.alone():
            kept.write(_path(), what())

    _beside.submit(write).result()  # after the notes that came before


def _count(day: date, project: str, what: str) -> None:
    global lost
    try:
        with kept.alone():
            found = every()
            if found["on"]:
                days = found["days"] = {at: counts for at, counts in found["days"].items() if at >= (day - KEEP).isoformat()}
                counts = days.setdefault(day.isoformat(), {}).setdefault(project, {})
                counts[what] = counts.get(what, 0) + 1
                while len(days) > 1 and len(json.dumps(found, indent=2)) > kept.SIZE:  # as `kept.write` measures it
                    del days[min(days)]
                kept.write(_path(), found)
        lost = None
    except Exception as exc:
        _lose(exc)


def _lose(exc: Exception) -> None:
    global lost
    lost = f"{type(exc).__name__}: {exc}"
    failures.caught(exc)


def _path() -> Path:
    return shared() / "habits.json"


def _checked(found) -> dict:
    # Only the form: a name that another version of the app has breaks nothing.
    if not isinstance(found, dict) or found.keys() != {"on", "days"} or type(found["on"]) is not bool or not _all(found["days"], _DAY, lambda projects: _all(
            projects, _PROJECT, lambda counts: _all(counts, _NOTE, lambda times: type(times) is int and times > 0))):
        raise ValueError("it is not a count of notes by day and project")
    return found


def _all(found, name: re.Pattern, good) -> bool:
    return isinstance(found, dict) and all(name.fullmatch(key) and good(value) for key, value in found.items())


def main() -> None:
    argparse.ArgumentParser(prog="python -m ant_farm.habits", description="Print, as JSON, what was used in the window and where it let the person "
                            "down, counted by day and project. It is kept from the start, until it is turned off. Changes nothing.").parse_args()
    try:
        print(json.dumps(every(), indent=2))
    except (OSError, ValueError) as exc:
        sys.exit(str(exc))


if __name__ == "__main__":
    main()
