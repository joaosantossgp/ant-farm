"""One description of how a project is built: its parts, the folders and files inside them, what each folder is for, and what touches each.

Reads the main branch as local git last fetched it, without the network and without touching files on disk.
The first level agrees with `ant_farm/parts.py`, whether the parts come from the config or from the folders.
`TreeLevel` and `TreeFileText` in ui/src/lib/bridge.ts say what each field of the answer is, and docs/data-sources.md the rules in words.
"""
from __future__ import annotations

import re
import threading
import time
from collections import Counter, defaultdict
from datetime import datetime

from ant_farm import board, failures, github, parts, records

FILE_LIMIT = 256 * 1024  # bytes: the largest text file `read_file` will return
RECENT_TASKS = 20  # how many of the newest changes on the main branch count for `frequent`
FREQUENT_CHANGES = 4  # changes in those `RECENT_TASKS` that make a file sensitive
SHARED_OPEN = 2  # open tasks naming a file in "Files it touches" that make it sensitive

_BRANCH = re.compile(r"[a-z]+/(\d+)-")
_DRIVE = re.compile(r"^[a-zA-Z]:")
_META = re.compile(r"\A---[ \t]*\n(?=[\w-]+:).*?^---[ \t]*$", re.DOTALL | re.MULTILINE)  # the block of `key: value` that a file can begin with
_TAG = re.compile(r"^([ \t]*)</?[a-zA-Z][^>]{0,1000}>.*$", re.MULTILINE)  # a line that begins with a tag, which can go on over the next ones
_IMAGES = re.compile(r"(?:\[?!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])(?:\](?:\([^)]*\)|\[[^\]]*\]))?\s*)+")  # nothing but images and badges


def bad_path(path: str) -> bool:
    """Whether `path` climbs out, starts at a root, uses backslashes or holds a null byte."""
    if not isinstance(path, str) or not path or "\x00" in path or "\\" in path or path.startswith(("/", "~")) or _DRIVE.match(path):
        return True
    return any(piece in ("", ".", "..") for piece in path.split("/"))


def is_text(data: bytes) -> str | None:
    """`data` as UTF-8 text with \\n line endings and no BOM, or None when it is not text."""
    if b"\x00" in data:
        return None
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        return None
    return text.removeprefix("\ufeff").replace("\r\n", "\n").replace("\r", "\n")


def first_line(text: str) -> str | None:
    """The first line of an AGENTS.md or README.md that says what a folder is for, as GitHub shows it, or None when nobody wrote one."""
    heading, fence, html = None, None, False
    for raw in _TAG.sub("\\1\x00", github.HIDDEN.sub(r"\1", _META.sub("", text))).splitlines():
        line = raw.strip()
        if fence:
            if line.startswith(fence) and not line.strip(fence[0]):
                fence = None
            continue
        if opened := github.FENCE.match(raw):
            fence = opened[1]
            continue
        if line == "\x00":
            if not raw.expandtabs(4).startswith("    "):
                html = True
            continue
        if not line:
            html = False
            continue
        if (not html and raw.expandtabs(4).startswith("    ")) or not line.strip("-*_= ") or _IMAGES.fullmatch(line):
            continue
        if line.startswith("#"):
            heading = heading or line.lstrip("#").strip() or None
            continue
        return line
    return heading


def _parse_ls_tree(raw: str) -> dict[str, tuple[str, int | None, str]]:
    """`{path: (sha, size, mode)}` from `git ls-tree -r -l -z --full-tree`."""
    files: dict[str, tuple[str, int | None, str]] = {}
    for entry in raw.split("\0")[:-1]:
        facts, _, path = entry.partition("\t")
        mode, _, sha, size = facts.split()
        files[path] = (sha, int(size) if size.isdigit() else (None if size == "BAD" else 0), mode)
    return files


def _read_blobs(root: str, shas: list[str]) -> dict[str, bytes]:
    """Raw contents of these git blobs in one git call."""
    if not shas:
        return {}
    raw = parts.git(root, "cat-file", "--batch", said="".join(f"{sha}\n" for sha in shas).encode("ascii"), raw=True)
    found, pos = {}, 0
    while pos < len(raw):
        end = raw.index(b"\n", pos)
        header = raw[pos:end].decode("utf-8", errors="replace").split()
        pos = end + 1
        if len(header) >= 3 and header[1] == "blob":
            size = int(header[2])
            found[header[0]] = raw[pos:pos + size]
            pos += size + 1
    return found


