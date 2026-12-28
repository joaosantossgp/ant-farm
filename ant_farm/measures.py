"""What each finished task took: python -m ant_farm.measures [--config FILE] [--json]

One row for each task that was merged, all its runs together, worked out from the ledger and the run.log of its project and
kept in `measures.jsonl` of the shared folder, so that it survives when the driver cleans its logs. What each field means, and
how it is worked out: docs/data-sources.md. What the records do not say is None, and `missing` names it.
"""
from __future__ import annotations

import argparse
import json
import re
import statistics
import sys
from collections import Counter
from collections.abc import Iterator
from datetime import datetime, timedelta
from itertools import zip_longest
from pathlib import Path

from ant_farm import kept, records, shared
from ant_farm.board import Project

FEW = 5  # tasks: under it a summary says nothing
DAYS = 30  # of `lately`, today included, and of the days before that it is compared with
SLACK = timedelta(minutes=5)  # how long before the end of its run a whole log can have its last line
AUTHOR = "Author session"
TOKENS = ("input", "cache_read", "cache_write", "output")
POINTS = {window: f"points_{window}" for window in records.WINDOWS}
COST = "nominal_cost_usd"  # what the tokens would cost by the list price. Nobody pays it: it only weighs one task against another
FIGURES = ("minutes", "weight", *TOKENS, *POINTS.values())  # what a summary has the median and the percentiles of
OF_LOG = ("stages", "ai_minutes", "github_minutes", "sessions", "corrections", "rounds", "reviews", "refused", *TOKENS, "turns", COST)


def _by_other(row: dict) -> bool:
    """Merged by somebody else. The driver only noted it at its next start, so its times are not of a run."""
    return row["result"].startswith("merged") and row["result"] != "merged"


def _starts(lines: list[dict]) -> list[list[dict]]:
    """The lines of each start that had the task."""
    starts: list[list[dict]] = []
    for line in lines:
        if records.START.match(line["text"]):
            starts.append([])
        starts[-1].append(line)
    return [start for start in starts if records.went_on(start, start[0]["at"])]


def _runs(rows: list[dict], starts: list[list[dict]]) -> list[tuple[datetime, datetime]]:
    """When the task ran, by the ledger and the log together: a killed start is only in the log."""
    runs: list[tuple[datetime, datetime]] = []
    for began, ended in sorted([(row["started"], row["ended"]) for row in rows if not _by_other(row)]
                               + [(start[0]["at"], start[-1]["at"]) for start in starts]):
        if runs and began < runs[-1][1]:
            runs[-1] = (runs[-1][0], max(runs[-1][1], ended))
        else:
            runs.append((began, ended))
    return runs


def _stages(start: list[dict]) -> Iterator[tuple[dict, float]]:
    """Each stage of a start with its minutes. One that never ended goes up to the next, or to the last line."""
    stages = [stage for stage in records.run_view(start, None)["stages"] if stage["number"]]
    for stage, after in zip_longest(stages, stages[1:]):
        yield stage, ((stage["until"] or (after or start[-1])["at"]) - stage["at"]).total_seconds() / 60


