"""Reads what the driver of a project leaves on disk. It never writes there. What each field means, and which may be missing:
docs/driver.md.

The records folder of a project holds:
  ledger.jsonl            one JSON object per run that ended: issue, title, pr, started, ended, result, quota_before,
                          quota_after, usage {"cost_usd"}: the total of the issue so far, not of this run alone; ai.
                          Not there until the first run ends
  runs/<issue>/run.log    "HH:MM:SS text" lines; each start opens with "HH:MM:SS --- YYYY-MM-DD, issue #N"
  runs/<issue>/state.json a run that is not over: stage, pr, stopped, stopped_machine, held, owner_asked, worktree,
                          question {"text", "options": [{"name", "meaning"}], "recommended", "why"} or request {"recommended", "why"}, each with
                          "what", "changes", "otherwise", "seen", "pictures", "kind"; conversation: the id of the newest
                          one with the agent
  pictures/<issue>/<file> what a request shows
  run.lock                {"pid", "issue"} while the driver works; issue 0 while it picks the next one
  run-<number>.lock       the same, of each further run at the same time
  queue.log               "--- <instant>" and then how that queue ended, a line each
"""
from __future__ import annotations

import ast
import base64
import ctypes
import json
import msvcrt
import os
import re
from collections.abc import Callable, Iterable
from ctypes import wintypes
from datetime import datetime, time, timedelta
from pathlib import Path

from ant_farm import asking

_kernel = ctypes.WinDLL("kernel32", use_last_error=True)
_kernel.CreateFileW.restype = wintypes.HANDLE
_kernel.CreateFileW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, wintypes.LPVOID, wintypes.DWORD,
                                wintypes.DWORD, wintypes.HANDLE]
_kernel.OpenProcess.restype = wintypes.HANDLE
_kernel.GetExitCodeProcess.argtypes = [wintypes.HANDLE, ctypes.POINTER(wintypes.DWORD)]
_kernel.CloseHandle.argtypes = [wintypes.HANDLE]

VERSION = 1  # of the standard in docs/driver.md
ASKED_LIMIT = 8_000  # characters of their texts together: the answer quotes them, and must fit in TEXT_LIMIT of acts.py
PICTURE_LIMIT = 4_000_000  # bytes: the page holds it whole
DAYS = 7  # what "of the week" and "recent" mean: today and the days before it
WINDOWS = {"five_hour": timedelta(hours=5), "seven_day": timedelta(days=7)}
START_STAGE = 3  # makes the branch and the work folder, once for each run: one that goes on does not pass it again
TOOK = ("stages", "memory", "change", "labels", "refused", "reviews")  # what a run took, as the ledger has it: `measures.py` checks each one
ALMOST = 0.95  # of the building, however long it takes, while it goes on
LINE = re.compile(r"(\d\d:\d\d:\d\d) (.*)")
START = re.compile(r"--- (\d{4}-\d\d-\d\d), issue #\d+")
_STAGE = re.compile(r"stage (\d+) started: (.*)")
_SESSION = re.compile(r"author session (\d+) \((\w+)\)(?:.*?effort (\w+))?(?:.*?, (\d+) s,)?(?:.*?turns (\d+))?")
_TOOL = re.compile(r"(Bash|PowerShell|Read|Edit|MultiEdit|Write|NotebookEdit|Grep|Glob|WebFetch|WebSearch|Task|Agent|Skill"
                   r"|TodoWrite|StructuredOutput|mcp__\S+)(?: (.*))?$", re.DOTALL)
_SENTENCE = re.compile(r"(said|thought): (.*\S.*)", re.DOTALL)  # of the agent, in the language of the person
_MODEL = re.compile(r"model: (\S+)[ \t]*(?:\n.*)?", re.DOTALL)  # a line without a time can be under it
_EFFORT = re.compile(r"effort: (\S+)[ \t]*(?:\n.*)?", re.DOTALL)
_USED = re.compile(r"(\d+)% of the (5-hour|7-day) Claude quota is used")
_REFUSED = re.compile(rf"refused: {_USED.pattern}(?: \(cap (\d+)%\))?")
_NAMES = {"5-hour": "five_hour", "7-day": "seven_day"}


