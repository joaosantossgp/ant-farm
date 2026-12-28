"""How much of the plan is used, as the AI itself says it: one local command of Claude Code, while the window
is open and seen and no driver just wrote it, or when the person asks.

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
from datetime import datetime

from ant_farm import failures, kept, records, shared
from ant_farm.github import run

ASKED = ("-p", "/usage", "--output-format", "stream-json", "--verbose", "--safe-mode", "--tools", "", "--no-session-persistence")
KINDS = {"session": "five_hour", "weekly_all": "seven_day"}
ANSWERS_S = 60  # it takes 4 to 10 s
EVERY_S = 10 * 60
AGAIN_S = 60  # while a driver says it: how often the answer that another window got is looked for
OLD_S = 5 * 60  # a window that opens asks when the last answer is older than this
# Never CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: with it the program does not fetch the figures, and only repeats those of a minute ago.
QUIET = {"DISABLE_AUTOUPDATER": "1"}


class Usage:
    def __init__(self) -> None:
        self.command = shutil.which("claude")  # None: this AI is not on this computer
        self.failed: str | None = None
        self.reading = False
        self.last: dict | None = _reading(_kept())  # {"at", "windows": {window: {"share", "resets"}}}
        self._due = float("-inf")
        self._opened = True  # nothing was looked at since the window opened

    def look(self, limit: dict) -> None:
        """Ask again when it is time, unless a driver just said it. Called while the person sees the window. `limit`: as `land.every` has it."""
        if time.monotonic() < self._due:
            return
        if self._told(limit):
            self._due, self.failed = time.monotonic() + AGAIN_S, None  # the figures are fresh: an old failure says nothing of them
            self._take(_reading(_kept()))
        else:
            self.ask(clicked=False)

    def _told(self, limit: dict) -> bool:
        """Whether a driver wrote how much of every window is used, after the last answer and in the last EVERY_S."""
        now, last = datetime.now().astimezone(), self.last
        if not last:
            return False  # nobody said yet when a window renews
        for window, read in limit.items():
            if not read or read["over"] or read["at"] <= last["at"] or not 0 <= (now - read["at"]).total_seconds() < EVERY_S:
                return False
            since = last["windows"].get(window, {}).get("resets") or last["at"]
            if now >= since + records.WINDOWS[window]:
                return False  # it may have renewed again since, during that run, and only an answer says when
        return True

    def _take(self, last: dict | None) -> None:
        """Keep what `usage.json` holds when it is newer: another window may have asked."""
        if last and (not self.last or last["at"] > self.last["at"]):
            self.last, self.failed = last, None

    def ask(self, clicked: bool = True) -> None:
        """Ask again, in the background."""
        if self.command and not self.reading:
            self.reading, self._due = True, time.monotonic() + EVERY_S
            threading.Thread(target=self._ask, args=(clicked,), daemon=True).start()

    def _turn(self, clicked: bool) -> bool:
        """Whether this window asks now. `usage.json` is of every window: another may be asking, or have just asked."""
        now = datetime.now().astimezone()
        with kept.alone():
            found = _kept()
            asked, last = found.get("asked"), _reading(found)
            self._take(last)
            opened, self._opened = self._opened, False
            answered = bool(last) and (asked is None or last["at"] >= asked)
            since = last["at"] if answered else asked
            age = -1 if since is None else (now - since).total_seconds()  # below 0: never, or the clock went back
            busy = found.get("busy", False) and 0 <= age < ANSWERS_S  # one that died does not count for long
            if busy or not clicked and 0 <= age < (OLD_S if opened and answered else EVERY_S):
                self._due = time.monotonic() + (5 if busy else EVERY_S - age)
                return False
            _write(last, now, busy=True)
        return True

    def _ask(self, clicked: bool) -> None:
        try:
            if not self._turn(clicked):
                return
            found = windows(run([self.command, *ASKED], ANSWERS_S, cwd=shared(), env=os.environ | QUIET))
            now = datetime.now().astimezone()
            self.last, self.failed = _reading(_checked({"at": now.isoformat(), "windows": found})), None
            with kept.alone():
                _write(self.last, now)
        except Exception as exc:  # whatever failed, the window says so and keeps the reading of before
            self.failed = str(exc) or type(exc).__name__
            failures.caught(exc)
            with contextlib.suppress(OSError, ValueError), kept.alone():
                _write(_reading(_kept()), datetime.now().astimezone())
        finally:
            self.reading = False

    def state(self) -> dict:
        return {"can": self.command is not None, "reading": self.reading, "failed": self.failed}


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


def _kept() -> dict:
    """What `usage.json` holds: the last answer, if there was one, and when somebody last `asked`: `busy`, and still waits. It is only a copy of what the AI says, so
    a broken one counts as none and the next answer mends it."""
    try:
        return kept.read(shared() / "usage.json", {}, _checked)
    except (OSError, ValueError) as exc:
        print(f"The last reading of the plan was left out: {exc}", file=sys.stderr)
        failures.caught(exc)
        return {}


def _write(last: dict | None, asked: datetime, busy: bool = False) -> None:
    kept.write(shared() / "usage.json", json.loads(json.dumps((last or {}) | {"asked": asked, "busy": busy}, default=datetime.isoformat)))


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
