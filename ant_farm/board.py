"""What the window shows of one project: its records and its GitHub, put together."""
from __future__ import annotations

import os
import re
import time
from collections import Counter
from collections.abc import Callable
from datetime import datetime
from pathlib import Path

from ant_farm import failures, github, records
from ant_farm.parts import Parts
from ant_farm.turns import Turns

GITHUB_EVERY_S = 5 * 60
GITHUB_STALE_S = 15 * 60  # from here on, what GitHub said is shown as old
FRONT_STILL_DAYS = 7  # days without movement before a front says for how long
_UNKNOWN_WHY = {"?", "the records were not read"}
_turns = Turns()  # the boards and the lists that are read from GitHub


class Project:
    def __init__(self, config: dict, computer: int = 1) -> None:
        self.config = config
        self.computer = computer  # how many runs at once the whole computer takes, of any project
        self.folder = Path(config["root"]) / config["records"] if "records" in config else None  # None: no driver here
        self.files = records.Files()
        self.parts = Parts(config)
        self.github: dict | None = None  # the last look that worked
        self.failed: dict | None = None  # {"at", "why"} of the last look, when it did not
        self.reading = False
        self.order: list[int] = []  # what the person put first, in the window's own order
        self._asked = float("-inf")
        self.listed: dict | None = None  # {"at", "open", "done"}, the last lists of tasks that were read; "done" None: not yet
        self.unlisted: dict | None = None  # as `failed`, of that list
        self.listing = False
        self._list_asked = float("-inf")
        self.names: dict[int, str | None] = {}  # what each issue that was read is called in Portuguese; None: it does not say
        self._quotas: dict[Callable, tuple[float, list]] = {}  # by `parse`: when `_logs` looked, and what it found

    def look_at_github(self, now: bool = False, first: bool = False) -> None:
        """Read GitHub in the background, when the last look is old enough. `now`: the person asked for it, so it is read and goes to
        the front. `first`: the person is in its nest, so its turn is before the others. At worst it waits for the one being read: a minute for a board, whose three calls take up to `github.CALL_S` each
        (and one call more for each `github.ASKED` tasks and deliveries past the first), and two for a list. The others wait as long for each one before them. Without a network each call fails at once."""
        with _turns.lock:
            if self._fetch not in _turns.waiting:
                if self.reading or not now and time.monotonic() - self._asked < GITHUB_EVERY_S:
                    return
                self.reading, self._asked = True, time.monotonic()
            _turns.put(self._fetch, first=now or first)

    def _fetch(self) -> None:
        try:
            try:
                rows, _ = self._ledger()
            except OSError:
                rows = []  # the board says so; the issues can still be read
            locks, kept, *_ = self._saved_runs()
            prs = {entry["pr"]: entry["issue"] for entry in (*rows, *kept) if isinstance(entry["pr"], int)}
            unnamed = sorted((pr, issue) for pr, issue in prs.items() if issue not in self.names)[-github.LIMIT:]  # the older ones, at the next look
            found = github.fetch(
                self.config, {run["issue"] for run in kept} | set(_active(locks)), set(prs),
                {run["pr"] for run in kept if run["held"] and isinstance(run["pr"], int)}, dict(unnamed))
            self.names |= found["names"]
            self.github = found
            self.failed = None
        except Exception as exc:  # whatever failed, the window says so and keeps what it had
            self.failed = {"at": datetime.now().astimezone(), "why": str(exc) or type(exc).__name__}
            failures.caught(exc)
        finally:
            self.reading = False
        self.look_at_parts()  # while the person is still on the land, so that every nest is known before it opens

    def look_at_parts(self, first: bool = False) -> None:
        """Read the local git in the background, when it or GitHub changed. `first`: the person is in its nest, so its turn is before the others."""
        self.parts.look(self.github, self._heads, first)

    def change(self, pr: int, commit: str) -> dict:
        """What the pull request of a held run changed, up to `commit`, and how each check of it ended, read now: `Change` in ui/src/lib/bridge.ts."""
        found, lines = {"parts": None, "checks": None, "why": None}, None
        try:
            said = github.change(self.config, pr, commit)
            lines, found["checks"] = said["lines"], said["checks"]
        except Exception as exc:  # the local git may still name the files
            found["why"] = str(exc) or type(exc).__name__
            failures.caught(exc)
        try:
            found["parts"] = self.parts.change(self.github, commit, lines) if self.github else None
        except Exception as exc:
            found["why"] = found["why"] or str(exc) or type(exc).__name__
            failures.caught(exc)
        return found

    def _heads(self, gh: dict) -> dict[int, list[str]]:
        """Where the work of each task is, for git: the commit of its pull request, and then its branch."""
        found = {issue: [name, f"origin/{name}"] for issue, name in gh["branches"].items()}
        pushed = gh["heads"] | {run["issue"]: gh["prs"][run["pr"]]["headRefOid"] for run in self._saved_runs()[1] if run["pr"] in gh["prs"]}
        return found | {issue: [commit, *found.get(issue, ())] for issue, commit in pushed.items()}

    def look_at_tasks(self, now: bool = False) -> None:
        """Read every task of GitHub in the background, only while the person has the list open, and before what waits for
        its turn. `now`: the person asked for it."""
        with _turns.lock:
            if self.listing or not now and time.monotonic() - self._list_asked < GITHUB_EVERY_S:
                return
            self.listing, self._list_asked = True, time.monotonic()
            _turns.put(self._list, first=True)

    def _list(self) -> None:
        try:
            at, found = datetime.now().astimezone(), github.opened(self.config)
            self.names |= {issue["issue"]: issue["name"] for issue in found}
            self.listed = {"at": at, "open": found, "done": self.listed and self.listed["done"], "done_at": self.listed and self.listed["done_at"]}  # shown while the longer one is read
            done = github.finished(self.config)
            self.names |= {issue["issue"]: issue["name"] for issue in done}
            self.listed, self.unlisted = self.listed | {"done": done, "done_at": at}, None
        except Exception as exc:
            self.unlisted = {"at": datetime.now().astimezone(), "why": str(exc) or type(exc).__name__}
            failures.caught(exc)
        finally:
            self.listing = False

    def titled(self, task: dict) -> dict:
        """The task as the page shows it: its title is its name in Portuguese, when it has one that says something else, and then `original` is the title of the issue."""
        name = self.names.get(task["issue"])
        return task | ({"title": name, "original": task["title"] or None} if name and name != task["title"] else {"original": None})

    def tasks(self) -> dict:
        """Every task in its group, by the same rules as the board: `waits`, `runs`, `queue` in the order of the driver, the
        ones that can start in front, `unplanned` and `done`. Before GitHub gave the whole list, only what the board knows."""
        gh, listed, labels = self.github, self.listed, self.config["labels"]
        locks, kept, bad, unlisted = self._saved_runs()
        unread = unlisted or self.folder and not self.folder.is_dir()
        (kept, over), active = _split(kept, gh), _active(locks)
        over = {run["issue"] for run in over}
        rows: dict[int, dict] = {}
        opened = {issue["issue"]: issue for issue in listed["open"]} if listed else {}

        def add(group: str, issue: dict, at: datetime | None = None, why: str | None = None) -> None:
            known = opened.get(issue["issue"], issue)
            rows.setdefault(issue["issue"], self.titled({"issue": issue["issue"], "title": known["title"], "group": group, "why": why,
                                                         "at": at if group in ("waits", "runs") else known.get("at")}))

        look = gh
        if listed:
            since = {issue["issue"]: issue["since"] for issue in gh["waiting"]} if gh else {}
            look = (gh or {"issues": {}, "prs": {}, "closing": {}, "branches": {}}) | {
                "ready": [issue for issue in listed["open"] if labels["ready"] in issue["labels"]],
                "waiting": [issue | {"since": since.get(issue["issue"]), "body": None, "comment": None, "version": None, "explained": None, "outsider": None}
                            for issue in listed["open"] if labels["waits"] in issue["labels"]]}
        for issue in active:
            add("runs", {"issue": issue, "title": _titles([], kept, look).get(issue)})
        for need in self._needs(kept, look, active):
            add("waits", need, need["since"])
        # Without the saved runs, or a first look at GitHub, nobody knows whether something was started for a task already.
        doubt = "the records were not read" if unread else "?" if gh is None else None
        queue = [item | {"why": item["why"] or doubt} for item in self._next(kept, look, active)]
        goals = {number for number, issue in opened.items() if issue["parent"] or labels["goal"] in issue["labels"]} - rows.keys()
        for item in sorted(queue, key=lambda item: item["why"] is not None):
            if item["issue"] not in goals:
                add("queue", item, why=item["why"])
        for issue in opened.values():
            if issue["issue"] in bad:
                add("queue", issue, why="the records were not read")
            elif issue["issue"] not in goals | over and labels["ready"] not in issue["labels"]:
                add("unplanned", issue)  # one with a plan that is in no group got ready after the list was read
        for issue in listed and listed["done"] or ():
            if labels["goal"] not in issue["labels"]:
                add("done", issue)
        return {"at": listed and listed["at"], "failed": self.unlisted and self.unlisted["at"],
                "why": self.unlisted and self.unlisted["why"], "reading": self.listing, "goals": len(goals) if listed else None, "done": listed and listed["done_at"],
                "tasks": list(rows.values())}

    def _ledger(self) -> tuple[list[dict], list[int]]:
        if self.folder is None:
            return [], []
        try:
            return self.files.get(self.folder / "ledger.jsonl", records.parse_ledger)
        except FileNotFoundError:
            if not self.folder.is_dir():
                raise
            return [], []  # no run ended yet

    def github_look(self) -> dict:
        """When the last look that worked was, when the last one failed and why if it did, and whether one is on its way."""
        return {"at": self.github and self.github["at"], "failed": self.failed and self.failed["at"], "why": self.failed and self.failed["why"], "reading": self.reading}

    def _saved_runs(self) -> tuple[list[dict], list[dict], list[int], str | None]:
        """The locks, the runs that are not over, the issues whose saved state could not be read, and why there is no list
        of runs, when it was refused."""
        if self.folder is None:
            return [], [], [], None
        locks = records.read_locks(self.folder)
        try:
            return locks, *records.kept_runs(self.folder, self.files, _active(locks)), None
        except OSError as exc:
            return locks, [], [], str(exc)

    def _log(self, folder: Path, issue: int) -> list[dict]:
        return self.files.get(folder / "runs" / str(issue) / "run.log", records.parse_log)

    def board(self, opened: int | None = None, replay=None) -> dict:
        """`opened`: the issue whose steps are on screen. `replay`: a past run read in place of the live one."""
        if self.folder and not self.folder.is_dir():
            return {"error": "The records folder does not exist"}
        now, gh, notices = datetime.now().astimezone(), self.github, []

        def notice(variant: str, title: str, message: str, details: str | None = None) -> None:
            notices.append({"key": f"{title}: {message}", "variant": variant, "title": title, "message": message, "details": details})

        if self.folder is None:
            notice("warning", "This project has no driver here", "What runs and the plan limit are not known. Only its "
                   "GitHub is shown.")
        try:
            rows, bad = self._ledger()
        except OSError as exc:
            rows, bad = None, []
            notice("error", "The ledger could not be read", "Past runs, times and the plan limit are incomplete.", records.reason(exc))
        if bad:
            notice("warning", "The ledger has lines that cannot be read",
                   f"Line {', '.join(map(str, bad))}: left out of the list, the times and the estimate.")
        real, kept, unread, unlisted = self._saved_runs()
        if unlisted:
            notice("warning", "The saved runs cannot be listed", "One of them may be waiting for you.", unlisted)
        if self.folder and (version := records.version(self.folder)) not in (None, records.VERSION):
            notice("warning", "The driver follows another standard", f"Version {version}, and this window {records.VERSION}: what is "
                   "shown may be wrong, and nothing can be asked of it.")
        if unread:
            notice("warning", "A saved run cannot be read", f"Issue {_numbers(unread)}: it may be waiting for you.")
        for lock in real:
            if lock["state"] == "dead":
                notice("warning", *_died(lock))
        if _state(real) == "unreadable":
            notice("warning", "The lock of the driver cannot be read", "Whether something runs now is not known.")
        elif _one_unread(real):
            notice("warning", *ONE_UNREAD)
        active = _active(real)
        if replay and active:
            notice("warning", "A real run is active", f"Issue {_numbers(active)}. Stop the replay to follow it.")
        if self.failed:
            notice("error", "GitHub could not be read",
                   f"What is shown from it is from {gh['at']:%H:%M}." if gh else
                   "Issues with the label, the ready issues and what was published are not known.", self.failed["why"])
        if gh and gh["cut"]:
            notice("warning", "GitHub has more than one page",
                   f"Only the first {github.LIMIT} were read of: {', '.join(gh['cut'])}.")

        locks, clock, folder = (records.read_locks(replay.folder),replay.now(), replay.folder) if replay else (
            real, now, self.folder)
        titles = _titles(rows or [], kept, gh)
        running = [self._running(lock["issue"], folder, clock, rows or [], titles) for lock in locks if lock["state"] == "alive"]
        kept, unrecorded = _split(kept, gh)
        stood = self.standing(real, kept, gh)
        needs, following = ([self.titled(task) for task in found] for found in (stood["waits"], stood["next"]))
        delivered = None if rows is None or self.folder is None and not gh else self._delivered(rows, unrecorded, gh)
        # Somebody may have built what has a branch, a pull request or a work folder of its own, and nobody notes how much.
        begun = {*unread, *self._trees(), *(gh["closing"] if gh else ()), *(gh["branches"] if gh else ())}
        unsure = self.folder is None or unlisted or gh and not {"open", "refs"}.isdisjoint(gh["cut"])  # one of those may be past the first page
        came = {item["issue"] for item in delivered or ()}  # one can still be open on GitHub: its place is where its pull request went in
        still_open = [issue for issue in gh["opened"] if issue["issue"] not in came] if gh else []
        built = {item["issue"]: None if unsure or item["issue"] in begun else 0.0 for item in (*still_open, *needs, *following)}
        built |= self._built(rows or [], kept, folder, _active(locks), clock)
        return {
            "error": None, "notices": notices, "stages": self.config.get("stages", 0),
            "needs": needs, "running": running, "lock": _state(locks),
            "last_run": {**self.titled({key: rows[-1][key] for key in ("issue", "title", "result", "ended")}), "minutes": (rows[-1]["ended"] - rows[-1]["started"]).total_seconds() / 60} if rows else None,
            "queue_end": self._queue_end(), "next": following, "delivered": delivered,
            "parts": self.parts.answer(now, delivered or [], built, waits=gh is not None or self.failed is None),
            "fronts": self._fronts(gh, stood, kept, set(unread), bool(unlisted), now),
            "quota": records.quota(rows or [], self._logs(), now),
            "github": self.github_look(),
            "opened": opened and self._opened(opened, opened in _active(locks), folder, clock, titles),
        }

    def _logs(self, old_s: float = 0, parse: Callable = records.log_quota) -> list[list[tuple[datetime, dict]]]:
        """What each run log says of the plan limit. The answer of before serves while it is at most `old_s` old: a
        project keeps the log of every issue, and with many projects a look at all of them takes long."""
        if parse in self._quotas and time.monotonic() - self._quotas[parse][0] < old_s:
            return self._quotas[parse][1]
        found = []
        try:
            runs = records.run_folders(self.folder) if self.folder else {}
        except OSError:
            runs = {}  # `_saved_runs` says so
        for run in runs.values():
            try:
                found.append(self.files.get(f"{run}/run.log", parse))
            except OSError:
                continue  # its own panel says so; another reading of the limit counts then
        self._quotas[parse] = (time.monotonic(), found)
        return found

    def _logged(self, issue: int) -> tuple[float, dict[int, float]]:
        """The minutes of a past task by its log, in all and in each stage."""
        try:
            return self.files.get(self.folder / "runs" / str(issue) / "run.log", records.log_minutes)
        except OSError:
            return 0.0, {}  # the log is gone: the ledger is what is left

    def _took(self, rows: list[dict]) -> dict[int, float]:
        """The minutes of each past task: by its log or by the ledger, whichever has more of it."""
        return {issue: max(minutes, self._logged(issue)[0]) for issue, minutes in records.minutes(rows).items()}

    def _built(self, rows: list[dict], kept: list[dict], folder: Path | None, active: list[int], now: datetime) -> dict[int, float | None]:
        """How much of the building is done, of each task with a run that is not over. The usual time is the middle one of the tasks that were merged."""
        runs = [(run["issue"], self.folder, None, run["stage"]) for run in kept] + [(issue, folder, now, None) for issue in active]
        if not runs:
            return {}
        building = {int(stage) for stage, work in self.config.get("works", {}).items() if work == "carrier"}
        past = sorted(filter(None, (sum(self._logged(issue)[1].get(stage, 0.0) for stage in building)
                                    for issue in {row["issue"] for row in rows if row["result"].startswith("merged")})))
        found = {}
        for issue, place, clock, stage in runs:
            try:
                lines = self._log(place, issue)
                if clock and place == self.folder and not (place / "runs" / str(issue) / "state.json").exists():
                    start = records.newest_start(lines)
                    # nothing is saved yet: what is above it is of a run that was discarded. Farther on, it is the end that took the state away
                    if start and not records.went_on(start, start[0]["at"]):
                        lines = start
                found[issue] = records.built(lines, clock, building, past[len(past) // 2] if past else None, stage)
            except OSError as exc:  # it is not there yet, or cannot be read, or is gone
                found[issue] = 0.0 if clock and isinstance(exc, FileNotFoundError) else None
        return found

    def _queue_end(self) -> dict | None:
        if self.folder is None:
            return None
        try:
            return self.files.get(self.folder / "queue.log", records.queue_end)
        except OSError:
            return None

    def _view(self, folder: Path, issue: int, now: datetime | None) -> dict:
        return records.run_view(self._log(folder, issue), now, self.config["root"], self.config["worktrees"])

    def _running(self, issue: int, folder: Path, now: datetime, rows: list[dict], titles: dict) -> dict:
        found = self.titled({"issue": issue, "title": titles.get(issue), "view": None, "now": now, "estimate": None})
        try:
            view = self._view(folder, issue, now) if issue else None
        except OSError:
            return found
        if view and view["started"]:
            found |= {"view": {key: value for key, value in view.items() if key != "stages"},
                      "estimate": records.estimate(rows, self._took(rows), issue, view["minutes"])}
        return found

    def _opened(self, issue: int, live: bool, folder: Path, now: datetime, titles: dict) -> dict:
        found = self.titled({"issue": issue, "title": titles.get(issue), "live": live, "view": None, "problem": None})
        if folder is None:
            return found
        try:
            found["view"] = self._view(folder if live else self.folder, issue, now if live else None)
        except FileNotFoundError:
            pass  # the driver never started it
        except OSError as exc:
            found["problem"] = str(exc)
        return found

    def standing(self, locks: list[dict], kept: list[dict], gh: dict | None) -> dict:
        """Where every known task stands now: `runs`, `waits`, `failed` and `next`, shared by the list of the day and the fronts."""
        active = _active(locks)
        return {
            "runs": active,
            "waits": self._needs(kept, gh, active),
            "failed": [run | {"why": why} for run in kept if (why := _failure(run, locks, gh))],
            "next": self._next(kept, gh, active),
        }

    def _fronts(self, gh: dict | None, stood: dict, kept: list[dict], unread: set[int], unlisted: bool, now: datetime) -> dict:
        """The open milestones of GitHub as fronts, and the open tasks with no milestone, by the same standing as the list of the day."""
        look = self.github_look()
        if gh is None:
            return look | {"stale": False, "cut": [], "list": None, "loose": None}
        labels = self.config["labels"]
        runs, waits = set(stood["runs"]), {item["issue"]: item for item in stood["waits"]}
        failed, following = {item["issue"]: item for item in stood["failed"]}, {item["issue"]: item for item in stood["next"]}
        saved = {run["issue"]: _saved(run) for run in kept}
        begun = {*self._trees(), *gh["closing"], *gh["branches"]} - saved.keys()  # of a saved run, its own reason says whether it can go on
        read = Counter(issue["milestone"] for issue in gh["opened"])
        by_milestone: dict[int, list[dict]] = {}
        unassigned: list[dict] = []
        for issue in gh["opened"]:
            if issue["parent"] or labels["goal"] in issue["labels"]:
                continue
            if issue["milestone"] is None:
                unassigned.append(issue)
            else:
                by_milestone.setdefault(issue["milestone"], []).append(issue)
        fronts = []
        for milestone in sorted(gh["milestones"], key=lambda item: item["number"]):
            running, waiting, broke, to_come = [], [], [], []
            whole = "opened" not in gh["fronts_cut"] or milestone["open_count"] <= read[milestone["number"]]  # every open task of it was read
            moves = False  # one to come can start, was begun by somebody, or was not read
            dates = [item["at"] for item in milestone["done"]]
            for issue in sorted(by_milestone.get(milestone["number"], ()), key=lambda item: item["issue"]):
                number = issue["issue"]
                state, ready, why = _where(issue, runs, waits, failed, following, unread, unlisted)
                titled = self.titled({"issue": number, "title": issue["title"]})
                dates.append(issue["updated"])
                if number in saved:
                    dates.append(saved[number])
                if state == "runs":
                    running.append(titled)
                    dates.append(now)
                elif state == "waits":
                    waiting.append(titled)
                elif state == "failed":
                    broke.append(titled | {"why": why})
                else:
                    to_come.append(titled | {"ready": ready, "why": why})
                    moves = moves or why in _UNKNOWN_WHY or ready and why is None or number in begun and not issue["blocked"]
            done = len(milestone["done"])
            open_count = len(running) + len(waiting) + len(broke) + len(to_come)
            nothing_open = None if open_count == 0 and not whole else open_count == 0
            moved = max(dates) if dates else None
            still_days = days if whole and moved is not None and (days := (now - moved).days) >= FRONT_STILL_DAYS else None
            stuck = [{"kind": "failed", "issue": item["issue"], "why": item["why"]} for item in broke]
            if whole and not running and not waiting and not moves:
                stuck += [{"kind": "blocked", "issue": item["issue"], "why": item["why"]} for item in to_come if item["why"]]
            title, name = milestone["title"], milestone["name"]
            fronts.append({
                "number": milestone["number"], "name": name or title, "original": title if name and name != title else None,
                "sentence": milestone["sentence"], "done": done, "total": done + open_count,
                "running": running, "waits": waiting, "failed": broke, "to_come": to_come,
                "moved": moved, "nothing_open": nothing_open, "still_days": still_days, "stuck": stuck,
                "cut": bool(milestone["cut"] or "opened" in gh["fronts_cut"]),
            })
        loose = []
        for issue in sorted(unassigned, key=lambda item: item["issue"]):
            if _parked(issue, labels):
                continue
            state, ready, why = _where(issue, runs, waits, failed, following, unread, unlisted)
            loose.append(self.titled({"issue": issue["issue"], "title": issue["title"]}) | {"state": state, "ready": ready, "why": why})
        stale = self.failed is not None or (now - gh["at"]).total_seconds() >= GITHUB_STALE_S
        return look | {"stale": stale, "cut": [*gh["cut"], *gh["fronts_cut"]], "list": fronts, "loose": loose}

    def _needs(self, kept: list[dict], gh: dict | None, active: list[int]) -> list[dict]:
        """What waits for the owner: the saved runs first, then the issues with the label."""
        label = self.config["labels"]["waits"]
        found = []
        for run in kept:
            if not _waits(run) or _released(run, gh, label) or _closed(run, gh):
                continue
            why = run["stopped"] or "no reason was saved"
            pr = gh["prs"].get(run["pr"], {}) if gh and run["held"] else {}
            found.append({"issue": run["issue"], "title": run["title"], "pr": run["pr"], "since": _saved(run),
                          "kind": "green" if run["held"] else "stopped",
                          "why": why if run["held"] else f"at stage {run['stage']}: {why}", "body": None, "says": None, "comment": None, "version": None, "explained": None, "outsider": None,
                          "change": {key: pr[key] for key in ("title", "body")} if pr.get("isCrossRepository") is False else None})
        seen = {item["issue"] for item in found} | set(active) | {run["issue"] for run in kept if _closed(run, gh)}
        return found + [{"issue": issue["issue"], "title": issue["title"], "pr": None, "since": issue["since"],
                         "kind": "label", "why": None, "body": issue["body"], "says": github.called(issue["body"] or "")[1],
                         "comment": issue["comment"], "version": issue.get("version"), "explained": issue.get("explained"), "outsider": issue["outsider"], "change": None}
                        for issue in (gh["waiting"] if gh else ()) if issue["issue"] not in seen]

    def _next(self, kept: list[dict], gh: dict | None, active: list[int]) -> list[dict]:
        """What the person put first, and then the order of the driver: the saved runs, the one that stopped first in front,
        and the ready issues by priority and number. `why`: what keeps one from starting; "?" when only GitHub can say."""
        labels = self.config["labels"]
        found = [{"issue": run["issue"], "title": run["title"], "kept": True, "why": self._kept_waits(run, gh)}
                 for run in kept]

        def order(issue: dict) -> tuple[int, int]:
            ranks = [int(rank) for name in issue["labels"]
                     if (rank := name.removeprefix(labels["priority"])) != name and rank.isdigit()]
            return min(ranks, default=99), issue["issue"]

        ready = sorted(gh["ready"] if gh else (), key=order)
        try:
            ran = records.run_folders(self.folder) if self.folder and ready else {}
        except OSError:
            ran = {issue["issue"] for issue in ready}  # any of them may have run
        trees = self._trees() if ready else {}
        for issue in ready:
            number = issue["issue"]
            if number in active or number in ran and (self.folder / "runs" / str(number) / "state.json").exists():
                continue  # a saved run is above, and a new one is refused while it is there
            why = "waits for you" if labels["waits"] in issue["labels"] else self._refusal(issue, gh, trees)
            found.append({"issue": number, "title": issue["title"], "kept": False, "why": why})
        return sorted(found, key=lambda item: self.order.index(item["issue"]) if item["issue"] in self.order else len(self.order))

    def _broken(self, run: dict) -> str | None:
        if run["stage"] == 3:
            return "its start never finished: discard it first"
        return None if Path(run["worktree"] or "?").exists() else "its work folder is gone: discard it first"

    def _kept_waits(self, run: dict, gh: dict | None) -> str | None:
        if broken := self._broken(run):
            return broken
        issue = gh and gh["issues"].get(run["issue"])
        if not issue:
            return "waits for you" if _waits(run) else "?"
        pr = gh["prs"].get(run["pr"]) if isinstance(run["pr"], int) else None
        state = pr.get("state") if pr else None
        if state and state != "OPEN":
            return f"its pull request is {state.lower()}"
        if _waits(run) and not _released(run, gh, self.config["labels"]["waits"]) and not _closed(run, gh):
            return "waits for you"
        return self._refusal(issue, gh, None) or ("?" if isinstance(run["pr"], int) and not state else None)

    def _trees(self) -> dict[int, str]:
        """The work folder of each issue that has one."""
        try:
            names = os.listdir(Path(self.config["root"]) / self.config["worktrees"]) if self.folder else []
        except OSError:
            names = []  # the driver makes the folder with its first work folder
        return {int(found[1]): name for name in names if (found := re.match(r"(\d+)-", name))}

    def _refusal(self, issue: dict, gh: dict, trees: dict[int, str] | None) -> str | None:
        """`trees`: the work folders there are, or None for a saved run, which may have what it started."""
        labels, number = self.config["labels"], issue["issue"]
        one_of = [name for name in issue["labels"] if name.startswith(labels["exactly_one"])]
        if not issue["open"]:
            return "it is closed"
        if labels["goal"] in issue["labels"]:
            return "it is a goal, not a task"
        if len(one_of) != 1:
            return f"needs one {labels['exactly_one']}* label, has {len(one_of)}"
        if issue["blocked"]:
            return f"blocked by {_numbers(issue['blocked'])}"
        if trees is None:
            return None
        if number in gh["closing"]:
            return f"pull request #{gh['closing'][number]} already closes it"
        if number in gh["branches"]:
            return f"already started by someone: branch {gh['branches'][number]}"
        return f"already started by someone: work folder {trees[number]}" if number in trees else None

    def _delivered(self, rows: list[dict], unrecorded: list[dict], gh: dict | None) -> list[dict]:
        took = self._took(rows)
        return [self.titled(item) | {"minutes": took.get(item["issue"]),
                        "published": _published(gh["prs"].get(item["pr"]) if gh else None, gh)}
                for item in self._merged(rows, unrecorded, gh)]

    def _merged(self, rows: list[dict], unrecorded: list[dict], gh: dict | None) -> list[dict]:
        """The issues that were delivered, the newest first; without a driver, the last pull requests that were merged."""
        if self.folder is None:
            return sorted(({key: pr[key] for key in ("issue", "title", "pr", "at")} | {"how": None} for pr in gh["merged"]), key=lambda item: item["at"], reverse=True) if gh else []
        merged = {row["issue"]: {"issue": row["issue"], "title": row["title"], "pr": row["pr"], "at": row["ended"],
                                 "how": None if row["result"] == "merged" else row["result"]}
                  for row in rows if row["result"].startswith("merged")}
        merged |= {run["issue"]: {"issue": run["issue"], "title": run["title"], "pr": run["pr"], "at": None,
                                  "how": "merged on GitHub; the driver has not closed its run yet"} for run in unrecorded}
        for item in merged.values():
            pr = gh["prs"].get(item["pr"]) if gh else None
            if pr and pr["mergedAt"]:
                item["at"] = records.instant(pr["mergedAt"])
        return sorted(merged.values(), key=lambda item: item["at"], reverse=True)


def _titles(rows: list[dict], kept: list[dict], gh: dict | None) -> dict[int, str]:
    """The title of each issue, by the newest that says it."""
    return {found["issue"]: found["title"] for found in (
        *rows, *kept, *((*gh["issues"].values(), *gh["ready"], *gh["waiting"]) if gh else ()))}


def _split(kept: list[dict], gh: dict | None) -> tuple[list[dict], list[dict]]:
    """The saved runs that are not over, and the ones that GitHub says are merged."""
    over = [run for run in kept if gh and gh["prs"].get(run["pr"], {}).get("state") == "MERGED"]
    return [run for run in kept if run not in over], over


def _running(lock: dict) -> int | None:
    """The issue of the live run, 0 while the driver picks one, None when nothing runs."""
    return lock["issue"] if lock["state"] == "alive" else None


def _active(locks: list[dict]) -> list[int]:
    """The tasks that run. A run that is still picking has none."""
    return [issue for lock in locks if (issue := _running(lock))]


def _state(locks: list[dict]) -> str:
    """The driver in one word, as `read_lock` says it. It works while any of its runs is alive."""
    return next((state for state in ("alive", "unreadable", "dead") if any(lock["state"] == state for lock in locks)), "none")


ONE_UNREAD = ("A lock of the driver cannot be read", "Whether one more task runs now is not known.")


def _one_unread(locks: list[dict]) -> bool:
    """A lock cannot be read, and another run is alive."""
    return _state(locks) == "alive" and any(lock["state"] == "unreadable" for lock in locks)


def _died(lock: dict) -> tuple[str, str]:
    return "A run ended without cleaning up", f"Process {lock['pid']} of issue #{lock['issue']} is gone, and its lock is still there."


def _waits(run: dict) -> bool:
    return bool(run["held"] or run["stopped"] and not run["stopped_machine"])


def _failure(run: dict, locks: list[dict], gh: dict | None) -> str | None:
    """Why a saved run stopped, when it was the machine and not a doubt for the person. One whose task is closed has nothing to try again."""
    if _waits(run) or _closed(run, gh):
        return None
    return run["stopped"] or ("its process is gone" if any(lock["state"] == "dead" and lock["issue"] == run["issue"] for lock in locks) else None)


def _where(issue: dict, runs: set[int], waits: dict[int, dict], failed: dict[int, dict], following: dict[int, dict],
           unread: set[int], unlisted: bool) -> tuple[str, bool, str | None]:
    """Where one open task stands (`runs`, `waits`, `failed`, `to_come`), whether it is in the queue, and why it cannot start."""
    number = issue["issue"]
    if number in runs:
        return "runs", False, None
    if number in waits:
        return "waits", False, waits[number]["why"]
    if number in failed:
        return "failed", False, failed[number]["why"]
    if number in following:
        why = following[number]["why"]
        return "to_come", True, why or ("the records were not read" if unlisted or number in unread else None)
    if number in unread:
        return "to_come", True, "the records were not read"
    why = f"blocked by {_numbers(issue['blocked'])}" if issue["blocked"] else ("the records were not read" if unlisted else None)
    return "to_come", False, why


def _parked(issue: dict, labels: dict) -> bool:
    parked = labels.get("parked")
    return bool(parked and parked in issue["labels"] or re.search(r"\bparked\b", issue["title"], re.IGNORECASE))


def _released(run: dict, gh: dict | None, label: str) -> bool:
    """The label was set and is gone: the owner said go."""
    issue = gh and gh["issues"].get(run["issue"])
    return bool(issue and run["owner_asked"] and label not in issue["labels"])


def _closed(run: dict, gh: dict | None) -> bool:
    """GitHub says that its task is closed, or the pull request that waits for the yes: the driver only did not end the run yet."""
    issue = gh and gh["issues"].get(run["issue"])
    pr = gh and gh["prs"].get(run["pr"])
    return bool(issue and not issue["open"] or run["held"] and pr and pr.get("state") not in (None, "OPEN"))


def _published(pr: dict | None, gh: dict | None) -> dict:
    """Whether the newest version on GitHub holds the merge: it does when the merge is on the main branch and not among
    the commits that came after that version."""
    if not pr or not pr["mergeCommit"] or gh["unreleased"] is None or pr["baseRefName"] != gh["base"]:
        return {"state": "unknown"}
    return {"state": "no" if pr["mergeCommit"]["oid"] in gh["unreleased"] else "yes", **gh["release"]}


def _saved(run: dict) -> datetime:
    return datetime.fromtimestamp(run["saved"]).astimezone()


def _numbers(issues: list[int]) -> str:
    return ", ".join(f"#{number}" for number in issues)