def read_bytes(path: Path | str) -> bytes:
    """What a file holds, without getting in the driver's way: a plain `open` makes a deletion by another process
    fail while it lasts."""
    handle = _kernel.CreateFileW(str(path), 0x80000000, 7, None, 3, 0x80, None)  # read; share read, write and delete
    if handle == wintypes.HANDLE(-1).value:
        raise ctypes.WinError(ctypes.get_last_error())
    with os.fdopen(msvcrt.open_osfhandle(handle, os.O_RDONLY), "rb") as file:
        return file.read()


def read_text(path: Path | str) -> str:
    return read_bytes(path).decode("utf-8", errors="replace").replace("\r\n", "\n")


def reason(exc: OSError) -> str:
    """Why a file could not be read, without its path."""
    return exc.strerror or str(exc)


class Files:
    """Parsed files, read again only when they changed."""

    def __init__(self) -> None:
        self._seen: dict[tuple[Path | str, Callable], tuple[tuple[int, int], object]] = {}

    def get(self, path: Path | str, parse: Callable):
        info = os.stat(path)
        mark = (info.st_mtime_ns, info.st_size)
        if self._seen.get((path, parse), (None,))[0] != mark:
            self._seen[path, parse] = (mark, parse(read_text(path)))
        return self._seen[path, parse][1]


def pid_alive(pid: int) -> bool:
    handle = _kernel.OpenProcess(0x1000, False, pid)
    if not handle:
        return ctypes.get_last_error() == 5  # access denied: it exists
    code = wintypes.DWORD()
    _kernel.GetExitCodeProcess(handle, ctypes.byref(code))
    _kernel.CloseHandle(handle)
    return code.value == 259  # still active; an exited process opens while someone holds a handle to it


def read_lock(folder: Path, name: str = "run.lock") -> dict:
    """{"state": "none" | "alive" | "dead" | "unreadable", "issue", "pid"}"""
    try:
        holder = json.loads(read_text(folder / name))
        pid, issue = int(holder["pid"]), int(holder["issue"])
    except FileNotFoundError:
        return {"state": "none"}
    except (OSError, ValueError, KeyError, TypeError):
        return {"state": "unreadable"}
    return {"state": "alive" if pid_alive(pid) else "dead", "issue": issue, "pid": pid}


def read_locks(folder: Path) -> list[dict]:
    """Every run there is, as `read_lock` says it, with its `file`: the ones alive first. A task that two files name counts once."""
    names, found, seen = ["run.lock"], [], set()
    try:
        names += sorted((name for name in os.listdir(folder) if re.fullmatch(r"run-\d+\.lock", name)), key=lambda name: (len(name), name))
    except FileNotFoundError:
        pass  # nothing ran yet
    except OSError:
        found.append({"state": "unreadable", "file": "run-<number>.lock"})
    for lock in sorted((read_lock(folder, name) | {"file": name} for name in names), key=lambda lock: lock["state"] != "alive"):
        if lock["state"] != "none" and lock.get("issue") not in seen:
            found.append(lock)
        if lock.get("issue"):  # 0 is no task: two can pick at once
            seen.add(lock["issue"])
    return found


def version(folder: Path) -> int | str | None:
    """Of the standard, as the driver says it. None: it does not say, which counts as 1."""
    try:
        found = json.loads(read_text(folder / "standard.json"))["version"]
        return found if type(found) is int else "unreadable"
    except FileNotFoundError:
        return None
    except (OSError, ValueError, KeyError, TypeError):
        return "unreadable"


def asks_whole(folder: Path) -> bool:
    """Whether its driver writes every part of a request. If not, what a request lacks is no fault of it."""
    try:
        return _dict(json.loads(read_text(folder / "standard.json"))).get("requests") == 1
    except (OSError, ValueError):
        return False


