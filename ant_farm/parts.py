"""The parts of a project, which are the chambers of its nest: what was delivered in each, and the part of each task.

It reads the main branch as the local git last saw it, and the branches of the tasks: without the network, without opening a work folder,
and it writes nothing in the project. What it found last is kept in `parts.json`, so that the next window begins with it. `Parts` in ui/src/lib/bridge.ts says what each field of the answer is, and docs/data-sources.md the rules in words.
"""
from __future__ import annotations

import hashlib
import os
import re
import sys
import threading
import time
from collections import Counter, defaultdict
from collections.abc import Callable
from datetime import datetime, timedelta
from pathlib import Path

from ant_farm import failures, github, kept, records, shared
from ant_farm.turns import Turns

MOST_PARTS, LEAST = 12, 0.03  # of the parts that the folders make: how many, and the share of the work that makes a folder one of them
JUST = timedelta(minutes=10)  # one that nobody saw being merged is known at the next look at GitHub, up to 5 minutes later
GIT_S, AGAIN_S = 60, 60  # the limit of one command, and how long after a failure it is tried again
LATE = 10  # merges that the local git does not have yet: how many are looked for each time, the newest first
SHORT = "This clone has only the newest part of the history. git fetch --unshallow brings the rest"
_turns = Turns()  # the projects whose git is read, one at a time
_one = threading.Lock()  # one `git` at a time in the whole window: each takes up to some 12 MB

_PR = re.compile(r"Merge pull request #(\d+) |.*\(#(\d+)\)$")  # how GitHub calls a merge, and a pull request that became one commit
_BESIDE = re.compile(r"(^|/)(tests?|__tests__|specs?|e2e|docs?)/|(^|/)(test_[^/]*|conftest\.py|[^/]*(_test|[.-](test|spec))\.\w+)$|\.(md|mdx|rst)$", re.IGNORECASE)


def git(root: str, *command: str, said: str | bytes | None = None, raw: bool = False) -> str | bytes:
    """`command` of git, without the network: a clone made with --filter would else download what it lacks, and write it in the project.
    Git for Windows reserves 34 MB for the smallest command, and with MIMALLOC_EAGER_COMMIT=0 only what it uses."""
    with _one:
        return github.run(["git", "-C", root, "-c", "core.quotePath=false", *command], GIT_S, said, raw, env=os.environ | {"GIT_NO_LAZY_FETCH": "1", "MIMALLOC_EAGER_COMMIT": "0"})


def wrong(config: dict) -> str | None:
    """What is wrong with the keys of a project that say its parts."""
    text = lambda value: isinstance(value, str) and value.strip()
    given, titles = config.get("parts", []), config.get("file_sections", [])
    if not isinstance(titles, list) or not all(map(text, titles)):
        return "file_sections must be a list of titles"
    if not isinstance(given, list) or not all(isinstance(part, dict) and part.keys() == {"name", "paths"} and text(part["name"])
                                              and isinstance(part["paths"], list) and part["paths"] and all(map(text, part["paths"])) for part in given):
        return "parts must be a list, and each one has a name and its paths, a list with at least one"
    if "parts" in config and not given:
        return "parts is empty: leave it out, and the folders make them"
    if twice := [name for name, times in Counter(part["name"] for part in given).items() if times > 1]:
        return f"two parts are called {twice[0]}"
    paths = [path for part in given for path in part["paths"]]
    if odd := next((path for path in paths if "\\" in path or path.startswith(("/", "./"))), None):
        return f"a path of the parts begins at the root of the project and has / between its folders: {odd}"
    if twice := [path for path, times in Counter(paths).items() if times > 1]:
        return f"two parts have the path {twice[0]}"
    return None


def voting(paths: list[str]) -> list[str]:
    """The files that say where a change belongs. Tests and documents follow the code they came with, and count only alone."""
    return [path for path in paths if not _BESIDE.search(path)] or paths


def most(paths: list[str], part_of: Callable[[str], str | None]) -> str | None:
    """The part that has most of the files. None: no part has any, or two have as many."""
    found = Counter(filter(None, map(part_of, voting(paths)))).most_common(2)
    return found[0][0] if found and (len(found) == 1 or found[0][1] > found[1][1]) else None