def _of_log(starts: list[list[dict]]) -> dict:
    """The figures that only a whole log can give."""
    view = records.run_view([line for start in starts for line in start], None)
    stages: Counter = Counter()
    worked: list[float | None] = []  # minutes of the AI
    waited: list[float] = []
    ended: list[str] = []  # the lines of the sessions that ended
    reviews: list[str] = []
    kinds: Counter = Counter()
    rounds, fresh = 0, True  # work that no review has seen
    for start in starts:
        for stage, minutes in _stages(start):
            stages[str(stage["number"])] += minutes
            texts = [start[int(step["id"])]["text"] for step in stage["steps"]]
            sessions = [found for text in texts if (found := records._SESSION.match(text))]
            ended += [found.string for found in sessions]
            reviews += [text for text in texts if re.match(r"review: \d+ turns", text)]
            kinds.update(step["kind"] for step in stage["steps"])
            if stage["name"] == AUTHOR:
                worked.append(minutes)
            else:
                worked += [int(found[4]) / 60 if found[4] else None for found in sessions]
            if stage["name"].startswith("Wait for"):
                waited.append(minutes)
                if "review" in stage["name"]:
                    rounds, fresh = rounds + fresh, False
            fresh |= stage["name"] == AUTHOR or bool(sessions)

    def total(word: str, texts: list[str] = ended) -> float | None:
        """Of all the sessions, or None: without one of them the sum would be short."""
        found = [re.search(rf"[,:] {word} (\d+(?:\.\d+)?(?:e-?\d+)?)(?=, |\s*$)", text.partition("quota used")[0]) for text in texts]
        if not ended or len(ended) != view["sessions"] or not all(found):
            return None
        value = sum(float(one[1]) for one in found)
        return int(value) if value.is_integer() else value

    cost = total("cost_usd", ended + reviews)

    return {"stages": {number: round(minutes, 2) for number, minutes in sorted(stages.items(), key=lambda one: int(one[0]))},
            "ai_minutes": round(sum(worked), 2) if worked and None not in worked else None,
            "github_minutes": round(sum(waited), 2) if waited else None,
            "sessions": view["sessions"] or None, "corrections": view["repairs"] if view["sessions"] else None,
            "rounds": rounds or None, "reviews": len(reviews) or None,
            "refused": kinds["refused"] if kinds["refused"] or kinds["tool"] else None,  # some drivers write no commands
            **{kind: total(kind) for kind in TOKENS}, "turns": total("turns"), COST: None if cost is None else round(cost, 4)}


def _points(window: str, runs: list[tuple[datetime, datetime]], found: list[tuple[datetime, dict]]) -> float | None:
    """How much of `window` all the runs used, from the first to the last reading of each. None when a run has no two
    readings, or when the share fell: the window was renewed."""
    points = 0.0
    for began, ended in runs:
        shares = [share for at, said in found if began <= at <= ended and (share := records._number(said.get(window))) is not None]
        if len(shares) < 2 or any(after < before for before, after in zip(shares, shares[1:])):
            return None
        points += (shares[-1] - shares[0]) * 100
    return round(points, 1) if runs else None


def _row(repo: str, issue: int, rows: list[dict], lines: list[dict], alone: bool | None) -> dict:
    own, starts = [row for row in rows if not _by_other(row)], _starts(lines)
    last, runs = [row for row in rows if row["result"].startswith("merged")][-1], _runs(rows, starts)
    # Every run of the ledger must be in the log up to its end. Else its figures would be short, and none is given.
    whole = bool(starts) and all(any(start[0]["at"] < row["ended"] <= start[-1]["at"] + SLACK for start in starts) for row in own)
    if _by_other(last):  # when the driver saw it: the log has no other hour
        merged = next((line["at"] for line in reversed(lines) if line["text"].startswith("merged: PR #")), None)
    else:
        done = [stage["until"] for start in starts for stage, _ in _stages(start) if stage["name"] == "Merge" and stage["until"]]
        merged = min(done[-1], last["ended"]) if done else last["ended"]
    green = [line["at"] for line in lines if line["text"].startswith("green: ") and merged and line["at"] <= merged]
    found = [reading for row in own for reading in ((row["started"], row["quota"]), (row["ended"], row["quota_after"]))]
    found = sorted(found + (records.readings(lines) if whole else []), key=lambda reading: reading[0])
    view = records.run_view(lines, None)
    efforts = [session[3] for line in lines if (session := records._SESSION.match(line["text"])) and session[3]]
    row = {"project": repo, "number": issue, "pr": last["pr"] if type(last["pr"]) is int else None,
           "how": "merged by somebody else" if _by_other(last) else "merged",
           "ai": view["ai"] or next((row["ai"] for row in reversed(rows) if row["ai"]), None), "effort": efforts[-1] if efforts else None,
           "started": runs[0][0].isoformat() if runs else None, "merged": merged and merged.isoformat(), "ended": last["ended"].isoformat(),
           "minutes": round(sum((ended - began).total_seconds() for began, ended in runs) / 60, 2) if runs else None,
           "green_minutes": round((merged - green[-1]).total_seconds() / 60, 2) if green else None,
           "starts": max(len(starts), len(own)) or None,
           **(_of_log(starts) if whole else dict.fromkeys(OF_LOG)),
           **{name: _points(window, runs, found) for window, name in POINTS.items()},
           "overlapped": None if alone is None else not alone}
    part = [] if whole else ["part of the log" if starts else "log"]
    return row | {"missing": part + [name for name, value in row.items() if value is None]}


