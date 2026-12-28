"""Where the agents of each project lose time: python -m ant_farm.stumbles --config FILE

Arithmetic alone, over the rows that `measures.py` keeps: it opens no log and no ledger, and writes nothing. It prints JSON for an
agent. What each field means: docs/data-sources.md.
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from datetime import datetime, timedelta
from pathlib import Path

from ant_farm import measures, records, shared
from ant_farm.board import Project

DAYS = 30
MOST = 5  # findings of a project
# Each kind: from which figure on it is a finding, and what the figure is.
KINDS = {
    # A run has some ten stages: one with half of the time is where a gain shows.
    "slow_stage": (0.5, "share of the time of all the stages that this one takes"),
    # A task now and then needs a second look. One in three is a habit.
    "corrected": (1 / 3, "share of the tasks that needed a session to correct"),
    # A start goes wrong by the machine or the limit now and then. One task in five is more than bad luck.
    "started_again": (0.2, "share of the tasks started more than once, the start after the yes of the person not counted"),
    # An agent tries a tool or two that it may not use, and goes on. From three on it is looking for a way around.
    "refused": (3, "refused tools for each task"),
    # A person does not look all the time: under an hour nobody was late.
    "waited": (60, "minutes between green and merged for each task, those that waited for nobody included"),
    # Tasks differ in size. When a quarter of them takes twice the usual, the size alone does not say it.
    "slow_tasks": (2, "how many times the usual task (the median) the slow ones take (from the 75th percentile on)"),
}


def _no_log(row: dict) -> bool:
    return bool({"log", "part of the log"} & set(row["missing"]))


def _again(row: dict) -> int | None:
    """The starts after the first. The driver holds a green task for the person, and is started once more to merge it: that one is no stumble.
    Without the whole log nobody knows whether it was held. Two starts can then be that; of three or more, only one can."""
    starts, no_log = row.get("starts"), _no_log(row)
    if starts is None or starts == 2 and no_log:
        return None
    return max(0, starts - 1 - (row["how"] == "merged" and (no_log or row.get("green_minutes") is not None)))


def _waited(row: dict) -> float | None:
    if row["how"] != "merged":
        return None  # its hour is when the driver saw the merge, which can be long after it
    if row.get("green_minutes") is None and not _no_log(row):
        return 0  # the driver held it for nobody
    return row.get("green_minutes")


def _part(row: dict, count: float, whole: str, of: str) -> float | None:
    """The minutes of `count` sessions, starts or turns, as an even part of all of them: the rows do not have the minutes of each."""
    return row[whole] * count / row[of] if row.get(whole) is not None and row.get(of) else None


def _tool(rows: list[dict]) -> dict:
    """The tool that is refused most, its calls, and how many of the tasks with a refused tool name theirs: a row of before has only the number."""
    named = [row["refused_by_tool"] for row in rows if row.get("refused_by_tool")]
    calls: Counter = Counter()
    for tools in named:
        calls.update(tools)
    ((tool, count),) = calls.most_common(1) or [("not known: the rows do not name the tools", None)]
    return {"tool": tool, "tool_calls": count, "tool_from": len(named)}


def _look(rows: list[dict]) -> dict:
    """The findings of one project, the kinds that found no place among them, and on how many tasks each kind could be looked at."""
    (group,) = measures.summary(rows)["projects"].values()
    parts, usual, slow = group["stages"]["parts"] or {}, group["minutes"]["median"], group["minutes"]["p75"]
    stage = max(parts, key=parts.get, default=None)

    def mean(counts: list[float]) -> float:
        return sum(counts) / len(counts)

    def share(counts: list[float]) -> float:
        return mean([count > 0 for count in counts])

    def over(row: dict) -> float | None:
        if row.get("minutes") is None or usual is None:
            return row.get("minutes")
        return row["minutes"] - usual if row["minutes"] >= slow else 0

    # Of each kind: how much of it a task has, None when its row does not say; the figure; and the minutes that cost.
    looks = {
        "slow_stage": (lambda row: row["stages"].get(stage, 0) if row.get("stages") else None, lambda _: parts.get(stage, 0), lambda _, count: count),
        "corrected": (lambda row: row.get("corrections"), share, lambda row, count: _part(row, count, "ai_minutes", "sessions")),
        "started_again": (_again, share, lambda row, count: _part(row, count, "minutes", "starts")),
        # One turn can hold many refused tools, and costs its minutes once.
        "refused": (lambda row: row.get("refused"), mean, lambda row, count: _part(row, min(count, row.get("turns") or 0), "ai_minutes", "turns")),
        "waited": (_waited, mean, lambda _, count: count),
        "slow_tasks": (over, lambda _: slow / usual if usual else 0, lambda _, count: count),
    }
    findings, looked = [], {}
    for kind, (count_of, figure_of, cost_of) in looks.items():
        known = [(row, count) for row in rows if (count := count_of(row)) is not None]
        looked[kind] = {"tasks": len(known), "missing": len(rows) - len(known), "enough": len(known) >= measures.FEW}
        if not looked[kind]["enough"]:
            continue
        least, means = KINDS[kind]
        figure = figure_of([count for _, count in known])
        if figure < least:
            continue
        shown = sorted(((row, count) for row, count in known if count > 0), key=lambda one: one[1], reverse=True)
        costs = [cost for row, count in shown if (cost := cost_of(row, count)) is not None]
        findings.append({"kind": kind, "figure": round(figure, 2), "means": means, "tasks": len(shown), "of": len(known),
                         "minutes": round(sum(costs)) if costs else None, "minutes_from": len(costs), "where": [row["number"] for row, _ in shown[:3]]}
                        | ({"stage": stage} if kind == "slow_stage" else {})
                        | (_tool([row for row, _ in shown]) if kind == "refused" else {}))
    findings.sort(key=lambda one: -1 if one["minutes"] is None else one["minutes"], reverse=True)
    return {"findings": findings[:MOST], "left_out": [one["kind"] for one in findings[MOST:]], "looked": looked}


def _project(rows: list[dict], now: datetime) -> dict:
    ends = [datetime.fromisoformat(row.get("merged") or row["ended"]) for row in rows]
    recent = [row for row, end in zip(rows, ends) if end >= now - timedelta(days=DAYS)]
    found = {"tasks": len(recent), "newest": max(ends).isoformat() if ends else None, "note": None, "findings": None, "left_out": None,
             "looked": None}
    if not rows:
        return found | {"note": "no finished task of it is measured yet: python -m ant_farm.measures does it"}
    if len(recent) < measures.FEW:
        return found | {"note": f"too little to tell: {len(recent)} measured in the last {DAYS} days, and it takes {measures.FEW}"}
    return found | _look(recent)


def stumbles(projects: list[Project], now: datetime) -> dict:
    """What stands out in each project. `findings` is null, never empty, when nobody could look; `error` and `note` say why."""
    answer = {"at": now.isoformat(), "days": DAYS, "error": None, "projects": []}
    try:
        table = measures._table(shared() / "measures.jsonl")
    except OSError as exc:
        return answer | {"error": f"the kept measures could not be read: {records.reason(exc)}"}
    except ValueError:  # its text has the path
        return answer | {"error": "the kept measures have a row that cannot be read, and were left as they are"}
    for project in projects:
        rows = [row for (repo, _), row in table.items() if repo == project.config["repo"]]
        try:
            found = _project(rows, now)
        except (ValueError, KeyError, TypeError, AttributeError):
            found = {"tasks": None, "newest": None, "note": "its rows cannot be read", "findings": None, "left_out": None, "looked": None}
        answer["projects"].append({"name": project.config["name"]} | found)
    return answer


def main() -> int:
    from ant_farm.__main__ import HOME, Api  # what the window needs is loaded only by the command

    parser = argparse.ArgumentParser(prog="python -m ant_farm.stumbles", description="Say where the agents lose time, as JSON.")
    parser.add_argument("--config", type=Path, default=HOME / "config.local.json", metavar="FILE")
    args = parser.parse_args()
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")  # a name can have any letter
    api = Api(args.config.resolve())
    if api._problem:
        print(api._problem, file=sys.stderr)
        return 1
    found = stumbles(api._projects, datetime.now().astimezone())
    print(json.dumps(found, indent=2))
    return 1 if found["error"] else 0


if __name__ == "__main__":
    sys.exit(main())