def finder(prefixes: dict[str, str]) -> Callable[[str], str | None]:
    """Says the part of a path: `prefixes` has the part of each one, and the longest that fits wins."""
    longest = sorted(prefixes.items(), key=lambda item: -len(item[0]))
    return lambda path: next((part for prefix, part in longest if f"{path}/".startswith(prefix)), None)


def from_folders(changes: list[list[str]], tree: list[str]) -> list[str]:
    """The folders that are the parts of a project without a list: those where the work lands, by their names. `changes`: the files of each
    merge, the oldest first. `tree`: the files there are now.

    A folder with less than LEAST of the work is none. One with more than a quarter of it gives way to the folders in it, and so does one that
    only holds another. What is left in it alone keeps it as a part too, when it is not less than LEAST.
    The newest merges do not count, up to a fifth of them, so the list is not another one after each merge."""
    changes = changes[:len(changes) - len(changes) % (1 << max(0, len(changes).bit_length() - 3))]
    folders = {path.rpartition("/")[0] for path in tree}
    weight, inside = Counter(), defaultdict(set)
    for files in changes:
        # Not what was in a folder that is gone, nor what is for the tools, as .github
        files = [path for path in voting(files) if path.rpartition("/")[0] in folders and not path.startswith(".")]
        for path in files:
            weight[""] += 1 / len(files)
            above = path.rpartition("/")[0]
            while above:
                weight[above] += 1 / len(files)
                inside[above.rpartition("/")[0]].add(above)
                above = above.rpartition("/")[0]
    least = LEAST * weight[""]

    def held(folder: str) -> list[str]:
        return [one for one in inside[folder] if weight[one] >= least]

    found, opened = dict(sorted(((one, weight[one]) for one in held("")), key=lambda item: (-item[1], item[0]))[:MOST_PARTS]), set()
    while True:
        for folder in sorted(found, key=lambda one: (-found[one], one)):
            into = [] if folder in opened else held(folder)
            rest = weight[folder] - sum(weight[one] for one in into)
            only_holds = len(into) == 1 and rest < weight[folder] / 10
            if into and len(found) - 1 + len(into) + (rest >= least) <= MOST_PARTS and (
                    only_holds or len(found) < 3 or found[folder] > weight[""] / 4):
                del found[folder]
                found |= {one: weight[one] for one in into} | ({folder: rest} if rest >= least else {})
                opened.add(folder)
                break
        else:
            return sorted(found)


def _merges(log: str) -> list[tuple[int, int | None, bool, list[str]]]:
    """Each change of the main branch, the newest first: when, the number of its pull request, whether it is a merge of it by its name, and its files."""
    found = []
    for block in log.split("\0")[1:]:
        head, *files = block.split("\n")
        at, _, title = head.partition(" ")
        pr = _PR.match(title)
        found.append((int(at), pr and int(pr[1] or pr[2]), bool(pr and pr[1]), [sys.intern(path) for path in files if path]))  # each path is kept once
    return found


