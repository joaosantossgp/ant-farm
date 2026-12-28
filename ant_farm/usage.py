"""How much of each plan is used, as the AI itself says it: one local command of its program, while the window
is open and seen and no driver just wrote it, or when the person asks. `Usage` is of Claude, `Google` of Google.

`/usage` is answered by the command and not by a model: it takes no turn and spends nothing. It uses the login Claude Code
already has, which nothing here reads. See `SDKUsageReport` at code.claude.com/docs/en/agent-sdk/typescript.
"""
from __future__ import annotations

import contextlib
import json
import os
import shutil
import sys
import threading
import time
from collections.abc import Iterator
from datetime import datetime

from ant_farm import failures, kept, records, shared
from ant_farm.github import run

ASKED = ("-p", "/usage", "--output-format", "stream-json", "--verbose", "--safe-mode", "--tools", "", "--no-session-persistence")
KINDS = {"session": "five_hour", "weekly_all": "seven_day"}
ANSWERS_S = 60  # it takes 4 to 10 s
EVERY_S = 10 * 60
AGAIN_S = 60  # while a driver says it: how often the answer that another window got is looked for
OLD_S = 5 * 60  # a window that opens asks Claude when the last answer is older than this
# Never CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: with it the program does not fetch the figures, and only repeats those of a minute ago.
QUIET = {"DISABLE_AUTOUPDATER": "1"}
# The two accounts of the Google plan, Gemini and the models of others, and the name that `agy` gives to each window.
GOOGLE = {"gemini": {"five_hour": "gemini-5h", "seven_day": "gemini-weekly"}, "others": {"five_hour": "3p-5h", "seven_day": "3p-weekly"}}
BUCKETS = [bucket for account in GOOGLE.values() for bucket in account.values()]
TIMES = 3  # `agy` is asked in a row, because its service answers from copies of different age
_program = threading.Lock()  # one window does not open the programs of two AIs at once: each takes memory. Two windows can


class Usage:
    program, file, opens_s = "claude", "usage.json", OLD_S

    def __init__(self) -> None:
        self.command = shutil.which(self.program)  # None: this AI is not on this computer
        self.failed: str | None = None
        self.reading = False
        self.last: dict | None = _reading(_kept(self.file))  # {"at", "windows": {window: {"share", "resets"}}}
        self._due = float("-inf")
        self._opened = True  # nothing was looked at since the window opened

    def look(self, limit: dict | None = None) -> None:
        """Ask again when it is time, unless a driver just said it. Called while the person sees the window. `limit`: as `land.every` has it.
        None: no driver says it of this plan."""
        if time.monotonic() < self._due:
            return
        if self._told(limit):
            self._due, self.failed = time.monotonic() + AGAIN_S, None  # the figures are fresh: an old failure says nothing of them
            self._take(_reading(_kept(self.file)))
        else:
            self.ask(clicked=False)

    def _told(self, limit: dict | None) -> bool:
        """Whether a driver wrote how much of every window is used, after the last answer and in the last EVERY_S."""
        now, last = datetime.now().astimezone(), self.last
        if not last or not limit:
            return False  # nobody said yet when a window renews
        for window, read in limit.items():
            if not read or read["over"] or read["at"] <= last["at"] or not 0 <= (now - read["at"]).total_seconds() < EVERY_S:
                return False
            since = last["windows"].get(window, {}).get("resets") or last["at"]
            if now >= since + records.WINDOWS[window]:
                return False  # it may have renewed again since, during that run, and only an answer says when
        return True

    def _take(self, last: dict | None) -> None:
        """Keep what the file holds when it is newer: another window may have asked."""
        if last and (not self.last or last["at"] > self.last["at"]):
            self.last, self.failed = last, None

    def ask(self, clicked: bool = True) -> None:
        """Ask again, in the background."""
        if self.command and not self.reading:
            self.reading, self._due = True, time.monotonic() + EVERY_S
            threading.Thread(target=self._ask, args=(clicked,), daemon=True).start()

    def _turn(self, clicked: bool) -> bool:
        """Whether this window asks now. The file is of every window: another may be asking, or have just asked."""
        now = datetime.now().astimezone()
        with kept.alone():
            found = _kept(self.file)
            asked, last = found.get("asked"), _reading(found)
            self._take(last)
            opened, self._opened = self._opened, False
            answered = bool(last) and (asked is None or last["at"] >= asked)
            since = last["at"] if answered else asked
            age = -1 if since is None else (now - since).total_seconds()  # below 0: never, or the clock went back
            busy = found.get("busy", False) and 0 <= age < ANSWERS_S  # one that died does not count for long
            if busy or not clicked and 0 <= age < (self.opens_s if opened and answered else EVERY_S):
                self._due = time.monotonic() + (5 if busy else EVERY_S - age)
                return False
            _write(self.file, last, now, busy=True)
        return True

    def _ask(self, clicked: bool) -> None:
        try:
            with _program:
                if not self._turn(clicked):
                    return
                found = self._answer()
            now = datetime.now().astimezone()
            self.last, self.failed = _reading(_checked({"at": now.isoformat(), "windows": found})), None
            with kept.alone():
                _write(self.file, self.last, now)
        except Exception as exc:  # whatever failed, the window says so and keeps the reading of before
            self.failed = str(exc) or type(exc).__name__
            failures.caught(exc)
            with contextlib.suppress(OSError, ValueError), kept.alone():
                _write(self.file, _reading(_kept(self.file)), datetime.now().astimezone())
        finally:
            self.reading = False

    def _answer(self) -> dict:
        return windows(run([self.command, *ASKED], ANSWERS_S, cwd=shared(), env=os.environ | QUIET))

    def state(self) -> dict:
        return {"can": self.command is not None, "reading": self.reading, "failed": self.failed}