def picture(folder: Path, issue: int, name: str) -> str | None:
    """A picture of a request, for a page that opens no file. None: it is not there, or is too large."""
    if not asking.PICTURE.fullmatch(name):
        raise ValueError("this is no name of a picture")
    path = folder / "pictures" / str(int(issue)) / name
    try:
        if path.stat().st_size > PICTURE_LIMIT:
            return None
        kind = {"jpg": "jpeg"}.get(end := path.suffix[1:].lower(), end)
        return f"data:image/{kind};base64,{base64.b64encode(read_bytes(path)).decode()}"
    except OSError:
        return None


def instant(text: str) -> datetime:
    """An instant of the ledger in the time of this computer; one without a zone is local already."""
    return datetime.fromisoformat(text).astimezone()


def week(now: datetime) -> datetime:
    """When the last DAYS days of this computer began."""
    return datetime.combine(now.date() - timedelta(days=DAYS - 1), time()).astimezone()


def _dict(value: object) -> dict:
    return value if isinstance(value, dict) else {}


def _number(value: object) -> float | None:
    """A figure of the records that can be counted with. NaN, which JSON of Python lets in, cannot."""
    return float(value) if type(value) in (int, float) and 0 <= value < float("inf") else None


def parse_ledger(text: str) -> tuple[list[dict], list[int]]:
    """The runs, and the numbers of the lines that could not be read."""
    rows, bad = [], []
    for number, line in enumerate(text.split("\n"), 1):
        if not line.strip():
            continue
        try:
            row = json.loads(line)
            rows.append({"issue": int(row["issue"]), "title": str(row.get("title") or ""), "pr": row.get("pr"),
                         "started": instant(row["started"]), "ended": instant(row["ended"]),
                         "result": str(row["result"]), "quota": _dict(row.get("quota_before")),
                         "quota_after": _dict(row.get("quota_after")), "cost": _number(_dict(row.get("usage")).get("cost_usd")),
                         "ai": row.get("ai") if isinstance(row.get("ai"), str) else None,
                         "took": {key: row.get(key) for key in TOOK}})
        except (ValueError, KeyError, TypeError):
            bad.append(number)
    return rows, bad


def minutes(rows: list[dict]) -> dict[int, float]:
    """The minutes of every run of each issue together. They include what a run waited for, as its checks."""
    total: dict[int, float] = {}
    for row in rows:
        total[row["issue"]] = total.get(row["issue"], 0) + (row["ended"] - row["started"]).total_seconds() / 60
    return total


def log_minutes(text: str) -> tuple[float, dict[int, float]]:
    """The same from the log, and how much of it was in each stage. It also has the starts that were killed, which left no line in the ledger."""
    lines = parse_log(text)
    return run_view(lines, None)["minutes"], _stages(lines, None)[0]


def _stages(lines: list[dict], now: datetime | None) -> tuple[dict[int, float], set[int], int | None]:
    """The minutes in each stage, all its times together; the stages that ended; and the one that is open."""
    spent, ended, current, before = {}, set(), None, None
    for line in lines:
        if START.match(line["text"]):
            current = None  # the time between two starts is of no stage
        if current:
            spent[current] = spent.get(current, 0.0) + (line["at"] - before).total_seconds() / 60
        if stage := _STAGE.match(line["text"]):
            current = int(stage[1])
            if current == START_STAGE:
                spent, ended = {}, set()  # what is above it is of a run that was discarded: the log stays when a run goes
        elif done := re.fullmatch(r"stage (\d+) done", line["text"]):
            ended, current = ended | {int(done[1])}, None
        before = line["at"]
    if current and now:
        spent[current] = spent.get(current, 0.0) + max(0.0, (now - before).total_seconds() / 60)
    return spent, ended, current


def newest_start(lines: list[dict]) -> list[dict]:
    return lines[max((at for at, line in enumerate(lines) if START.match(line["text"])), default=0):]


def built(lines: list[dict], now: datetime | None, building: set[int], usual: float | None, stopped_at: int | None = None) -> float | None:
    """How much of the building is done, 0 to 1: the time so far in the stages that are `building`, against the `usual` one. Only one that ended is
    1. None: nobody knows how long it takes, or which stages build. `stopped_at`: the stage of a saved run, whose log can say that a stage ended that did not."""
    spent, ended, current = _stages(lines, now)
    so_far, builds = sum(spent.get(stage, 0.0) for stage in building), (stopped_at or current) in building
    if not building:
        return None
    if max(building) in ended:
        return ALMOST if builds else 1.0  # built once, and now corrected
    if not so_far and not builds:
        return 0.0
    return min(ALMOST, round(so_far / usual, 2)) if usual else None


