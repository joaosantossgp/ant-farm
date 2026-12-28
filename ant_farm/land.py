"""Every project in a short form, for the view of all of them at once.

It is made from what `Project` reads for its board, and never from a replay. What is not known is None, not zero.
`Land` in ui/src/lib/bridge.ts says what each field is.
"""
from __future__ import annotations

from contextlib import suppress
from datetime import datetime, timedelta

from ant_farm import failures, records, shared
from ant_farm.records import DAYS
from ant_farm.board import ONE_UNREAD, Project, _active, _closed, _died, _one_unread, _split, _state, _titles, _waits
from ant_farm.usage import GOOGLE

LOGS_EVERY_S = 30
WORKS = {"carrier", "gardener", "soldier", "scout"}
_kept = records.Files()  # one table for all the projects


def every(projects: list[Project], now: datetime, said: dict | None = None) -> dict:
    """All the projects, and how much still fits in the plan limit, which they share. `said`: what the AI itself answered
    last, as `Usage.last` has it."""
    rows, logs = [], []
    for number, project in enumerate({project.folder: project for project in projects}.values()):  # two may follow one folder
        with suppress(Exception):  # the project says so itself, below
            rows += [row | {"issue": (number, row["issue"])} for row in project._ledger()[0]]  # each has its own issue 1
        try:
            logs += project._logs(LOGS_EVERY_S)
        except Exception as exc:  # the other readings of the limit count then
            failures.caught(exc)
    left = limit(rows, logs, now, said)
    # The window turned after the last reading: nobody knows how much of the new one is used, by all or by one project.
    rates = {window: None if left[window] and left[window]["over"] else records.share_per_cost(rows, window) for window in records.WINDOWS}
    found = [land(project, index, now, rates) for index, project in enumerate(projects)]
    for project, one in zip(projects, found):
        try:
            one["limited"] = _limited(records.caps(project._logs(LOGS_EVERY_S, records.log_caps)), left)
        except Exception as exc:  # the rest of the project is still shown
            failures.caught(exc)
        one["spent"]["week_share"] = _within(one["spent"]["week_share"], left["seven_day"])
        one["usual"] = _usual(project, rates["seven_day"])
    return {"projects": found, "limit": left}


def _minutes(text: str) -> dict[str, dict]:
    from ant_farm import measures  # its memory is paid only where there are kept rows
    return measures.usual_minutes(text)


def _usual(project: Project, rate: float | None) -> dict:
    """What a past task of the project took: the 25th and the 75th percentile, and how many tasks each rests on."""
    found = {"minutes": None, "week_share": None}
    try:
        if minutes := _kept.get(shared() / "measures.jsonl", _minutes).get(project.config["repo"]):  # None: too few of this project
            found["minutes"] = {"low": minutes["p25"], "high": minutes["p75"], "tasks": minutes["tasks"]}
    except FileNotFoundError:
        pass  # no kept rows
    except Exception as exc:
        failures.caught(exc)
    try:
        if rate is not None and (usual := records.usual_cost(project._ledger()[0])):
            cheap, dear, tasks = usual
            found["week_share"] = {"low": rate * cheap, "high": rate * dear, "tasks": tasks}
    except OSError:
        pass  # the project says itself that its ledger was not read
    except Exception as exc:
        failures.caught(exc)
    return found


def _limited(caps: dict[str, float], left: dict) -> dict | None:
    """Until when the driver refuses a start, when the last reading is above what it accepts. `until` None: nobody said when that renews."""
    ends = [read["resets"] for window, cap in caps.items() if (read := left[window]) and not read["over"] and read["share"] > cap]
    return {"until": max(ends) if all(ends) else None} if ends else None


def _within(share: float | None, read: dict | None) -> float | None:
    """The share of one project, never above what all used. Far above it, the limit was renewed inside the 7 days that
    were added up, and nobody knows how much came after."""
    if share is None or read is None or share > read["share"] * 1.25:
        return None
    return min(share, read["share"])


