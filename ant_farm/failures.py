"""The failures of the app that nobody expected, each kept once on this computer: python -m ant_farm.failures [--json] lists them.

`failures.json` of the shared folder is a list of FIELDS. The same `place` and `kind` is one entry:
  place, kind      where in the code of the app, as "ant_farm/board.py:63 _fetch", and the name of the error
  first, last      when, in UTC, and `count`: how often
  expected, came   numbers, true or false, or null. Of a text, only how long it was. Of an error of Windows, `came` is its number
  lines            the last lines of our own code that led there
  closed           null, or when somebody settled it. Nothing closes one yet
**No text of a followed project gets in:** the message of an error can hold a path or a title, so it is looked at and let go.
Only an open window keeps them, from `start` on: never a test, nor a command.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import threading
import time
import traceback
from datetime import datetime, timezone
from pathlib import Path

from ant_farm import kept, settings, shared

HOME = Path(__file__).parents[1]  # not resolved: a frame names its file as it was imported
LIMIT = 200  # entries
LINES = 5  # of one entry. With the lengths of _PLACE and _KIND, LIMIT of them always fit in `kept.SIZE`
FIELDS = {"place", "kind", "first", "last", "count", "expected", "came", "lines", "closed"}
# What fails without a defect of ours: the kind (None: any), words of its message, and why it is not noted.
EXPECTED = (
    ("PermissionError", "", "another program has the file open for a moment"),
    ("RuntimeError", r"error connecting|internet connection|no such host|(dial|read|write) tcp|connection reset", "there is no network, or it was cut"),
    ("RuntimeError", r"\b(gh|claude)(\.\w+)? timed out|TLS handshake timeout|i/o timeout", "the network is slow, or there is none"),
    ("RuntimeError", r"rate limit", "GitHub answers only so often in an hour"),
    ("RuntimeError", r"\bgh(\.\w+)? exited with [\s\S]*\bHTTP 5\d\d\b", "GitHub itself fails for a moment"),
    (None, r"^ResizeObserver loop", "the browser leaves a new size for the next frame, and nothing is lost"),
)
OUTSIDE = "outside the app"  # no line of ours led there, or it was not said
_PLACE = re.compile(r"(ant_farm|assets|ui/src)/[\w./-]{1,50}(:\d{1,9}){0,2}( \w{1,40})?")
_KIND = re.compile(r"\w{1,40}")
_PASS_ON = re.compile(r"ant_farm/kept\.py:|.* (run|git|_git)$")  # whatever fails in one of these, who called it says more
PAUSE_S = 1  # between two writes: an error of the page can come with every frame it draws

_config: Path | None = None  # whose settings say whether to keep them. None: nothing is kept
_waiting: dict[tuple[str, str], dict] = {}
_writing = False
_lock = threading.Lock()


class Foreseen(ValueError):
    """A refusal raised on purpose, whose message is the sentence that the person reads. It is never noted."""


def start(config: Path) -> None:
    """From here on failures are kept, also one that ends a thread."""
    global _config
    _config, before = config, threading.excepthook

    def ended(args) -> None:
        if isinstance(args.exc_value, Exception):
            caught(args.exc_value)
        before(args)

    threading.excepthook = ended


def edge(api: type) -> type:
    """Each method that the page can call notes what it raises, and raises it all the same."""
    def noting(method):
        def noted(self, asked):  # pywebview reads the names of these
            try:
                return method(self, asked)
            except Exception as exc:
                caught(exc)
                raise
        noted.__name__, noted.__doc__ = method.__name__, method.__doc__
        return noted

    for name, method in list(vars(api).items()):
        if not name.startswith("_"):
            setattr(api, name, noting(method))
    return api


def expected(kind: str, message: str) -> str | None:
    """Why this is no failure of ours. None: nobody expected it."""
    return next((why for of, words, why in EXPECTED if of in (None, kind) and re.search(words, message, re.IGNORECASE)), None)


def caught(exc: Exception) -> None:
    """Note an exception, unless it is `Foreseen` or an expected one. Never raises."""
    try:
        kind = type(exc).__name__
        if _config is None or isinstance(exc, Foreseen) or expected(kind, str(exc)):
            return
        codes = [(frame.f_code, line) for frame, line in traceback.walk_tb(exc.__traceback__)]
        lines = [f"{Path(code.co_filename).relative_to(HOME).as_posix()}:{line} {code.co_name.strip('<>')}"
                 for code, line in codes if Path(code.co_filename).is_relative_to(HOME / "ant_farm")]
        place = next((line for line in reversed(lines) if not _PASS_ON.match(line)), lines[-1] if lines else OUTSIDE)
        note(place, kind, came=getattr(exc, "errno", None), lines=lines)
    except Exception as wrong:
        _lost(wrong)


def note(place: str, kind: str, expected=None, came=None, lines=()) -> None:
    """Keep one failure, beside: who calls never waits for the file. Never raises."""
    global _writing
    try:
        if _config is None:
            return
        place, kind = place if _PLACE.fullmatch(place) else OUTSIDE, kind if _KIND.fullmatch(kind) else "unknown"
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with _lock:
            entry = _waiting.setdefault((place, kind), {
                "place": place, "kind": kind, "first": now, "last": now, "count": 0, "expected": _short(expected), "came": _short(came),
                "lines": [line for line in lines if _PLACE.fullmatch(line)][-LINES:], "closed": None})
            entry.update(last=now, count=entry["count"] + 1)
            if not _writing:
                threading.Thread(target=_write).start()  # no daemon: Python waits for it when the window closes
                _writing = True
    except Exception as wrong:
        _lost(wrong)


def every() -> list[dict]:
    """What is kept, the last one first. Raises ValueError when the file is broken."""
    return sorted(_load(), key=lambda entry: entry["last"], reverse=True)


def clear() -> None:
    """The person wants none of them any more, nor a broken file."""
    def remove() -> None:
        with kept.alone():
            kept.patiently(lambda: _path().unlink(missing_ok=True))

    kept.surely(remove)


def _write() -> None:
    global _writing
    while True:
        with _lock:
            if not _waiting:
                _writing = False
                return
            new = list(_waiting.values())
            _waiting.clear()
        try:
            _keep(new)
        except Exception as wrong:
            _lost(wrong)
        time.sleep(PAUSE_S)  # what comes meanwhile is added up


def _keep(new: list[dict]) -> None:
    if not settings.load(_config).get("failures", True):  # broken settings may hold a no: it raises, and nothing is kept
        return
    with kept.alone():
        entries = _load()
        for entry in new:
            same = next((one for one in entries if (one["place"], one["kind"]) == (entry["place"], entry["kind"])), None)
            if same:
                same.update(last=entry["last"], count=same["count"] + entry["count"])
            else:
                entries.append(entry)
        entries.sort(key=lambda entry: (entry["closed"] is None, entry["last"]))  # the closed ones go first, the oldest before
        kept.write(_path(), entries[-LIMIT:])


def _path() -> Path:
    return shared() / "failures.json"


def _load() -> list[dict]:
    return kept.read(_path(), [], _checked)


def _checked(found) -> list[dict]:
    if not isinstance(found, list) or not all(isinstance(entry, dict) and FIELDS <= entry.keys() for entry in found):
        raise ValueError("it is not a list of failures")
    for entry in found:
        if type(entry["count"]) is not int or not all(isinstance(entry[name], str) for name in ("place", "kind", "first", "last")):
            raise ValueError("a failure has no place, kind, time or count")
        datetime.fromisoformat(entry["first"]), datetime.fromisoformat(entry["last"])
    return found


def _short(value):
    return value if value is None or isinstance(value, (bool, int, float)) else f"{len(str(value))} characters"


def _lost(wrong: Exception) -> None:
    print(f"A failure could not be noted: {wrong!r}", file=sys.stderr)


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m ant_farm.failures", description="List the failures of the app that nobody expected. Changes nothing.")
    parser.add_argument("--json", action="store_true", help="all that is kept of each, for a program")
    args = parser.parse_args()
    try:
        found = every()
    except (OSError, ValueError) as exc:
        sys.exit(str(exc))
    if args.json:
        print(json.dumps(found, indent=2))
        return
    when = lambda at: datetime.fromisoformat(at).astimezone().strftime("%Y-%m-%d %H:%M")
    print("\n".join(f"{entry['count']}x {entry['kind']} at {entry['place']}, first {when(entry['first'])}, last {when(entry['last'])}"
                    for entry in found) or "No failure is kept.")


if __name__ == "__main__":
    main()