class Parts:
    """What the window knows of the parts of one project."""

    def __init__(self, config: dict) -> None:
        self.root, self.hash = config["root"], hashlib.sha256(config["repo"].encode()).hexdigest()[:8]  # the file says no name of a project, as in `habits.py`
        self.given = [{"id": part["name"], "name": part["name"]} for part in config.get("parts", ())]
        self._prefixes = {path: part["name"] for part in config.get("parts", ()) for path in part["paths"]}
        self.before = self.given  # the list until git is read
        self.keeps = False  # whether what is found is kept on this computer: `begin` says so, and the tests never do
        self._kept: dict | None = None  # what the file has of this project
        self.history: dict | None = None  # of the last reading that worked, by `_read`
        self.why: str | None = None
        self.reading = False
        self.opened = datetime.now().astimezone()
        self._places: dict[int, str | None] = {}  # the part of each task by its branch or its text, and `_late` that of each
        self._late: dict[int, str | None] = {}  # merged pull request that is not in the local git yet
        self._seen: dict[int, list[str]] = {}  # the files of those, [] while its commit is not here
        self._placed = False  # whether an answer of GitHub was ever looked at
        self.behind: bool | None = None
        self._asked: tuple = (None, None)  # what `look` was last given
        self._mark: tuple | None = None
        self._tried = float("-inf")

    def look(self, gh: dict | None, heads: Callable[[dict], dict[int, list[str]]], first: bool = False) -> None:
        """Read on beside, when the main branch or the last look at GitHub is another one. `heads`: the commits and branches of each task.
        `first`: before the other projects that wait."""
        with _turns.lock:
            self._asked = gh, heads
            if self._look not in _turns.waiting:
                if self.reading or self._now(gh) == self._mark and (self.why is None or time.monotonic() - self._tried < AGAIN_S):
                    return
                self.reading = True
            _turns.put(self._look, first)

    def _now(self, gh: dict | None) -> tuple:
        return gh and gh["at"], *map(_changed, (".git/refs/remotes/origin", ".git/packed-refs", ".git/shallow"), (self.root,) * 3)

    def _look(self) -> None:
        gh, heads = self._asked
        try:
            self._mark, self._tried = self._now(gh), time.monotonic()
            self._steps(gh, heads)
        finally:  # whatever happened, or this project would be "being read" until the window closes
            self.reading = False
        if self._asked[0] is not gh:  # GitHub answered meanwhile, and on the land nobody asks again
            self.look(*self._asked)

    def _steps(self, gh: dict | None, heads: Callable[[dict], dict[int, list[str]]]) -> None:
        why = None
        for step in (lambda: self._read(f"origin/{gh['base']}" if gh else "origin/HEAD"), lambda: gh and self._place(gh, heads(gh), failed=why is not None)):
            try:
                step()
            except Exception as exc:  # whatever failed, the page says so and keeps what it had
                why = why or str(exc) or type(exc).__name__
                failures.caught(exc)
                if "timed out" in why:
                    break  # a git that hangs would hang again for each task, and the other projects wait behind this one
        self._placed |= gh is not None
        self.why = why
        if gh and self.history:
            self._keep(gh)

    def begin(self, found: dict | None) -> None:
        """Starts with what the last window found, and keeps what this one does."""
        self.keeps, self._kept = True, found
        if found:
            self.before = self.given or _named(found["parts"])
            self._places = {int(number): part for number, part in found["tasks"].items()}

    def _keep(self, gh: dict) -> None:
        """Only the parts and the tasks that GitHub told of now, so the file does not grow. When it cannot be written, the next window begins with less."""
        found = {"parts": [part["id"] for part in self.history["list"] or ()], "tasks": {str(number): self._places[number] for number in sorted(_names(gh).keys() & self._places.keys())}}
        if not self.keeps or found == self._kept:
            return
        try:
            with kept.alone():
                kept.write(shared() / "parts.json", _kept() | {self.hash: found})
            self._kept = found
        except Exception as exc:
            failures.caught(exc)

    def _git(self, *command: str) -> str:
        return git(self.root, *command)

    def files(self) -> list[str]:
        """What git follows in the work folder now, whatever was fetched."""
        return self._git("ls-files", "--full-name", ":/").splitlines()

    def _read(self, main: str) -> None:
        history = self.read(main, self.history)
        if history is not self.history:
            self.history = history
            self._seen = {number: files for number, files in self._seen.items() if files}  # something was fetched: the others may be here now

    def read(self, main: str, before: dict | None) -> dict:
        """The history of `main`: {"head", "short", "merges", "tree", "find", "list", "prs": {number: (part, when)}}. It goes on from `before`, an
        earlier one, when that commit is still in the main branch, and is `before` itself when nothing is new. `tree.py` asks for it too."""
        try:
            with github.git_in(self.root):
                short, head = self._git("rev-parse", "--is-shallow-repository", f"{main}^{{commit}}").split()
        except RuntimeError as exc:
            if "unknown revision" in str(exc):
                raise failures.Foreseen(f"The git of the project does not know {main}. Either it has no remote called origin, or that was never fetched") from exc
            raise
        before = before if before and before["short"] == (short == "true") else None
        if before and before["head"] == head:
            return before
        try:
            goes_on = before and self._git("merge-base", before["head"], head).strip() == before["head"]
        except RuntimeError:
            goes_on = False  # the history was written again, and has nothing of the old one
        merges = _merges(self._git("log", "--first-parent", "--diff-merges=first-parent", "--no-renames", "--name-only", "--format=%x00%ct %s",
                                   f"{before['head']}..{head}" if goes_on else head))
        if goes_on:
            merges += before["merges"]
        elif short == "true":
            merges.pop()  # the last one there is has no change before it, so it shows every file as its own
        tree = [sys.intern(path) for path in self._git("ls-tree", "-r", "--name-only", "--full-tree", head).splitlines()]
        if self.given:
            parts, find = self.given, finder(self._prefixes)
        else:
            folders = from_folders([files for *_, files in reversed(merges)], tree)
            parts = _named(folders)
            find = finder({f"{folder}/": folder for folder in folders})
        size = Counter(map(find, tree))
        return {
            "head": head, "short": short == "true", "merges": merges, "tree": tree, "find": find, "list": [part | {"size": size[part["id"]]} for part in parts] or (None if short == "true" else []),
            # The first one with a number has it, and a merge before all: a later commit can only be about it
            "prs": {pr: (most(files, find), at) for own in (False, True) for at, pr, merge, files in merges if pr and merge is own}}

    def _place(self, gh: dict, heads: dict[int, list[str]], failed: bool = False) -> None:
        """The part of each task that GitHub told of: by what its branch changed, and before that by the files its text names. `failed`: git was not read, so it
        moves nobody, and says of no other that it has no part."""
        find = self.history["find"] if self.history else finder(self._prefixes)
        names = _names(gh)
        found = {number: most(self._changed(gh, heads.get(number, [])) or [self._whole(name, find) for name in names[number]], find) for number in names}
        self._places |= {number: part for number, part in found.items() if part and number not in self._places} if failed else found
        merged = {number: pr["headRefOid"] for number, pr in gh["prs"].items() if pr.get("state") == "MERGED"} | {pr["pr"]: pr["head"] for pr in gh["merged"]}
        late = sorted(merged.keys() - (self.history["prs"] if self.history else {}).keys() - self._seen.keys())[-LATE:]
        self._seen |= {number: self._changed(gh, [merged[number]]) for number in late}
        self._late = {number: most(files, find) for number, files in self._seen.items()}
        self.behind = self.is_behind(gh["head"], self.history["head"]) if self.history else None

    def is_behind(self, head: str, ours: str) -> bool | None:
        """Whether the main branch of GitHub, at `head`, has changes that were not fetched here, where it is at `ours`."""
        if head == ours:
            return False
        try:
            self._git("merge-base", "--is-ancestor", head, ours)
            return False  # it was fetched after that look at GitHub
        except RuntimeError as exc:  # it is after ours, or was never here
            return None if "timed out" in str(exc) else True

    def _changed(self, gh: dict, heads: list[str]) -> list[str]:
        """The files that the first of `heads` this git knows, and that changed any, changed since it left the main branch."""
        for head in heads:
            try:
                if files := self._git("diff", "--name-only", "--no-renames", f"origin/{gh['base']}...{head}", "--").splitlines():
                    return files
            except (RuntimeError, OSError):
                continue  # it was never here, or it is gone
        return []

    def change(self, gh: dict, commit: str, lines: dict[str, int] | None) -> list[dict] | None:
        """The files that `commit` changed since the main branch, by the name of their part, None for those of no part. `lines`: how many changed in
        each, by GitHub; None: it did not say, and this git names the files. None: nobody knows the files. Raises when the parts are not known."""
        files = lines or dict.fromkeys(self._changed(gh, [commit]))
        if not files:
            return None
        history = {"find": finder(self._prefixes), "list": self.given} if self.given else self.history or self.read(f"origin/{gh['base']}", None)
        if history["list"] is None:
            raise failures.Foreseen(SHORT)
        names, found = {part["id"]: part["name"] for part in history["list"]}, defaultdict(list)
        for path, size in files.items():
            found[names.get(history["find"](path))].append({"path": path, "lines": size})
        return [{"name": name, "files": inside} for name, inside in found.items()]

    def _whole(self, name: str, find: Callable[[str], str | None]) -> str:
        """A path of an issue from the root of the project on. Many leave its beginning out, and that is no doubt while all that end so are of one part."""
        if find(name) or not self.history:
            return name
        fits = [path for path in self.history["tree"] if f"/{name.strip('/')}/" in f"/{path}/"]
        return fits[0] if len(set(map(find, fits))) == 1 else name

    def answer(self, now: datetime, merged: list[dict], tasks: dict[int, float | None], waits: bool = False) -> dict:
        """`merged`: what the board says was delivered. `tasks`: how much of each of the others is built. `waits`: GitHub told of the tasks, or did not
        fail yet, so their parts are still to come when they were never looked at."""
        history, since = self.history, records.week(now).timestamp()
        whole = history is not None and not history["short"]
        parts = history["list"] if history else [part | {"size": None} for part in self.before] or None  # [] is a project without folders
        known, prs = {part["id"] for part in parts or ()}, history["prs"] if history else {}

        def place(item: dict) -> str | None:
            part = prs[item["pr"]][0] if item["pr"] in prs else self._late.get(item["pr"]) or self._places.get(item["issue"])
            return part if part in known else None

        looked = self._placed and history is not None

        def told(issue: int, part: str | None, cut: float | None, read: bool = False) -> dict:
            """`read`: that it has no part was read too. Else, without one, nobody looked yet, and nothing is said of it."""
            read = read or issue in self._places and (looked or self._places[issue] is None)
            return ({"part": part} if part in known else {"part": None} if read else {}) | {"cut": cut}

        late = {item["pr"]: (place(item), item["at"].timestamp()) for item in merged if item["pr"] and item["pr"] not in prs}  # one can close two tasks
        grains = [*prs.values(), *late.values()]
        ever, lately = Counter(part for part, _ in grains), Counter(part for part, at in grains if at >= since)
        count = lambda part: {"delivered": ever[part] if whole else None, "recent": lately[part] if whole else None}
        found = {issue: told(issue, self._places.get(issue), cut) for issue, cut in tasks.items()} | {
            item["issue"]: told(item["issue"], place(item), 1.0, read=looked or item["pr"] in prs) for item in merged if item["issue"] not in tasks}
        gh = self._asked[0]
        coming = history is None or gh and any("part" not in found.get(issue, {"part": None}) for issue in _names(gh))  # one that GitHub just told of
        # After a failure another try is no first reading: who has no place stays where the failure put them
        return {
            "list": parts and [part | count(part["id"]) for part in parts], "lost": count(None) if whole else None, "behind": self.behind,
            "reading": bool(self.reading and coming and self.why is None) or waits and not self._placed, "why": self.why or (SHORT if history and history["short"] else None),
            "tasks": found,
            "done": [item["issue"] for item in merged if self.opened <= item["at"] and now - item["at"] < JUST]}


