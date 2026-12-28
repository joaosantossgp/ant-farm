"""How much of the plan is used, as the AI itself says it: one local command of Claude Code, only when the person asks.

`/usage` is answered by the command and not by a model: it takes no turn and spends nothing. It uses the login Claude Code
already has, which nothing here reads. See `SDKUsageReport` at code.claude.com/docs/en/agent-sdk/typescript.
"""
from __future__ import annotations

import json
import shutil
import threading
from datetime import datetime

from ant_farm import kept, shared
from ant_farm.github import run

ASKED = ("-p", "/usage", "--output-format", "stream-json", "--verbose", "--safe-mode", "--tools", "", "--no-session-persistence")
KINDS = {"session": "five_hour", "weekly_all": "seven_day"}
ANSWERS_S = 60  # it takes 4 to 10 s


class Usage:
    def __init__(self) -> None:
        self.command = shutil.which("claude")  # None: this AI is not on this computer
        self.failed: str | None = None
        self.reading = False
        self.last: dict | None = None  # {"at", "windows": {window: {"share", "resets"}}}
        try:
            self.last = kept.read(shared() / "usage.json", None, _checked)
        except (OSError, ValueError) as exc:
            self.failed = str(exc)

    def ask(self) -> None:
        """Ask again, in the background."""
        if self.command and not self.reading:
            self.reading = True
            threading.Thread(target=self._ask, daemon=True).start()

    def _ask(self) -> None:
        try:
            said = {"at": datetime.now().astimezone().isoformat(), "windows": windows(run([self.command, *ASKED], ANSWERS_S))}
            self.last, self.failed = _checked(said), None
            with kept.alone():
                kept.write(shared() / "usage.json", said)
        except Exception as exc:  # whatever failed, the window says so and keeps the reading of before
            self.failed = str(exc) or type(exc).__name__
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


def _checked(said: dict) -> dict:
    try:
        return {"at": datetime.fromisoformat(said["at"]).astimezone(), "windows": {window: {
            "share": float(one["share"]), "resets": one["resets"] and datetime.fromisoformat(one["resets"]).astimezone()}
            for window, one in said["windows"].items()}}
    except (KeyError, TypeError, AttributeError) as exc:
        raise ValueError(f"not a reading of the plan: {exc!r}") from exc