def land(project: Project, index: int, now: datetime, rates: dict[str, float | None]) -> dict:
    """`rates`: how much of each window of the plan a unit of cost takes. Whatever fails here stays in this project."""
    unknown = {
        "index": index, "name": project.config["name"], "repo": project.config["repo"], "about": project.config.get("about"),
        "driver": "unreadable" if project.folder else "none", "can_start": "driver" in project.config, "limited": None, "problem": None, "cut": [], "running": [], "waits": [], "failed": [],
        "queued": None, "next": None, "last": None, "today": None, "week": [None] * DAYS,
        "spent": {"week": None, "week_share": None, "tasks": 0}, "usual": {"minutes": None, "week_share": None}, "github": project.github_look()}
    try:
        return unknown | _read(project, now, rates)
    except Exception as exc:
        failures.caught(exc)
        return unknown | {"problem": str(exc) or type(exc).__name__}


def _read(project: Project, now: datetime, rates: dict[str, float | None]) -> dict:
    gh = project.github
    problems, cut = [], gh["cut"] if gh else []
    if project.folder and not project.folder.is_dir():
        # GitHub alone can still say who waits, but not what comes next: that depends on the saved runs.
        return {"problem": "The records folder does not exist", "cut": cut, "waits": _waiting(project, [], gh, [])}
    try:
        rows, bad = project._ledger()
        if bad:
            problems.append(f"The ledger has lines that cannot be read: line {', '.join(map(str, bad))}")
    except OSError as exc:
        rows = None
        problems.append(f"The ledger could not be read: {records.reason(exc)}")
    locks, kept, unread, unlisted = project._saved_runs()
    if unlisted:
        problems.append(f"The saved runs cannot be listed: {unlisted}")
    if project.folder and (version := records.version(project.folder)) not in (None, records.VERSION):
        problems.append(f"Its driver follows version {version} of the standard, and this window {records.VERSION}")
    if unread:
        problems.append(f"A saved run cannot be read, and may wait for you: {', '.join(f'#{issue}' for issue in unread)}")
    titles = _titles(rows or [], kept, gh)
    kept, unrecorded = _split(kept, gh)
    active, state = _active(locks), _state(locks)
    if _one_unread(locks):
        problems.append(". ".join(ONE_UNREAD))
    if len(locks) > 1:  # `driver` says it of one alone, and a task with a saved run is told by that run, unless it is closed
        told = {run["issue"] for run in kept if not _closed(run, gh)}
        problems += [". ".join(_died(lock)) for lock in locks if lock["state"] == "dead" and lock["issue"] not in told]
    found = {
        "problem": "; ".join(problems) or None, "cut": cut, "running": [_at_work(project, issue, now, rows or [], titles) for issue in active],
        "waits": _waiting(project, kept, gh, active),
        "failed": [project.titled({"issue": run["issue"], "title": run["title"], "why": why}) for run in kept if (why := _failure(run, locks, gh))]}
    if gh and not unlisted:
        following = project._next(kept, gh, active)
        ready = [item for item in following if item["why"] is None]
        if ready or all(item["why"] != "?" for item in following):  # else one may be able to start, and 0 would be a guess
            found |= {"queued": len(ready), "next": project.titled({key: ready[0][key] for key in ("issue", "title")}) if ready else None}
    if project.folder is None:
        return found | (_delivered(project, project._merged([], [], gh), now) if gh else {})
    found["driver"] = {"alive": "running", "none": "idle"}.get(state, state)
    if rows is not None:
        since = records.week(now)
        found |= _delivered(project, project._merged(rows, unrecorded, gh), now) | {"spent": _spent(rows, since, rates["seven_day"])}
    return found


def _delivered(project: Project, merged: list[dict], now: datetime) -> dict:
    """`merged`: the newest first."""
    days = [item["at"].date() for item in merged]
    named = lambda item: project.titled({key: item[key] for key in ("issue", "title", "at")})  # noqa: E731
    return {"last": named(merged[0]) if merged else None, "today": [named(item) for item, day in zip(merged, days) if day == now.date()],
            "week": [days.count(now.date() - timedelta(days=DAYS - 1 - day)) for day in range(DAYS)]}