class Google(Usage):
    """The same of the plan of Google. The `windows` of its reading are those of BUCKETS that were read."""
    program, file, opens_s = "agy", "usage-google.json", EVERY_S

    def _answer(self) -> dict:
        answers = []
        for _ in range(TIMES):
            # What the program says when it fails is not passed on: it may name the account of the person.
            with contextlib.suppress(OSError, RuntimeError, ValueError):
                answers.append(buckets(run([self.command, "usage", "--json"], ANSWERS_S / TIMES, cwd=shared())))
        if not any(answers):
            raise RuntimeError("Antigravity did not say how much of the plan is used")
        return least_left(answers, datetime.now().astimezone())


def buckets(text: str) -> dict:
    """The share used and the renewal of each of BUCKETS. One whose figure is no share is left out: it was not read. The names in the answer are
    known, and not how they lie in it, so each bucket is found by its name, wherever it is."""
    found = {}
    for name, one in _named(json.loads(text)):
        left = one["remaining_fraction"]
        if name in BUCKETS and type(left) in (int, float) and 0 <= left <= 1:
            found[name] = {"share": round(1 - left, 6), "resets": _renewal(one)}
    return found


def _named(said, key=None) -> Iterator[tuple]:
    """Each part of the answer that says what remains, with its name: one of its own values, or the key it is under."""
    if isinstance(said, dict) and "remaining_fraction" in said:
        yield next((value for value in said.values() if value in BUCKETS), key), said
    elif isinstance(said, (dict, list)):
        for under, one in said.items() if isinstance(said, dict) else enumerate(said):
            yield from _named(one, under)


def _renewal(bucket: dict) -> str | None:
    """When the bucket says it renews. Only a date with its hour and zone counts: in any other form it is not known."""
    for name, value in bucket.items():
        if "reset" in name and isinstance(value, str):
            with contextlib.suppress(ValueError):
                if datetime.fromisoformat(value).tzinfo:
                    return value
    return None


def least_left(answers: list[dict], now: datetime) -> dict:
    """Of each bucket, the answer with the least left. One from before a renewal that has passed counts only when there is no other."""
    def nearer(one: dict) -> tuple[bool, float]:
        return not one["resets"] or datetime.fromisoformat(one["resets"]) > now, one["share"]

    said = {name: [answer[name] for answer in answers if name in answer] for name in BUCKETS}
    return {name: max(ones, key=nearer) for name, ones in said.items() if ones}


def windows(text: str) -> dict:
    """The share and the renewal of each window, from the lines of the command."""
    for line in text.splitlines():
        report = json.loads(line).get("usage_report") if line.startswith("{") else None
        if report:
            found = {KINDS[row["kind"]]: {"share": row["percent"] / 100, "resets": row["resets_at"]}
                     for row in (report["rate_limits"] or {}).get("limits") or () if row["kind"] in KINDS}
            if found:
                return found
    raise ValueError("Claude Code did not say how much of the plan is used")


def _kept(file: str = Usage.file) -> dict:
    """What the file of an AI holds: the last answer, if there was one, and when somebody last `asked`: `busy`, and still waits. It is only a copy of what the
    AI says, so a broken one counts as none and the next answer mends it."""
    try:
        return kept.read(shared() / file, {}, _checked)
    except (OSError, ValueError) as exc:
        print(f"The last reading of the plan was left out: {exc}", file=sys.stderr)
        failures.caught(exc)
        return {}


def _write(file: str, last: dict | None, asked: datetime, busy: bool = False) -> None:
    kept.write(shared() / file, json.loads(json.dumps((last or {}) | {"asked": asked, "busy": busy}, default=datetime.isoformat)))


def _reading(found: dict) -> dict | None:
    return {name: found[name] for name in ("at", "windows")} if "at" in found else None


def _checked(said: dict) -> dict:
    try:
        asked = {"asked": datetime.fromisoformat(said["asked"]).astimezone(), "busy": said["busy"] is True} if "asked" in said else {}
        if asked and "at" not in said:
            return asked
        return asked | {"at": datetime.fromisoformat(said["at"]).astimezone(), "windows": {window: {
            "share": float(one["share"]), "resets": one["resets"] and datetime.fromisoformat(one["resets"]).astimezone()}
            for window, one in said["windows"].items()}}
    except (KeyError, TypeError, AttributeError) as exc:
        raise ValueError(f"not a reading of the plan: {exc!r}") from exc