def begin(projects: list[Parts]) -> None:
    """Each of them starts with what was found last on this computer, and keeps what it finds."""
    found = _kept()
    for parts in projects:
        parts.begin(found.get(parts.hash))


def _kept() -> dict[str, dict]:
    """Of each project, the `id` of its parts and the part of each task. It is only a copy of what git says, so a broken one counts as none and the next
    reading mends it."""
    try:
        return kept.read(shared() / "parts.json", {}, _checked)
    except (OSError, ValueError) as exc:
        print(f"The parts found last were left out, and are read again: {exc.__cause__ or exc}", file=sys.stderr)
        failures.caught(exc)
        return {}


def _checked(said: dict) -> dict:
    text = lambda value: isinstance(value, str)
    if not isinstance(said, dict) or not all(
            isinstance(one, dict) and one.keys() == {"parts", "tasks"} and isinstance(one["parts"], list) and all(map(text, one["parts"])) and isinstance(one["tasks"], dict)
            and all(number.isdecimal() and (part is None or text(part)) for number, part in one["tasks"].items()) for one in said.values()):
        raise ValueError("not the parts of projects")
    return said


def _names(gh: dict) -> dict[int, list[str]]:
    """Each task that GitHub told of, with the files its text names. A front has open ones that nobody planned yet."""
    return {issue["issue"]: issue["names"] for issue in (*gh["opened"], *gh["ready"], *gh["waiting"], *gh["issues"].values())}


def _named(folders: list[str]) -> list[dict]:
    called = Counter(folder.rpartition("/")[2] for folder in folders)
    return [{"id": folder, "name": _said(last) if called[last := folder.rpartition("/")[2]] == 1 else folder} for folder in folders]


def _said(folder: str) -> str:
    words = re.sub(r"[_-]+", " ", folder).strip()
    return words[:1].upper() + words[1:]


def _changed(name: str, root: str) -> int | None:
    """When a file or folder of git changed. None: it is not there, as in a work folder of another clone, and then only a look at GitHub is a reason
    to read again."""
    try:
        return os.stat(Path(root) / name).st_mtime_ns
    except OSError:
        return None