def measure(projects: list[Project]) -> tuple[list[dict], list[str]]:
    """The row of each finished task whose records are there, and what could not be read."""
    tasks: dict[tuple[str, int], tuple[list[dict], list[dict]]] = {}
    problems, unread = [], False
    for project in projects:
        name = project.config["name"]
        if project.folder is None:
            problems.append(f"{name}: it has no driver here, so nothing is measured")
            continue
        try:
            rows, bad = project._ledger()
            issues = records.run_folders(project.folder).keys() | {row["issue"] for row in rows}
        except OSError as exc:
            problems.append(f"{name}: its records could not be read: {records.reason(exc)}")
            unread = True
            continue
        if bad:
            problems.append(f"{name}: its ledger has lines that cannot be read, left out: {', '.join(map(str, bad))}")
            unread = True  # nobody knows when those runs were
        for issue in issues:
            try:
                lines = project._log(project.folder, issue)
            except FileNotFoundError:
                lines = []  # the row says that there is no log
            except (OSError, ValueError) as exc:
                why = records.reason(exc) if isinstance(exc, OSError) else "it has a time that does not exist"
                problems.append(f"{name}: the log of #{issue} could not be read: {why}")
                lines, unread = [], True  # a killed start is only there
            tasks[project.config["repo"], issue] = [row for row in rows if row["issue"] == issue], lines
    runs = {task: _runs(rows, _starts(lines)) for task, (rows, lines) in tasks.items()}

    def alone(task: tuple[str, int]) -> bool | None:
        """Whether no other run used the limit meanwhile. None: some record of a project was not read."""
        if any(began < end and start < ended for other, spans in runs.items() if other != task
               for start, end in spans for began, ended in runs[task]):
            return False
        return None if unread or not runs[task] else True

    return [_row(*task, rows, lines, alone(task)) for task, (rows, lines) in tasks.items()
            if any(row["result"].startswith("merged") for row in rows)], problems


def _newer(old: dict | None, new: dict) -> dict:
    """The row to keep. One that lost a figure, with no later run, is of records that are gone: the old one stays.
    An overlap that either of them saw holds: the other run can be read only later, or be gone by now."""
    if not old:
        return new
    lost = old["ended"] == new["ended"] and any(value is not None and new.get(name) is None for name, value in old.items())
    row = old if lost else new
    if old["overlapped"] or new["overlapped"]:
        return row | {"overlapped": True, "missing": [name for name in row["missing"] if name != "overlapped"]}
    return row


def _parsed(text: str) -> dict[tuple[str, int], dict]:
    rows = [json.loads(line) for line in text.splitlines() if line.strip()]
    return {(row["project"], row["number"]): row for row in rows if (row["ended"], row["missing"], row["overlapped"])}


def _table(path: Path) -> dict[tuple[str, int], dict]:
    try:
        return _parsed(kept.patiently(lambda: path.read_text(encoding="utf-8")))
    except FileNotFoundError:
        return {}
    except (ValueError, KeyError, TypeError) as exc:
        raise ValueError(f"{path} cannot be read, and was left as it is: {exc!r}") from exc