def estimate(rows: list[dict], took: dict[int, float], issue: int, elapsed: float) -> dict:
    """What the past tasks that the driver merged itself `took`, and how much longer than `elapsed` the ones that took
    longer needed. The issue itself does not count."""
    merged = {row["issue"] for row in rows if row["result"] == "merged"} - {issue}
    past = sorted(total for number, total in took.items() if number in merged)
    longer = [total - elapsed for total in past if total > elapsed]
    return {"tasks": len(past), "low": past[0] if past else None, "high": past[-1] if past else None,
            "longer": len(longer), "more_low": longer[0] if longer else None,
            "more_high": longer[-1] if longer else None}


def added(rows: list[dict]) -> list[tuple[dict, float]]:
    """Each run with the cost it added to its issue: what its total is above the one before. A total that fell is of a
    run that was discarded and started again, and counts whole."""
    last: dict = {}
    found = []
    for row in rows:
        before, total = last.get(row["issue"], 0.0), row["cost"]
        if total is not None:
            last[row["issue"]] = total
        found.append((row, 0.0 if total is None else total - before if total >= before else total))
    return found


def spent(rows: list[dict], since: datetime) -> float:
    """The nominal cost of the runs that ended from `since` on."""
    return sum(cost for row, cost in added(rows) if row["ended"] >= since)


def share_per_cost(rows: list[dict], window: str) -> float | None:
    """How much the used share of `window` rose for each unit of cost, over the runs that say both. An estimate: what
    the person used by hand during a run is in it too. None when the rises are too small to say."""
    rises = costs = 0.0
    for row, cost in added(rows):
        before, after = _number(row["quota"].get(window)), _number(row["quota_after"].get(window))
        if cost > 0 and before is not None and after is not None and after >= before:  # a fall is a reset
            rises, costs = rises + after - before, costs + cost
    return rises / costs if round(rises, 6) >= 0.05 else None


def task_costs(rows: list[dict]) -> list[float]:
    """The total cost of each merged issue that has one, the cheapest first."""
    merged = {row["issue"] for row in rows if row["result"].startswith("merged")}
    total: dict = {}
    for row, cost in added(rows):
        total[row["issue"]] = total.get(row["issue"], 0.0) + cost
    return sorted(cost for issue, cost in total.items() if issue in merged and cost > 0)


def usual_cost(rows: list[dict]) -> tuple[float, float, int] | None:
    """The cost of a cheap task (25th percentile) and of a dear one (75th), and how many tasks that rests on. None when they are too few."""
    costs = task_costs(rows)
    quarter = (len(costs) - 1) // 4
    return (costs[quarter], costs[-1 - quarter], len(costs)) if len(costs) >= 5 else None


def fits(rows: list[dict], window: str, left: float) -> tuple[int, int] | None:
    """How many tasks fit in what is `left` of `window`: if they are dear, and if they are cheap."""
    usual, rate = usual_cost(rows), share_per_cost(rows, window)
    if usual is None or rate is None:
        return None
    cheap, dear, _ = usual
    return tuple(int(round(max(0.0, left) / (rate * cost), 6)) for cost in (dear, cheap))


def parse_log(text: str) -> list[dict]:
    """The lines of a run log with their instants. A line without a time goes with the one above it."""
    lines: list[dict] = []
    at = None
    for raw in text.split("\n"):
        found = LINE.match(raw)
        if not found:
            if raw.strip() and lines:
                lines[-1]["text"] += f"\n{raw.rstrip()}"
            continue
        clock = datetime.strptime(found[1], "%H:%M:%S").time()
        if start := START.match(found[2]):
            at = datetime.combine(datetime.fromisoformat(start[1]), clock)
        elif at is None:
            continue  # nothing says which day this is
        else:
            new = datetime.combine(at, clock)
            at = new + timedelta(days=1) if new < at - timedelta(hours=1) else max(new, at)  # past midnight
        lines.append({"at": at.astimezone(), "text": found[2]})
    return lines


