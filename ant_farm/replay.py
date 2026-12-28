"""Dev mode only: feeds a past run log through the same reading as a live run, faster than it happened."""
from __future__ import annotations

import json
import os
import shutil
import tempfile
import threading
import time
from datetime import datetime, timedelta
from pathlib import Path

from ant_farm import failures, records

LONGEST_GAP_S = 3  # between two starts of the driver, however long it was


class Replay:
    """A records folder of its own, with a lock and a log that grows, and the clock of the past run."""

    def __init__(self, log: Path, issue: int, speed: float) -> None:
        self.issue, self.speed = issue, speed
        text = records.read_text(log)
        self._lines = text.splitlines()
        self._times = [line["at"] for line in records.parse_log(text)]
        if not self._times:
            raise failures.Foreseen("The log of this run has no lines to replay.")
        self.folder = Path(tempfile.mkdtemp(prefix="ant-farm-replay-"))
        self._at, self._since = self._times[0], time.monotonic()
        self._end = threading.Event()
        self.done = False
        threading.Thread(target=self._play, daemon=True).start()

    def now(self) -> datetime:
        return self._at + timedelta(seconds=0 if self.done else (time.monotonic() - self._since) * self.speed)

    def _play(self) -> None:
        log = self.folder / "runs" / str(self.issue) / "run.log"
        log.parent.mkdir(parents=True)
        lock, times = self.folder / "run.lock", iter(self._times)
        for line in self._lines:
            timed = records.LINE.match(line)
            at = next(times, self._at) if timed else self._at
            start = bool(timed and records.START.match(timed[2]))
            wait = (at - self._at).total_seconds() / self.speed
            if start:
                lock.unlink(missing_ok=True)  # nothing ran between two starts
                wait = min(wait, LONGEST_GAP_S)
            if self._end.wait(max(0, wait)):
                return
            self._at, self._since = at, time.monotonic()
            with open(log, "a", encoding="utf-8") as file:
                file.write(f"{line}\n")
            if start:
                lock.write_text(json.dumps({"pid": os.getpid(), "issue": self.issue}), encoding="utf-8")
        self.done = True
        lock.unlink(missing_ok=True)

    def close(self) -> None:
        self._end.set()
        shutil.rmtree(self.folder, ignore_errors=True)