def update(projects: list[Project]) -> tuple[list[dict], list[str]]:
    """Brings the table up to date. Every row of it, the oldest first, and what could not be read."""
    found, problems = measure(projects)
    with kept.alone():
        path = shared() / "measures.jsonl"
        old = _table(path)
        new = old | {key: _newer(old.get(key), row) for row in found for key in [(row["project"], row["number"])]}
        rows = sorted(new.values(), key=lambda row: datetime.fromisoformat(row["ended"]))
        if new != old:
            kept.put(path, "".join(f"{json.dumps(row)}\n" for row in rows).encode())
    return rows, problems


def _day(row: dict) -> str:
    return (row.get("merged") or row["ended"])[:10]


def _spread(values: list[float]) -> dict:
    low, median, high = statistics.quantiles(values, n=4, method="inclusive") if len(values) >= FEW else (None,) * 3
    return {"tasks": len(values), "p25": low, "median": median, "p75": high}


def _group(rows: list[dict]) -> dict:
    found = {"tasks": len(rows), "enough": len(rows) >= FEW, "days": dict(sorted(Counter(map(_day, rows)).items()))}
    if not found["enough"]:
        return found
    for name in FIGURES:
        values = [row[name] for row in rows if row.get(name) is not None and (name not in POINTS.values() or row["overlapped"] is False)]
        found[name] = _spread(values)
        if name in POINTS.values():  # they come as whole points: the median of many small tasks is 0, and they are not free
            found[name]["per_task"] = sum(values) / len(values) if len(values) >= FEW else None
    staged = [row["stages"] for row in rows if row.get("stages")]
    total: Counter = Counter()
    for stages in staged:
        total.update(stages)
    whole = sum(total.values())
    corrected = [row["corrections"] > 0 for row in rows if row.get("corrections") is not None]
    again = [row["starts"] > 1 for row in rows if row.get("starts") is not None]
    either = [bool(row.get("corrections")) or (row.get("starts") or 0) > 1 for row in rows
              if row.get("corrections") is not None and row.get("starts") is not None]
    # Without a whole log nobody knows whether a task waited, and one that somebody else merged has not the hour of its merge.
    waits = [row.get("green_minutes") for row in rows if row.get("how") == "merged" and (row.get("green_minutes") is not None or row.get("stages") is not None)]
    return found | {
        "beside": sum(row["overlapped"] is True for row in rows), "waited": _spread([wait for wait in waits if wait is not None]) | {"of": len(waits)},
        "stages": {"tasks": len(staged), "parts": {number: minutes / whole for number, minutes in sorted(total.items(), key=lambda one: int(one[0]))}
                   if len(staged) >= FEW and whole else None, "minutes": whole / len(staged) if len(staged) >= FEW else None},
        **{name: {"tasks": sum(those), "of": len(those)} for name, those in (("corrected", corrected), ("started_again", again), ("either", either))}}


def summary(rows: list[dict]) -> dict:
    """The figures of each project and of each month. The weight of a task is its nominal cost, with the median of its project as 1."""
    costs: dict[str, list[float]] = {}
    for row in rows:
        if row.get(COST) is not None:
            costs.setdefault(row["project"], []).append(row[COST])
    middle = {project: _spread(those)["median"] for project, those in costs.items()}
    rows = [row | {"weight": row[COST] / middle[row["project"]] if row.get(COST) is not None and middle[row["project"]] else None} for row in rows]
    return {name: {key: _group([row for row in rows if of(row) == key]) for key in sorted({of(row) for row in rows})}
            for name, of in (("projects", lambda row: row["project"]), ("months", lambda row: _day(row)[:7]))}