def went_on(lines: list[dict], since: datetime) -> bool:
    """Whether a run got past its first two stages from `since` on. A start that is refused does not."""
    return any(line["at"] >= since and (stage := _STAGE.match(line["text"])) and int(stage[1]) > 2 for line in lines)


def refused_for_limit(lines: list[dict], since: datetime) -> tuple[datetime, set[str]] | None:
    """When the driver refused a start, from `since` on, and the windows of the plan limit it named. None: it did not, or not only for them."""
    said = [(line["at"], _REFUSED.match(line["text"])) for line in lines if line["at"] >= since and line["text"].startswith("refused: ")]
    return (said[-1][0], {_NAMES[found[2]] for _, found in said}) if said and all(found for _, found in said) else None


def _newest(readings: Iterable[tuple[datetime, dict]]) -> dict[str, tuple[datetime, float]]:
    newest: dict[str, tuple[datetime, float]] = {}
    for at, shares in readings:
        for window, share in shares.items():
            if window in WINDOWS and _number(share) is not None and (window not in newest or at > newest[window][0]):
                newest[window] = (at, float(share))
    return newest


def readings(lines: list[dict]) -> list[tuple[datetime, dict]]:
    """Each reading of the limit in the lines of a run log: {window: share}, with its instant."""
    found = []
    for line in lines:
        if _SENTENCE.match(line["text"]) or _failure(line["text"]):
            continue  # an agent that talks about the limit, or a command that does, did not read it
        if used := _USED.search(line["text"]):
            found.append((line["at"], {_NAMES[used[2]]: int(used[1]) / 100}))
        elif "quota used {" in line["text"]:
            try:
                found.append((line["at"], _dict(ast.literal_eval(line["text"].partition("quota used ")[2]))))
            except (ValueError, SyntaxError):
                continue
    return found


def log_quota(text: str) -> list[tuple[datetime, dict, datetime]]:
    """The newest reading of each window that a run log has: {window: share}, each with its instant and when its run began."""
    lines = parse_log(text)
    starts = [line["at"] for line in lines if START.match(line["text"])]
    return [(at, {window: share}, max(start for start in starts if start <= at)) for window, (at, share) in _newest(readings(lines)).items()]


def log_caps(text: str) -> list[tuple[datetime, dict]]:
    """Up to which share of each window the driver starts a task, as it says when it refuses one: {window: share}, each with its instant."""
    if "(cap " not in text:
        return []  # most logs: to parse all of them takes long
    return [(line["at"], {_NAMES[found[2]]: int(found[3]) / 100}) for line in parse_log(text)
            if (found := _REFUSED.match(line["text"])) and found[3]]


def caps(logs: list[list[tuple[datetime, dict]]]) -> dict[str, float]:
    """The newest cap of each window, `logs` as `log_caps` gives them. One that is not there: the driver never said it."""
    return {window: cap for window, (_, cap) in _newest(said for log in logs for said in log).items()}


def quota(rows: list[dict], logs: list[list[tuple[datetime, dict, datetime]]], now: datetime, renewed: dict[str, datetime] | None = None) -> dict:
    """The newest reading of each window, `logs` as `log_quota` gives them. No record holds a reset time: a reading older
    than its window is over. `renewed`: when a window last did, if known. A run that began before that says nothing of it."""
    renewed = renewed or {}
    # `quota_after` is left out: the ledger does not say its hour. The log has each reading with it.
    found = (*((row["started"], row["quota"], row["started"]) for row in rows), *(reading for log in logs for reading in log))
    newest = _newest((at, {window: share for window, share in shares.items() if window not in renewed or began >= renewed[window]})
                     for at, shares, began in found)
    return {window: {"share": newest[window][1], "at": newest[window][0], "over": now - newest[window][0] >= length}
            if window in newest else None for window, length in WINDOWS.items()}