def _read_blob(root: str, path: str, entry: tuple[str, int | None, str] | None) -> dict:
    base = {"path": path, "size": None, "limit": FILE_LIMIT, "text": None, "why": None, "said": None}
    if entry is None:
        return base | {"why": "not_found"}
    sha, size, mode = entry
    if not mode.startswith("100"):
        return base | {"why": "not_file"}
    if size is None:
        return base | {"why": "failed", "said": "git does not have the content of this file: this clone was made without its files"}
    if size > FILE_LIMIT:
        return base | {"size": size, "why": "too_large"}
    try:
        raw = parts.git(root, "cat-file", "blob", sha, raw=True)
    except (RuntimeError, OSError) as exc:
        return base | {"size": size, "why": "failed", "said": str(exc)}
    text = is_text(raw)
    return base | {"size": size} | ({"why": "binary"} if text is None else {"text": text})


def read_file(root: str, path: str, main: str = "origin/HEAD") -> dict:
    """Read one text file from git's main branch, up to `FILE_LIMIT`. Rejects climbing, ignored, missing, non-file and binary paths."""
    base = {"path": path, "size": None, "limit": FILE_LIMIT, "text": None, "why": None, "said": None}
    if bad_path(path):
        return base | {"why": "invalid"}
    try:
        with github.git_in(root):
            head = parts.git(root, "rev-parse", f"{main}^{{commit}}").strip()
        listed = _parse_ls_tree(parts.git(root, "ls-tree", "-l", "-z", "--full-tree", head, "--", path))
    except failures.Foreseen as exc:
        return base | {"why": "failed", "said": str(exc)}
    except (RuntimeError, OSError) as exc:
        if "unknown revision" in str(exc):
            return base | {"why": "no_branch"}
        return base | {"why": "failed", "said": str(exc)}
    return _read_blob(root, path, listed.get(path))


def _part_path(paths: list[str], files: list[str]) -> str:
    """The single folder path of a part when all its files live under that one folder, else ''."""
    if len(paths) != 1:
        return ""
    folder = paths[0].rstrip("/")
    if not folder or bad_path(folder):
        return ""
    prefix = f"{folder}/"
    return folder if all(f.startswith(prefix) for f in files) else ""


def _ancestors(path: str) -> list[str]:
    """Every folder above `path` (not including '' or `path` itself)."""
    found, folder = [], path.rpartition("/")[0]
    while folder:
        found.append(folder)
        folder = folder.rpartition("/")[0]
    return found


def _folder_about(dir_files: dict[str, list[str]], files: dict[str, tuple[str, int | None, str]], abouts: dict[str, str | None], folder: str) -> tuple[str | None, str | None]:
    """The description of `folder` from its own AGENTS.md, then README.md, and the path of that file. (None, path): it is there, and was not read."""
    direct, unread = dir_files.get(folder, ()), None
    for wanted in ("agents.md", "readme.md"):
        for path in direct:
            if path.rpartition("/")[2].lower() == wanted:
                sha = files[path][0]
                if sha not in abouts:
                    unread = unread or path
                elif abouts[sha]:
                    return abouts[sha], path
    return None, unread


def _match_named(raw: str, files: dict[str, tuple], folders: set[str], by_name: dict[str, list[str]], dir_by_name: dict[str, list[str]], find) -> tuple[str | None, str | None, str | None]:
    """Resolve one entry from 'Files it touches' to (exact_file, matched_folder, part_hint). Never guesses on ambiguity."""
    clean = raw.strip("/")
    if not clean or bad_path(clean):
        return None, None, None
    is_dir = raw.endswith("/")
    if not is_dir and clean in files:
        return clean, clean.rpartition("/")[0] or None, find(clean)
    if clean in folders:
        return None, clean, find(f"{clean}/")
    tail = clean.rpartition("/")[2]
    if not is_dir:
        fits = [p for p in by_name.get(tail, ()) if p.endswith(f"/{clean}")]
        if len(fits) == 1:
            return fits[0], fits[0].rpartition("/")[0] or None, find(fits[0])
    dir_fits = [d for d in dir_by_name.get(tail, ()) if d.endswith(f"/{clean}")]
    if len(dir_fits) == 1:
        return None, dir_fits[0], find(f"{dir_fits[0]}/")
    # A new file or folder not on main yet: attach to its deepest existing ancestor folder and owning part.
    above = clean.rpartition("/")[0]
    while above:
        if above in folders:
            return None, above, find(clean)
        above = above.rpartition("/")[0]
    return None, None, find(clean)