def lately(projects: list[Project], project: Project, now: datetime) -> dict:
    """Brings the table up to date, and gives the summary of `project` for the last DAYS days and for the DAYS before. `stages`: their names, by the newest
    log that says each. `problems`: what of its records was not read. `others`: the projects of which nobody knows what ran beside, for the same reason."""
    rows, problems = update(projects)
    rows = [row for row in rows if row["project"] == project.config["repo"]]
    first, before = ((now.date() - timedelta(days=days - 1)).isoformat() for days in (DAYS, 2 * DAYS))
    names: dict[str, str] = {}
    for row in rows:
        try:
            lines = project._log(project.folder, row["number"])
        except (OSError, ValueError):
            continue  # it is gone, or `problems` says why
        names |= {stage[1]: stage[2] for line in lines if (stage := records._STAGE.match(line["text"]))}
    own = f"{project.config['name']}: "
    return {"at": now.isoformat(), "last": _group([row for row in rows if _day(row) >= first]), "before": _group([row for row in rows if before <= _day(row) < first]),
            "stages": names, "problems": [problem.removeprefix(own) for problem in problems if problem.startswith(own)],
            "others": [name for one in projects if one.folder and (name := one.config["name"]) != project.config["name"]
                       and any(problem.startswith(f"{name}: ") for problem in problems)]}


def usual_minutes(text: str) -> dict[str, dict]:
    """The minutes of the summary, by the `repo` of each project that has enough tasks. Empty for a broken table: the command says that it is."""
    try:
        groups = summary(list(_parsed(text).values()))["projects"]
    except (ValueError, KeyError, TypeError, AttributeError):
        return {}
    return {repo: group["minutes"] for repo, group in groups.items() if group["enough"] and group["minutes"]["p25"] is not None}


def _short(value: float) -> str:
    if value < 10:
        return f"{value:.1f}".removesuffix(".0")
    return f"{value / 1e6:.1f}M" if value >= 1e6 else f"{value / 1e3:.0f}k" if value >= 1e4 else f"{value:.0f}"


def _cell(one: dict) -> str:
    if one["median"] is None:
        return "not known"
    text = f"{_short(one['median'])} ({_short(one['p25'])}-{_short(one['p75'])})"
    return f"{text}, {one['per_task']:.2f} a task" if "per_task" in one else text


def table(found: dict) -> str:
    """The summary for a person: the median, and in brackets the 25th and the 75th percentile."""
    lines = [["", "tasks", "minutes", "weight", "input", "cache read", "cache write", "output", "% of 5 h", "% of week", "corrected", "started again", "either", "time by stage"]]
    for groups in found.values():
        for name, group in groups.items():
            if not group["enough"]:
                lines.append([name, str(group["tasks"]), f"too few tasks to say: under {FEW}"])
                continue
            parts = group["stages"]["parts"]
            lines.append([name, str(group["tasks"]), *(_cell(group[figure]) for figure in FIGURES),
                          *(f"{group[key]['tasks']} of {group[key]['of']}" for key in ("corrected", "started_again", "either")),
                          ", ".join(f"{number}: {part:.0%}" for number, part in parts.items()) if parts else "not known"])
    widths = [max(len(line[at]) for line in lines if len(line) > at and (len(line) > 3 or at < 2)) for at in range(len(lines[0]))]
    text = ["  ".join(cell.ljust(width) for cell, width in zip(line, widths)).rstrip() for line in lines]
    days = Counter()
    for month in found["months"].values():
        days.update(month["days"])
    return "\n".join([*text, "", "Tasks by day, the last 14 with any: " + (", ".join(f"{day}: {count}" for day, count in sorted(days.items())[-14:]) or "none")])


def main() -> int:
    from ant_farm.__main__ import HOME, Api  # what the window needs is loaded only by the command

    parser = argparse.ArgumentParser(prog="python -m ant_farm.measures", description="Measure every finished task.")
    parser.add_argument("--config", type=Path, default=HOME / "config.local.json", metavar="FILE")
    parser.add_argument("--json", action="store_true", help="print the rows and the summary for an agent")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # a name can have any letter
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    api = Api(args.config.resolve())
    if api._problem:
        print(api._problem, file=sys.stderr)
        return 1
    try:
        rows, problems = update(api._projects)
    except (OSError, ValueError) as exc:
        print(f"The measures were not brought up to date: {exc}", file=sys.stderr)
        return 1
    found = summary(rows)
    if args.json:
        print(json.dumps({"rows": rows, "summary": found, "problems": problems}, indent=2))
    else:
        print("\n".join([table(found), *problems]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