def _at_work(project: Project, issue: int, now: datetime, rows: list[dict], titles: dict) -> dict:
    try:
        view = project._view(project.folder, issue, now)
    except OSError:
        view = None  # no log yet
    stage = view and view["stage"] and {key: view["stage"][key] for key in ("number", "name")}
    return project.titled({"issue": issue, "title": titles.get(issue)}) | {
            "stage": stage,
            "work": project.config.get("works", {}).get(str(stage["number"])) if stage else None,
            # The saved state of an issue that runs is not opened: its log says this, or an earlier run of it.
            "ai": view and view["ai"] or next((row["ai"] for row in reversed(rows) if row["issue"] == issue and row["ai"]), None),
            "minutes": int(view["minutes"]) if view and view["started"] else None}


def _waiting(project: Project, kept: list[dict], gh: dict | None, active: list[int]) -> list[dict]:
    runs = {run["issue"]: run for run in kept}
    whole = project.folder is not None and records.asks_whole(project.folder)
    found = []
    for need in project._needs(kept, gh, active):
        run = runs.get(need["issue"]) if need["kind"] != "label" else None
        questions = [run["question"]] if need["kind"] == "stopped" and run["question"] else records.written_questions(need["comment"]["text"]) if need["comment"] else []
        found.append(project.titled({key: need[key] for key in ("issue", "title", "since", "pr", "version", "explained")})
                     | {"kind": "question" if questions else need["kind"], "questions": questions,
                        "request": run["request"] if run else None, "why": need["why"],
                        "returns": whole, "lacks": run["lacks"] if run else records.written_lacks(need["comment"]["text"] if need["comment"] else ""),
                        "conversation": (run["conversation"] or "") if run else None,
                        "commit": gh["prs"].get(need["pr"], {}).get("headRefOid") if gh and need["kind"] == "green" else None})
    return found


def _failure(run: dict, locks: list[dict], gh: dict | None) -> str | None:
    """Why a saved run stopped, when it was the machine and not a doubt for the person. One whose task is closed has nothing to try again."""
    if _waits(run) or _closed(run, gh):
        return None
    return run["stopped"] or ("its process is gone" if any(lock["state"] == "dead" and lock["issue"] == run["issue"] for lock in locks) else None)


def _spent(rows: list[dict], since: datetime, rate: float | None) -> dict:
    recent = [row for row in rows if row["ended"] >= since]
    tasks = {row["issue"] for row in recent if row["cost"] is not None}
    week = records.spent(rows, since) if tasks or not recent else None  # runs that do not say their cost are not free
    # Before the first run ends the share is not measured yet, and not 0: that run may be using the limit now.
    return {"week": week, "week_share": None if week is None or rate is None or not rows else week * rate, "tasks": len(tasks)}


def limit(all_rows: list[dict], all_logs: list[list[tuple[datetime, dict]]], now: datetime, said: dict | None = None) -> dict:
    """The newest reading of each window, when that window renews if the AI said it, and how many tasks still fit in it.
    `all_rows`: an issue is one key in all of them."""
    tasks = len(records.task_costs(all_rows))
    own = said["windows"] if said else {}
    logs = [*all_logs, [(said["at"], {window: one["share"] for window, one in own.items()}, now)]] if said else all_logs  # `now`: it is of no run
    renewed = {window: resets if resets <= now else resets - length for window, length in records.WINDOWS.items()
               if (resets := own.get(window, {}).get("resets"))}
    found = records.quota(all_rows, logs, now, renewed)
    for window, reading in found.items():
        if reading:
            resets = own.get(window, {}).get("resets")
            if resets and resets - records.WINDOWS[window] <= reading["at"] < resets:  # the window of the reading ends then
                reading["over"] = now >= resets
            else:
                resets = None
            reading |= {"resets": resets, "tasks": tasks,
                        "fits": None if reading["over"] else records.fits(all_rows, window, 1 - reading["share"])}
    return found


def google(said: dict | None, now: datetime) -> dict:
    """The `limit` of each account of the Google plan. `said`: as `Google.last` in usage.py has it. How many tasks fit is not known: no run says yet
    how much of this plan it used."""
    def account(buckets: dict[str, str]) -> dict:
        return limit([], [], now, said and said | {"windows": {window: said["windows"][name] for window, name in buckets.items() if name in said["windows"]}})

    return {name: account(buckets) for name, buckets in GOOGLE.items()}