def queue_end(text: str) -> dict | None:
    """When the last queue ended, and why."""
    at, _, rest = f"\n{text}".rpartition("\n--- ")[2].partition("\n")
    try:
        return {"at": instant(at.strip()), "why": rest.split("\n")[0]}
    except ValueError:
        return None


def made_by(rows: list[dict], lines: list[dict]) -> dict:
    """The last AI that did a task, by its lines of the ledger or its log, and its last effort. None: neither says it."""
    efforts = [session[3] for line in lines if (session := _SESSION.match(line["text"])) and session[3]]
    return {"ai": next((row["ai"] for row in reversed(rows) if row["ai"]), None) or run_view(lines, None)["ai"], "effort": efforts[-1] if efforts else None}


def _failure(text: str) -> tuple[str, str] | None:
    """The action that failed and what it answered, "" when nothing. None: the line does not say it, or not as docs/driver.md writes it."""
    if not text.startswith("failed: "):
        return None
    try:
        said = _dict(json.loads(text.removeprefix("failed: ").partition("\n")[0]))  # a line without a time can be under it
    except (ValueError, RecursionError):
        return None
    action, answer = said.get("action"), said.get("answer")
    return (action, answer.strip()) if isinstance(action, str) and isinstance(answer, str) else None


def run_view(lines: list[dict], now: datetime | None, root: str = "", worktrees: str = "") -> dict:
    """A run log as stages with their steps. `now` is None for a run that is over. `ai`: the last model the driver named, and its
    `effort`; of one that goes on, never of a run before it. `choosing`: this start has no AI yet, and may still name it.
    `failed` of a step: what its command answered, and the `line` that said so, by which a later step is known. None: nobody said that it failed."""
    stages: list[dict] = []
    starts: list[dict] = []  # each start of the driver on this issue
    sessions: list[dict] = []
    ai = effort = None
    for index, line in enumerate(lines):
        text = shorten(line["text"], root, worktrees)
        if START.match(text):
            starts.append({"at": line["at"], "end": line["at"], "counts": False})
            stages.append({"id": f"{index}", "number": None, "name": f"Start {len(starts)}", "at": line["at"],
                           "until": None, "steps": []})
            continue
        starts[-1]["end"] = line["at"]
        if stage := _STAGE.match(text):
            stages.append({"id": f"{index}", "number": int(stage[1]), "name": stage[2], "at": line["at"],
                           "until": None, "steps": []})
            starts[-1]["counts"] |= int(stage[1]) > 2  # a start refused before is no run, and the ledger has none
            if int(stage[1]) == START_STAGE:
                starts[-1]["begins"] = True
                if now is not None and not starts[-1].get("told"):
                    ai = effort = None  # what is above it is of a run that was discarded
            if stage[2] == "Author session":
                sessions.append({"kind": None, "first": not starts[-1].get("session")})
                starts[-1]["session"] = True
            continue
        if re.fullmatch(r"stage \d+ done", text):
            stages[-1]["until"] = line["at"]
            if (stages[-1]["number"] or 0) > START_STAGE:
                starts[-1]["told"] = True  # work was done: if no AI was named by now, its driver does not say it
            continue
        if model := _MODEL.fullmatch(text):
            # A driver can name it again when its program answers. The first name of a start says nothing of the effort before it.
            ai, effort = model[1], effort if model[1] == ai and starts[-1].get("told") else None
            starts[-1]["told"] = True
            continue
        if level := _EFFORT.fullmatch(text):
            effort = level[1]
            continue
        if failure := _failure(line["text"]):
            action, answer = failure
            # The newest one that did not fail yet: the same command can run again. Its own line, before the folders are dropped.
            step = next((step for step in reversed(stages[-1]["steps"]) if step["kind"] in ("tool", "note") and not step["failed"]
                         and lines[int(step["id"])]["text"].partition("\n")[0] == action.partition("\n")[0]), None)
            if step:
                step["failed"] = {"answer": shorten(answer, root, worktrees), "line": index}
                continue  # one of no step stays as it was written
        step = {"id": f"{index}", "at": line["at"], "kind": "note", "tool": None, "text": text, "failed": None}
        if sentence := _SENTENCE.fullmatch(text):
            step |= {"kind": sentence[1], "text": sentence[2].strip()}
        elif ended := _SESSION.match(text):
            if not sessions or sessions[-1]["kind"]:  # one that ran inside another stage
                sessions.append({"kind": None, "first": False})
            sessions[-1]["kind"] = ended[2]
            facts = [ended[4] and f"{round(int(ended[4]) / 60)} min", ended[5] and f"{ended[5]} turns",
                     ended[3] and f"{ended[3]} effort"]
            step["text"] = f"Session {ended[1]} ended ({ended[2].replace('_', ' ')}): {', '.join(filter(None, facts))}"
        elif tool := _TOOL.match(text.removeprefix("refused: ")):
            step |= {"kind": "refused" if text.startswith("refused: ") else "tool", "tool": tool[1],
                     "text": tool[2] or ""}
        if step["tool"] and sessions:
            sessions[-1]["worked"] = True
        if step["kind"] != "note" or _SESSION.match(text):
            starts[-1]["told"] = True  # the agent works already
        stages[-1]["steps"].append(step)
    # A start that only goes on, as to the merge, chooses no AI: the one of its run stands.
    newest = starts[-1] if starts else {}
    choosing = now is not None and not newest.get("told") and bool(not newest.get("counts") or newest.get("begins") or newest.get("session"))
    if choosing:
        ai = effort = None
    if now is not None and starts:
        starts[-1]["end"] = max(now, starts[-1]["at"])
        starts[-1]["counts"] = True
    # One that stopped before its first step, as when its tools could not be installed, was no session.
    sessions = [session for session in sessions if session["kind"] or session.get("worked")]
    numbered = [stage for stage in stages if stage["number"]]
    stage = numbered[-1] if numbered else None
    return {"stages": stages, "stage": stage, "last": stage["steps"][-1] if stage and stage["steps"] else None,
            "started": starts[-1]["at"] if starts else None, "starts": len(starts), "ai": ai, "effort": effort, "choosing": choosing,
            "minutes": sum((start["end"] - start["at"]).total_seconds() for start in starts if start["counts"]) / 60,
            "sessions": len(sessions),
            "repairs": sum(session["kind"] not in ("first", "continue") if session["kind"] else not session["first"]
                           for session in sessions)}


