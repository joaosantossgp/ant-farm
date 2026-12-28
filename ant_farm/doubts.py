"""Notices when a rule of the app says what another reading of the app denies, and notes it as a failure. No AI is asked.

`CHECKS` is the list. A check compares only what the window has just read for the page: `Api` hands each answer to `Doubts.look`. It asks for
nothing, and writes nothing but the note. A reading that is missing, failed or old is never a contradiction.
"""
from __future__ import annotations

import threading
from collections.abc import Callable, Iterator
from datetime import datetime, timedelta
from typing import NamedTuple

from ant_farm import acts, failures, records
from ant_farm.board import GITHUB_EVERY_S, Project

OLD = timedelta(minutes=1)  # an answer older than this is missing. The page asks again every 3 s, and for the acts every 30 s when none is on its way
LATELY = timedelta(minutes=15)  # a reading of the plan limit. The window asks for one every 10 minutes
SECOND = timedelta(seconds=1)  # a run log has whole seconds, and the ledger may have more

Found = Iterator[tuple[object, float | None, float | None]]  # what it is about, and the numbers of the note: what was expected, and what came


class Check(NamedTuple):
    name: str
    reads: tuple[str, ...]  # the answers it compares, as `Api` calls them
    lasts: timedelta  # for how long they have to disagree: one may be a little older than the other
    says: str  # the kind of the failure
    place: str  # its place: the rule that may be wrong
    compare: Callable[..., Found]


def _limit(projects: list[Project], now: datetime, land: dict, deeds: list[dict]) -> Found:
    """A start waits for the plan limit to renew, or would, while every window of it was read lately and is under what that driver accepts."""
    read = {window: one["share"] for window, one in land["limit"].items() if one and not one["over"] and now - one["at"] <= LATELY}
    if len(read) < len(records.WINDOWS):
        return
    for index, (project, one) in enumerate(zip(projects, land["projects"])):
        # `until` None: nobody said when it renews, and the start is tried again soon
        waits = any(deed["project"] == index and deed["why"] and deed["why"]["code"] == "waits_limit" and deed["why"]["until"] for deed in deeds)
        caps = records.caps(project._logs(float("inf"), records.log_caps))  # as `land.every` has just read them
        if caps and (waits or one["limited"]):
            # A window whose cap was never said counts with the smallest one
            cap, share = min(((caps.get(window, min(caps.values())), share) for window, share in read.items()), key=lambda pair: pair[0] - pair[1])
            if share < cap:
                yield index, cap, share


def _queue(projects: list[Project], _: datetime, land: dict, board: dict, deeds: list[dict]) -> Found:
    """Nothing can start, while GitHub has a ready task that nothing keeps: the board gives no reason, and it is in no line."""
    index = board["index"]
    project, one = projects[index], land["projects"][index]
    if one["queued"] != 0 or one["problem"] or not (gh := project.github):
        return
    told = {item["issue"] for item in (*board["running"], *board["needs"], *(board["delivered"] or ()), *(item for item in board["next"] if item["why"]))}
    told |= {deed["issue"] for deed in deeds if deed["project"] == index and deed["state"] in acts.OPEN}
    free = [issue for issue in gh["ready"] if issue["issue"] not in told and project.config["labels"]["waits"] not in issue["labels"]
            and project._refusal(issue, gh, {}) is None]
    if free:
        yield index, len(free), 0


def _run(projects: list[Project], _: datetime, land: dict, board: dict) -> Found:
    """A task is shown at work, while no program of the driver is there, or the ledger says that this run ended."""
    started = {run["issue"]: run["view"]["started"] for run in board["running"] if run["view"]}
    try:
        ended = {row["issue"]: row["ended"] for row in projects[board["index"]]._ledger()[0]}  # as the board has just read it. The last line of a task wins
    except OSError:
        ended = {}
    for run in land["projects"][board["index"]]["running"]:
        began, over = started.get(run["issue"]), ended.get(run["issue"])
        if board["lock"] in ("none", "dead") or began and over and began + SECOND < over:
            yield (board["index"], run["issue"]), None, None


def _wait(_: list[Project], __: datetime, board: dict) -> Found:
    """A task waits for the person since before it was merged, and GitHub was read after that. One that waits since later asks something new."""
    looked = board["github"]["at"]
    if not looked or board["github"]["failed"]:
        return
    merged = {item["issue"]: item["at"] for item in board["delivered"] or ()}
    for need in board["needs"]:
        if need["since"] and (at := merged.get(need["issue"])) and need["since"] < at < looked:
            yield (board["index"], need["issue"]), None, None


def _total(_: list[Project], __: datetime, management: dict) -> Found:
    """In "Gestão", the days do not add up to the tasks, or the stages to all of the time."""
    for name in ("last", "before"):
        group = management[name]
        if (days := sum(group["days"].values())) != group["tasks"]:
            yield (name, "days"), group["tasks"], days
        if group["enough"] and (parts := group["stages"]["parts"]) and abs((whole := sum(parts.values())) - 1) > 1e-6:
            yield (name, "stages"), 1, whole


CHECKS = (
    Check("limit", ("land", "acts"), timedelta(minutes=10), "limit_over_with_room_left", "ant_farm/acts.py _wait_for_limit", _limit),
    Check("queue", ("land", "board", "acts"), timedelta(minutes=2), "nothing_to_start_with_a_free_task", "ant_farm/board.py _next", _queue),
    # The driver writes the ledger first, and then cleans up
    Check("run", ("land", "board"), timedelta(minutes=5), "at_work_with_its_program_gone", "ant_farm/board.py _running", _run),
    # A look at GitHub may fall between the merge and the end of the task, and counts until the next one
    Check("wait", ("board",), timedelta(seconds=2 * GITHUB_EVERY_S), "waits_for_the_person_and_is_merged", "ant_farm/board.py _needs", _wait),
    Check("total", ("management",), timedelta(0), "numbers_do_not_add_up", "ant_farm/measures.py _group", _total),  # one answer: nothing in it is older
)


class Doubts:
    """What the window read last, and since when two of its readings disagree."""

    def __init__(self, projects: list[Project]) -> None:
        self._projects = projects
        self._read: dict[str, tuple[datetime, object]] = {}
        self._open: dict[str, dict[object, tuple[datetime, datetime, bool]]] = {}  # by check: since when, when it was last seen, and whether it was noted
        self._lock = threading.Lock()  # the page asks for more than one thing at a time

    def look(self, name: str, answer: object, now: datetime | None = None) -> None:
        """The window has just read `answer`. Each disagreement is noted once, until it ends. Never raises."""
        now = now or datetime.now().astimezone()
        with self._lock:
            self._read[name] = now, answer
            fresh = {one: said for one, (at, said) in self._read.items() if _soon(at, now)}
            for check in CHECKS:
                if name in check.reads and fresh.keys() >= set(check.reads):
                    try:
                        self._compare(check, now, [fresh[one] for one in check.reads])
                    except Exception as exc:  # the page still gets its answer
                        failures.caught(exc)

    def _compare(self, check: Check, now: datetime, answers: list) -> None:
        before, self._open[check.name] = self._open.get(check.name, {}), {}
        for about, expected, came in check.compare(self._projects, now, *answers):
            since, last, noted = before.get(about, (now, now, False))
            if not _soon(last, now):  # nobody looked meanwhile, and it may have ended
                since, noted = now, False
            if not noted and now - since >= check.lasts:
                failures.note(check.place, check.says, expected, came)
                noted = True
            self._open[check.name][about] = since, now, noted


def _soon(at: datetime, now: datetime) -> bool:
    return timedelta(0) <= now - at <= OLD