def _build_scope_index(scope_files: list[str]) -> dict[str, tuple[list[str], list[str]]]:
    """Map each folder path ('' for root of scope) to (direct_subfolders, direct_files)."""
    children_dirs: dict[str, set[str]] = defaultdict(set)
    children_files: dict[str, list[str]] = defaultdict(list)
    for path in scope_files:
        folder = path.rpartition("/")[0]
        children_files[folder].append(path)
        cur = folder
        while cur:
            parent = cur.rpartition("/")[0]
            children_dirs[parent].add(cur)
            cur = parent
    all_keys = children_dirs.keys() | children_files.keys() | {""}
    return {key: (sorted(children_dirs.get(key, ()), key=lambda d: (d.rpartition("/")[2].casefold(), d)),
                  sorted(children_files.get(key, ()), key=lambda f: (f.rpartition("/")[2].casefold(), f)))
            for key in all_keys}


def _descendants(scope_files: list[str]) -> dict[str, list[str]]:
    """Map each folder path in `scope_files` to all files under it."""
    under: dict[str, list[str]] = defaultdict(list)
    for path in scope_files:
        cur = path.rpartition("/")[0]
        while cur:
            under[cur].append(path)
            cur = cur.rpartition("/")[0]
    return under


class Tree:
    """Cached, background-refreshed tree of one project's main branch."""

    def __init__(self, project: board.Project) -> None:
        self.project = project
        self.root = project.config["root"]
        self._base: dict | None = None
        self._overlay: dict | None = None
        self._abouts: dict[str, str | None] = {}  # blob sha -> first line of an AGENTS.md / README.md that was read
        self.why: str | None = None
        self.behind: bool | None = None
        self.reading = False
        self._mark: tuple | None = None
        self._tried = float("-inf")
        self._lock = threading.Lock()

    def look(self) -> None:
        """Refresh in the background when git, GitHub or active runs changed."""
        gh = self.project.github
        locks, kept, bad, unlisted = self.project._saved_runs()
        active = tuple(sorted(board._active(locks)))
        kept_ids = tuple(sorted(run["issue"] for run in kept))
        bad_ids = tuple(sorted(bad))
        unread_lock = any(lock["state"] == "unreadable" for lock in locks)
        branch_mtimes = tuple(
            parts._changed(f".git/refs/heads/{gh['branches'][issue]}", self.root)
            for issue in active if gh and issue in gh["branches"]
        )
        mark = (
            gh and gh["at"], active, kept_ids, bad_ids, unread_lock, unlisted,
            *map(parts._changed, (".git/refs/remotes/origin", ".git/packed-refs", ".git/shallow", ".git/refs/heads"), (self.root,) * 4),
            branch_mtimes,
        )
        unknown = any(not gh or issue not in gh["branches"] for issue in active)
        with self._lock:
            retry = self.why is not None or unknown or bool(self._overlay and any(item["kind"] == "running" for item in self._overlay["unread"]))
            if self.reading or mark == self._mark and (not retry or time.monotonic() - self._tried < parts.AGAIN_S):
                return
            self.reading, self._mark, self._tried = True, mark, time.monotonic()
        threading.Thread(target=self._look, args=(gh, locks, kept, bad, unlisted), daemon=True).start()

    def _look(self, gh: dict | None, locks: list[dict], kept: list[dict], bad: list[int], unlisted: str | None) -> None:
        why = None
        try:
            main = f"origin/{gh['base']}" if gh else "origin/HEAD"
            base = self._read_base(main)
            overlay = self._read_overlay(base, gh, locks, kept, bad, unlisted)
            behind = self.project.parts.is_behind(gh["head"], base["head"]) if gh else None
            with self._lock:
                self._base, self._overlay, self.behind = base, overlay, behind
        except Exception as exc:
            why = str(exc) or type(exc).__name__
            failures.caught(exc)
        with self._lock:
            self.why, self.reading = why, False

    def _read_base(self, main: str) -> dict:
        """Read git tree, history, parts and folder descriptions for `main`. Reuses cached base when `head` is unchanged."""
        known = self._base
        history = self.project.parts.read(main, known["history"] if known else self.project.parts.history)
        if known and history is known["history"]:
            return known
        head, merges, find = history["head"], history["merges"], history["find"]
        files = _parse_ls_tree(parts.git(self.root, "ls-tree", "-r", "-l", "-z", "--full-tree", head))
        all_paths = list(files)
        given = {part["name"]: part["paths"] for part in self.project.config.get("parts", ())}
        part_defs = [{"id": part["id"], "name": part["name"], "paths": given.get(part["id"]) or [f"{part['id']}/"]} for part in history["list"] or ()]

        # Partition files by owning part (None for unassigned).
        by_part: dict[str | None, list[str]] = defaultdict(list)
        all_folders: set[str] = set()
        dir_files: dict[str, list[str]] = defaultdict(list)
        by_name: dict[str, list[str]] = defaultdict(list)
        for path in all_paths:
            by_part[find(path)].append(path)
            folder, _, name = path.rpartition("/")
            dir_files[folder].append(path)
            by_name[name].append(path)
            cur = folder
            while cur and cur not in all_folders:
                all_folders.add(cur)
                cur = cur.rpartition("/")[0]
        dir_by_name: dict[str, list[str]] = defaultdict(list)
        for folder in all_folders:
            dir_by_name[folder.rpartition("/")[2]].append(folder)

        # Read AGENTS.md / README.md blobs that are not cached by SHA yet.
        doc_shas = list(dict.fromkeys(
            sha for path, (sha, size, mode) in files.items()
            if mode.startswith("100") and size is not None and size <= FILE_LIMIT
            and path.rpartition("/")[2].lower() in ("agents.md", "readme.md")
            and sha not in self._abouts
        ))
        for sha, raw in _read_blobs(self.root, doc_shas).items():
            if (text := is_text(raw)) is not None:
                self._abouts[sha] = first_line(text)

        # Precompute latest change timestamp and recent churn counts per file.
        last_changed: dict[str, int] = {}
        for at, _, _, changed in merges:
            for path in changed:
                if path not in last_changed:
                    last_changed[path] = at
        recent = merges[:RECENT_TASKS]
        churn_of = len(recent)
        churn: Counter[str] = Counter()
        for _, _, _, changed in recent:
            for path in set(changed):
                if path in files:
                    churn[path] += 1
        frequent = {path: (count, churn_of) for path, count in churn.items() if count >= FREQUENT_CHANGES}

        # Pre-index levels per scope (each part + unassigned).
        part_entries = []
        part_by_id: dict[str, dict] = {}
        part_by_path: dict[str, list[str]] = defaultdict(list)
        for p in part_defs:
            p_files = by_part.get(p["id"], [])
            p_path = _part_path(p["paths"], p_files)
            entry = p | {"path": p_path, "files": p_files, "index": _build_scope_index(p_files), "under": _descendants(p_files)}
            part_entries.append(entry)
            part_by_id[p["id"]] = entry
            if p_path:
                part_by_path[p_path].append(p["id"])

        unassigned = by_part.get(None, [])
        unassigned_index = _build_scope_index(unassigned)
        unassigned_under = _descendants(unassigned)

        return {
            "head": head, "short": history["short"], "history": history, "files": files, "folders": all_folders,
            "dir_files": dir_files, "by_name": by_name, "dir_by_name": dir_by_name,
            "find": find, "parts": part_entries, "part_by_id": part_by_id, "part_by_path": part_by_path,
            "unassigned": unassigned, "unassigned_index": unassigned_index, "unassigned_under": unassigned_under,
            "last_changed": last_changed, "frequent": frequent,
        }

    def _running_diff(self, head: str, gh: dict | None, active: list[int]) -> tuple[dict[int, list[str]], list[int]]:
        """Changed files on the branch of each running task, relative to `head`, and the running tasks whose git lookup or every diff failed."""
        if not active:
            return {}, []
        heads = self.project._heads(gh) if gh else {}
        missing = [issue for issue in active if issue not in heads]
        failed: list[int] = []
        if missing:
            try:
                refs = parts.git(self.root, "for-each-ref", "--format=%(refname:short)", "refs/heads", "refs/remotes/origin").splitlines()
            except (RuntimeError, OSError):
                failed.extend(missing)
            else:
                local: dict[int, list[str]] = defaultdict(list)
                for ref in refs:
                    short_ref = ref.removeprefix("origin/")
                    if found := _BRANCH.match(short_ref):
                        local[int(found[1])].append(ref)
                for issue in missing:
                    if issue in local:
                        heads[issue] = local[issue]
        diffs: dict[int, list[str]] = {}
        for issue in active:
            ours = gh and gh["branches"].get(issue)  # the branch here goes first: it can have work that the pull request has not
            refs = sorted(heads.get(issue, ()), key=lambda ref: ref != ours)
            if not refs:
                continue
            ok = False
            for ref in refs:
                try:
                    changed = parts.git(self.root, "diff", "--name-only", "--no-renames", f"{head}...{ref}", "--").splitlines()
                    ok = True
                    if changed:
                        diffs[issue] = changed
                        break
                except (RuntimeError, OSError):
                    continue
            if not ok:
                failed.append(issue)
        return diffs, failed

    def _read_overlay(self, base: dict, gh: dict | None, locks: list[dict], kept: list[dict], bad: list[int], unlisted: str | None) -> dict:
        """Compute running diffs, planned line tasks, shared sensitivity and unreadable tasks over `base`."""
        active = board._active(locks)
        has_driver = self.project.folder is not None and not unlisted and self.project.folder.is_dir()
        files, folders, find = base["files"], base["folders"], base["find"]

        run_file: dict[str, set[int]] = defaultdict(set)
        run_folder: dict[tuple[str | None, str], set[int]] = defaultdict(set)
        run_part: dict[str | None, set[int]] = defaultdict(set)
        diffs, diff_failed = self._running_diff(base["head"], gh, active)
        for issue, changed in diffs.items():
            for path in changed:
                owner = find(path)
                if path in files:
                    run_file[path].add(issue)
                for folder in _ancestors(path):
                    run_folder[(owner, folder)].add(issue)
                run_part[owner].add(issue)

        plan_file: dict[str, set[int]] = defaultdict(set)
        plan_folder: dict[tuple[str | None, str], set[int]] = defaultdict(set)
        plan_part: dict[str | None, set[int]] = defaultdict(set)
        open_file: dict[str, set[int]] = defaultdict(set)

        if gh is not None:
            names: dict[int, list[str]] = {}
            open_ids: set[int] = set()
            for item in (*gh["ready"], *gh["waiting"]):
                names[item["issue"]] = item["names"]
                open_ids.add(item["issue"])
            for num, item in gh["issues"].items():
                names[num] = item["names"]
                if item["open"]:
                    open_ids.add(num)

            kept_open, _ = board._split(kept, gh)
            active_set = set(active)
            line_ids = ({run["issue"] for run in kept_open if not board._closed(run, gh)}
                        | {item["issue"] for item in gh["ready"]}) - active_set

            by_name, dir_by_name = base["by_name"], base["dir_by_name"]
            for issue in line_ids:
                for raw in names.get(issue, ()):
                    matched_file, matched_folder, matched_part = _match_named(raw, files, folders, by_name, dir_by_name, find)
                    if matched_file:
                        plan_file[matched_file].add(issue)
                    if matched_folder:
                        plan_folder[(matched_part, matched_folder)].add(issue)
                        for folder in _ancestors(matched_folder):
                            plan_folder[(matched_part, folder)].add(issue)
                    if matched_part is not None or matched_file or matched_folder:
                        plan_part[matched_part].add(issue)

            for issue in open_ids:
                for raw in names.get(issue, ()):
                    matched_file, _, _ = _match_named(raw, files, folders, by_name, dir_by_name, find)
                    if matched_file:
                        open_file[matched_file].add(issue)

        shared = {path: len(issues) for path, issues in open_file.items() if len(issues) >= SHARED_OPEN}
        unread = (
            ([{"kind": "lock", "issue": None}] if any(lock["state"] == "unreadable" for lock in locks) else [])
            + [{"kind": "running", "issue": issue} for issue in sorted(set(diff_failed))]
            + [{"kind": "saved", "issue": issue} for issue in sorted(set(bad))]
        )
        return {
            "has_github": gh is not None, "has_driver": has_driver,
            "run_file": run_file, "run_folder": run_folder, "run_part": run_part,
            "plan_file": plan_file, "plan_folder": plan_folder, "plan_part": plan_part,
            "shared": shared, "unread": unread,
        }

    def level(self, path: str = "", part: str | None = None, now: datetime | None = None) -> dict:
        """One level of the tree. `path == ''` and `part is None` is the first level, agreeing with `parts.py`."""
        now = now or datetime.now().astimezone()
        if not isinstance(path, str):
            return self._empty("", part, why="invalid")
        if path == "":
            clean = ""
        else:
            clean = path[:-1] if path.endswith("/") and len(path) > 1 else path
            if bad_path(clean):
                return self._empty(path, part, why="invalid")

        with self._lock:
            base, overlay, reading, why, behind = self._base, self._overlay, self.reading, self.why, self.behind
        if base is None or overlay is None:
            return self._empty(clean, part, reading=reading, why=why, behind=behind)

        since = records.week(now).timestamp()
        shallow = base["short"]
        effective_why = why or (parts.SHORT if shallow else None)
        files = base["files"]

        def file_sensitive(f: str) -> list[dict]:
            rules = []
            if freq := base["frequent"].get(f):
                rules.append({"rule": "frequent", "count": freq[0], "of": freq[1]})
            if shared_n := overlay["shared"].get(f):
                rules.append({"rule": "shared", "count": shared_n})
            return rules

        def file_item(f: str) -> dict:
            _, size, _ = files[f]
            return {
                "name": f.rpartition("/")[2],
                "path": f,
                "size": size,
                "changed_week": None if shallow else base["last_changed"].get(f, -1) >= since,
                "running": sorted(overlay["run_file"].get(f, ())),
                "planned": sorted(overlay["plan_file"].get(f, ())),
                "sensitive": file_sensitive(f),
            }

        def touching(folder_path: str, part_id: str | None) -> dict:
            """The tasks that touch a folder, a whole part or, with neither, the project: also by what is not on the main branch yet."""
            def of(kind: str) -> list[int]:
                by_part = overlay[f"{kind}_part"]
                if part_id is None and not folder_path:
                    return sorted(set().union(*by_part.values()))
                if part_id is not None and folder_path == base["part_by_id"][part_id]["path"]:
                    return sorted(by_part.get(part_id, ()))
                return sorted(overlay[f"{kind}_folder"].get((part_id, folder_path), ()))
            return {"running": of("run"), "planned": of("plan")}

        def stats(file_list: list[str]) -> dict:
            total_size: int | None = 0
            changed_n = 0
            sens_n = 0
            for f in file_list:
                _, size, _ = files[f]
                if size is None:
                    total_size = None
                elif total_size is not None:
                    total_size += size
                if not shallow and base["last_changed"].get(f, -1) >= since:
                    changed_n += 1
                if f in base["frequent"] or f in overlay["shared"]:
                    sens_n += 1
            return {
                "files": len(file_list),
                "size": total_size,
                "changed_week": None if shallow else changed_n,
                "sensitive": sens_n,
            }

        def folder_item(name: str, folder_path: str, part_id: str | None, file_list: list[str]) -> dict:
            about, about_file = _folder_about(base["dir_files"], files, self._abouts, folder_path) if folder_path else (None, None)
            return {"name": name, "path": folder_path, "part": part_id, "about": about, "about_file": about_file} | stats(file_list) | touching(folder_path, part_id)

        # Case 1: Root level -> parts from `parts.py` first, then any unassigned top-level folders, plus root files.
        if not clean and part is None:
            folder_nodes = [folder_item(p["name"], p["path"], p["id"], p["files"]) for p in base["parts"]]
            top_unassigned_dirs, root_files = base["unassigned_index"].get("", ([], []))
            for folder in top_unassigned_dirs:
                folder_nodes.append(folder_item(folder, folder, None, base["unassigned_under"].get(folder, [])))
            about, about_file = _folder_about(base["dir_files"], files, self._abouts, "")
            return {
                "path": "", "part": None, "name": self.project.config["name"],
                "about": about, "about_file": about_file,
                "folders": folder_nodes, "files": [file_item(f) for f in root_files], **touching("", None),
                "unread": overlay["unread"],
                "reading": reading, "why": effective_why, "behind": behind,
                "github": overlay["has_github"], "driver": overlay["has_driver"],
            }

        # Case 2: Inside a named part.
        if part is not None:
            entry = base["part_by_id"].get(part)
            if entry is None:
                return self._empty(clean, part, reading=reading, why="not_found", behind=behind, overlay=overlay)
            target = clean or entry["path"]
            if target and target != entry["path"] and target not in entry["index"]:
                return self._empty(clean, part, reading=reading, why="not_found", behind=behind, overlay=overlay)
            sub_dirs, sub_files = entry["index"].get(target, ([], []))
            name = entry["name"] if target == entry["path"] else target.rpartition("/")[2]
            about, about_file = _folder_about(base["dir_files"], files, self._abouts, target) if target else (None, None)
            return {
                "path": target, "part": part, "name": name, "about": about, "about_file": about_file,
                "folders": [folder_item(d.rpartition("/")[2], d, part, entry["under"].get(d, [])) for d in sub_dirs],
                "files": [file_item(f) for f in sub_files], **touching(target, part),
                "unread": overlay["unread"],
                "reading": reading, "why": effective_why, "behind": behind,
                "github": overlay["has_github"], "driver": overlay["has_driver"],
            }

        # Case 3: Without `part`, a folder outside every part, or the folder of one part.
        if clean in base["unassigned_index"] and (base["unassigned_under"].get(clean) or clean in base["unassigned_index"] and base["unassigned_index"][clean][1]):
            sub_dirs, sub_files = base["unassigned_index"][clean]
            under, scope_part, name = base["unassigned_under"], None, clean.rpartition("/")[2]
        elif len(matched_parts := base["part_by_path"].get(clean, ())) == 1:
            entry = base["part_by_id"][matched_parts[0]]
            sub_dirs, sub_files = entry["index"].get(clean, ([], []))
            under, scope_part, name = entry["under"], entry["id"], entry["name"]
        else:
            return self._empty(clean, None, reading=reading, why="not_found", behind=behind, overlay=overlay)

        about, about_file = _folder_about(base["dir_files"], files, self._abouts, clean)
        return {
            "path": clean, "part": scope_part, "name": name, "about": about, "about_file": about_file,
            "folders": [folder_item(d.rpartition("/")[2], d, scope_part, under.get(d, [])) for d in sub_dirs],
            "files": [file_item(f) for f in sub_files], **touching(clean, scope_part),
            "unread": overlay["unread"],
            "reading": reading, "why": effective_why, "behind": behind,
            "github": overlay["has_github"], "driver": overlay["has_driver"],
        }

    def file(self, path: str) -> dict:
        """Read one text file of the main branch, using the cached tree when available."""
        if bad_path(path):
            return {"path": path, "size": None, "limit": FILE_LIMIT, "text": None, "why": "invalid", "said": None}
        with self._lock:
            base = self._base
        if base is not None:
            entry = base["files"].get(path) or (("", None, "040000") if path in base["folders"] else None)
            return _read_blob(self.root, path, entry)
        gh = self.project.github
        return read_file(self.root, path, f"origin/{gh['base']}" if gh else "origin/HEAD")

    def _empty(self, path: str, part: str | None, reading: bool = False, why: str | None = None, behind: bool | None = None, overlay: dict | None = None) -> dict:
        return {
            "path": path, "part": part, "name": self.project.config["name"] if not path and part is None else (path.rpartition("/")[2] or part or ""),
            "about": None, "about_file": None, "folders": None, "files": None, "running": None, "planned": None, "unread": None,
            "reading": reading, "why": why, "behind": behind,
            "github": bool(overlay["has_github"]) if overlay else self.project.github is not None,
            "driver": bool(overlay["has_driver"]) if overlay else self.project.folder is not None,
        }