def shorten(text: str, root: str, worktrees: str) -> str:
    """Drops the folder of the project and of its worktrees, the same in every line."""
    if not root:
        return text
    base, trees = (re.escape(part.replace("\\", "/").rstrip("/")).replace("/", r"[\\/]") for part in (root, worktrees))
    # Not a longer name, as demo-two or demo.old for demo; a full stop that ends a sentence is no part of a name.
    return re.sub(rf"{base}(?!\.?[\w-])(?:[\\/]{trees}[\\/][^\\/\s\"']+)?[\\/]?", "", text, flags=re.IGNORECASE)


def _parts(asked: dict) -> dict:
    """What a request says beside its question (`ant_farm/asking.py`). None: it does not say it, or not in a way that can be shown."""
    says = {key: asked[key].strip() if isinstance(asked.get(key), str) and asked[key].strip() else None for key in ("what", "changes", "otherwise")}
    return says | {"seen": asked.get("seen") if type(asked.get("seen")) is bool else None, "pictures": asking.pictures(asked.get("pictures")),
                   "kind": asked.get("kind") if asked.get("kind") in asking.KINDS else None}


def _request(asked: object) -> dict | None:
    """What a run says of itself that waits for the yes, or stopped with a doubt no option settles."""
    asked = _dict(asked)
    return _parts(asked) | {"recommended": asked["recommended"] if asked.get("recommended") in asking.OWN else None,
                            "why": asked["why"] if isinstance(asked.get("why"), str) and asked["why"].strip() else None} if asked else None


def _review(said: object) -> dict | None:
    """What the review of a held run found. None: nobody noted it, or not whole: a part of it must not look like a review that passed."""
    said = _dict(said)
    points = said["points"] if isinstance(said.get("points"), list) else [None]
    if not isinstance(said.get("head"), str) or not all(
            isinstance(_dict(one).get("text"), str) and one["text"].strip() and type(one.get("fixed")) is bool for one in points):
        return None
    return {"head": said["head"], "points": [{"text": one["text"].strip(), "fixed": one["fixed"]} for one in points]}


def _question(asked: object) -> dict | None:
    """What a blocked run asks the person, when it is whole: a question that lost an option must not be answered."""
    found = {key: _dict(asked).get(key) for key in ("text", "options", "recommended", "why")}
    options = found["options"] if isinstance(found["options"], list) else []
    texts = [found["text"], *(_dict(option).get(key) for option in options for key in ("name", "meaning"))]
    if not options or not all(isinstance(text, str) and text.strip() for text in texts):
        return None
    if found["recommended"] not in (None, *(option["name"] for option in options)) or not isinstance(found["why"], str | None):
        return None
    return found | _parts(asked) | {"lacks": asking.lacks(asked), "options": [{"name": option["name"], "meaning": option["meaning"], "picture": _picture(option)} for option in options]}


def _picture(option: dict) -> str | None:
    return next((one["file"] for one in asking.pictures([{"file": option.get("picture")}])), None)


def _written(comment: str) -> list | None:
    """What the block of a comment holds. None: there is none, or it cannot be read."""
    lines = [line.rstrip() for line in comment.split("\n")]  # what is indented stays so: GitHub draws it as an example
    if lines.count("```question") != 1:
        return None
    block = lines[lines.index("```question") + 1:]
    try:
        asked = json.loads("\n".join(block[:block.index("```")]))
    except (ValueError, RecursionError):  # it never ends, or it is no JSON
        return None
    return asked if isinstance(asked, list) else [asked]


def written_questions(comment: str) -> list[dict]:
    """The questions in a comment, as docs/driver.md writes them, when their block is there once, each one is whole and an answer can quote them."""
    found = [_question(one) for one in _written(comment) or ()]
    return found if len(found) <= asking.MOST and all(found) and sum(len(one["text"]) for one in found) <= ASKED_LIMIT else []


def written_lacks(comment: str) -> list[str]:
    """What the questions in a comment lack, by `ant_farm/asking.py`. Every part, when there are none."""
    asked = _written(comment) or None
    return _lacks(asked, bool(written_questions(comment)))


def _lacks(asked: object, shown: bool) -> list[str]:
    """The same, and the question itself when it was written and cannot be shown."""
    found = asking.lacks(asked)
    return found if shown or not asked or "text" in found else ["text", *found]


def run_folders(folder: Path) -> dict[int, str]:
    """The folder of each issue that ever ran."""
    try:
        with os.scandir(folder / "runs") as found:
            return {int(entry.name): entry.path for entry in found if entry.name.isdigit()}
    except FileNotFoundError:
        return {}  # nothing ran yet


def kept_runs(folder: Path, files: Files, running: Iterable[int]) -> tuple[list[dict], list[int]]:
    """The saved states of runs that are not over, the one that stopped first in front, and the issues whose state could
    not be read. The state of a `running` issue is not opened: the driver could not replace it in that moment."""
    found, bad = [], []
    for issue, run in run_folders(folder).items():
        if issue in running:
            continue
        path = f"{run}/state.json"
        try:
            state = files.get(path, json.loads)
            question, held = _question(state.get("question")), state.get("held")  # a held one shows its request, whatever it asked before
            asked = None if held else state.get("question")
            found.append({key: state.get(key) for key in ("title", "stage", "pr", "stopped", "stopped_machine", "held",
                                                          "owner_asked", "worktree", "conversation")}
                         | {"issue": int(state["issue"]), "saved": os.stat(path).st_mtime, "question": question,
                            "request": _request(state.get("request")), "review": _review(state.get("review")) if held else None, "lacks": _lacks(asked, question is not None) if asked else asking.lacks(state.get("request"))})
        except FileNotFoundError:
            continue  # this run is over
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            bad.append(issue)
    return sorted(found, key=lambda run: run["saved"]), bad
