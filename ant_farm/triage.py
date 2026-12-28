"""Where each open issue of a project stands: python -m ant_farm.triage [--config FILE] [--project NAME] [--json]

By rules alone, without an AI, and it writes nothing. Each issue has one place, the first of PLACES that fits, with the reasons for
it, and notes beside it that decide nothing. The rules in words: docs/data-sources.md.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from datetime import datetime
from difflib import SequenceMatcher
from pathlib import Path

from ant_farm import github
from ant_farm.board import Project

PLACES = ("done", "running", "parked", "goal", "waits_person", "waits_task", "ready", "lacks", "sort")
STILL_DAYS = 60
ALIKE = 0.85  # of 1, how much of two titles is the same
# The parts a task needs in its text: the key of the config with its headings, and the ones of .github/ISSUE_TEMPLATE, for a task and for a bug.
PARTS = {
    "an outcome": ("outcome_sections", ("Outcome", "What happened, and what should have")),
    "how we know it is done": ("done_sections", ("How we know it is done", "How to see it again")),
    "the files it touches": ("file_sections", (*github.SECTIONS, "Files it touches, if known")),
}
# A comment, which GitHub does not show: to the end when nothing closes it, but only from the start of a line. In a line, it ends in its paragraph.
# The group is what nothing closes in a line: it stays, and is taken whole, because to try again from each opening in it takes many seconds.
_HIDDEN = re.compile(r"^ {0,3}<!--.*?(?:-->|\Z)|<!--(?:(?!\n\s*\n).)*?-->|(<!--(?:(?!\n\s*\n|\n {0,3}<!--).)*)", re.DOTALL | re.MULTILINE)

_QUERY = """query($owner: String!, $name: String!, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    nameWithOwner
    defaultBranchRef { name }
    list: issues(first: 100, after: $endCursor, states: OPEN, orderBy: {field: CREATED_AT, direction: DESC}) {
      pageInfo { hasNextPage endCursor }
      nodes { number title state stateReason body createdAt updatedAt subIssuesSummary { total }
              labels(first: 50) { totalCount nodes { name } } blockedBy(first: 50) { totalCount nodes { number state } }
              closers: closedByPullRequestsReferences(first: 50, includeClosedPrs: true) {
                totalCount nodes { number state isCrossRepository repository { nameWithOwner } } } }
    }
  }
}"""
_INSIDE = {"labels": "labels", "blockedBy": "blockers", "closers": "pull requests"}  # the lists in an issue, of which one page is read


def triage(project: Project, now: datetime) -> dict:
    """Every open issue of the project in its place. `error`: why there is none. `cut`: the lists that were not read to the end.
    `unread`: why the local git was not read, and then nobody knows of a branch that is only there nor of a file that is gone."""
    config = project.config
    found = {"name": config["name"], "repo": config["repo"], "at": now, "error": None, "cut": [], "unread": None, "counts": None, "issues": None}
    try:
        headings = {part: _headings(config, *names) for part, names in PARTS.items()}
        said = github.run(["gh", "api", "graphql", "--paginate", "--slurp", "-f", f"query={_QUERY}", *github._names(config)], github.LIST_S)
        pages = [page["data"]["repository"] for page in json.loads(said)]
        names = github.run(["gh", "api", "--paginate", f"repos/{config['repo']}/branches?per_page=100", "--jq", ".[].name"], github.LIST_S).splitlines()
        tree = gone = ""
        try:
            names += project.parts._git("for-each-ref", "--format=%(refname:short)", "refs/heads").splitlines()
            main = f"origin/{pages[0]['defaultBranchRef']['name']}" if pages[0]["defaultBranchRef"] else "HEAD"
            tree = _paths(project.parts._git("ls-tree", "-r", "--name-only", "--full-tree", main))
            gone = _paths(project.parts._git("log", "--diff-filter=D", "--no-renames", "--name-only", "--format=", main))
        except (RuntimeError, OSError) as exc:
            found["unread"] = str(exc)
        branches = {int(match[1]): name for name in names if (match := re.match(r"[a-z]+/(\d+)-", name))}
        issues = []
        for node in (node for page in pages for node in page["list"]["nodes"]):
            found["cut"] += [f"the {what} of #{node['number']}" for key, what in _INSIDE.items() if node[key]["totalCount"] > len(node[key]["nodes"])]
            text = _HIDDEN.sub(r"\1", node["body"])
            lacks = [part for part, titles in headings.items() if not _says(text, titles)]
            issue = github._issue(node)
            reasons = _reasons(config["labels"], node, issue, pages[0]["nameWithOwner"], branches.get(node["number"]), lacks)
            place = next(place for place in PLACES if reasons[place])
            files = github.named(text, headings["the files it touches"])
            issues.append({key: issue[key] for key in ("issue", "title", "labels", "blocked")} | {
                "created": _instant(node["createdAt"]), "updated": _instant(node["updatedAt"]), "files": files, "place": place, "reasons": reasons[place],
                "notes": _notes(config["labels"], node, issue, place, lacks, now)
                + [f"{name} is no longer in the project" for name in files if (path := f"/{name.strip('/')}/") in gone and path not in tree]})
        _twins(issues)
    except Exception as exc:  # whatever failed, the answer says so and the other projects go on
        return found | {"error": str(exc) or type(exc).__name__}
    counts = Counter(issue["place"] for issue in issues)
    return found | {"counts": {place: counts[place] for place in PLACES},
                    "issues": sorted(issues, key=lambda issue: (PLACES.index(issue["place"]), issue["issue"]))}


def _reasons(labels: dict, node: dict, issue: dict, repo: str, branch: str | None, lacks: list[str]) -> dict[str, list[str]]:
    """What speaks for each place."""
    has = lambda key: [f"it has the label {labels[key]}"] if labels.get(key) in issue["labels"] else []
    closers = [pr for pr in node["closers"]["nodes"] if pr["repository"]["nameWithOwner"] == repo]  # anyone can name our issue in a repository of theirs
    done = [f"pull request #{pr['number']}, which closes it, was merged" for pr in closers if pr["state"] == "MERGED"]
    return {
        "done": done + (["it was opened again, so look whether something is left"] if done and node["stateReason"] == "REOPENED" else []),
        "running": [f"pull request #{pr['number']}, which closes it, is open" for pr in closers
                    if pr["state"] == "OPEN" and not pr["isCrossRepository"]] + ([f"it has the branch {branch}"] if branch else []),
        "parked": (["its title says parked"] if re.search(r"\bparked\b", issue["title"], re.IGNORECASE) else []) + has("parked"),
        "goal": has("goal") + (["it has other issues under it"] if github._parent(node) else []),
        "waits_person": has("waits"),
        "waits_task": [f"#{number}, which blocks it, is open" for number in issue["blocked"]],
        "ready": has("ready"),
        "lacks": [f"its text lacks {part}" for part in lacks],
        "sort": ["no rule fits: somebody has to read it"],
    }


def _notes(labels: dict, node: dict, issue: dict, place: str, lacks: list[str], now: datetime) -> list[str]:
    """What this issue alone shows, and decides nothing."""
    found = [f"it is ready, and its text lacks {part}" for part in lacks if place == "ready"]
    if labels["waits"] in issue["labels"] and node["blockedBy"]["nodes"] and not issue["blocked"]:
        closed = ", ".join(f"#{other['number']}" for other in node["blockedBy"]["nodes"])
        found.append(f"it has the label {labels['waits']}, and what blocked it is closed: {closed}")
    if (still := (now - _instant(node["updatedAt"])).days) >= STILL_DAYS:
        found.append(f"no movement for {still} days")
    return found


def _twins(issues: list[dict]) -> None:
    """Notes, in each of two issues, that they have nearly the same title or the same files."""
    titles = [" ".join(re.findall(r"\w+", issue["title"].casefold())) for issue in issues]
    numbers = [re.findall(r"\d+", title) for title in titles]  # "part 1" and "part 2" are two tasks
    match = SequenceMatcher()
    for at, one in enumerate(issues):
        match.set_seq2(titles[at])  # the slow half of a comparison, once for each
        for beside in range(at + 1, len(issues)):
            other, same = issues[beside], []
            match.set_seq1(titles[beside])
            if titles[at] and numbers[at] == numbers[beside] and match.real_quick_ratio() >= ALIKE and match.quick_ratio() >= ALIKE and match.ratio() >= ALIKE:
                same.append("nearly the same title")
            if one["files"] and set(one["files"]) == set(other["files"]):
                same.append("the same files")
            for what in same:
                one["notes"].append(f"{what} as #{other['issue']}")
                other["notes"].append(f"{what} as #{one['issue']}")


def _headings(config: dict, key: str, usual: tuple[str, ...]) -> list[str] | tuple[str, ...]:
    titles = config.get(key, usual)
    if not isinstance(titles, (list, tuple)) or not all(isinstance(title, str) and title.strip() for title in titles):
        raise ValueError(f"{key} in the config must be a list of titles")
    return titles


def _says(text: str, titles: list[str] | tuple[str, ...]) -> bool:
    """Whether a section with one of the `titles` has any text, also under a smaller heading in it. What a template leaves there is none."""
    wanted, level = {title.casefold() for title in titles}, 0
    for line in text.splitlines():
        if title := re.match(r"(#+)\s+(.*)", line):
            if not level or len(title[1]) <= level:
                level = len(title[1]) if title[2].rstrip(" \t#:").casefold() in wanted else 0
        elif level and line.strip(" \t-*[]_") not in ("", "No response"):
            return True
    return False


def _paths(listed: str) -> str:
    """The paths as one text, where "/a/b/" finds a file or a folder also when its beginning was left out."""
    return "".join(f"/{path}/\n" for path in listed.splitlines() if path)


def _instant(text: str) -> datetime:
    return datetime.fromisoformat(text).astimezone()


def table(found: dict, each: bool = False) -> str:
    """One project for a person: how many issues are in each place, or with `each` the issues one by one."""
    if found["error"]:
        lines = [f"{found['name']}: it could not be read: {found['error']}"]
    else:
        lines = [f"{found['name']}: {len(found['issues'])} open"]
        if each:
            for issue in found["issues"]:
                lines += [f"#{issue['issue']} {issue['place']}: {issue['title']}", *(f"    {reason}" for reason in issue["reasons"]),
                          *(f"    note: {note}" for note in issue["notes"])]
        else:
            lines += ["  ".join(PLACES), "  ".join(str(found["counts"][place]).ljust(len(place)) for place in PLACES).rstrip()]
        if found["cut"]:
            lines.append(f"Not read to the end: {', '.join(found['cut'])}")
        if found["unread"]:
            lines.append(f"The local git was not read, so a branch that is only there and a file that is gone are not known: {found['unread']}")
    # A title is anyone's, and could hold orders for the terminal
    return "\n".join("".join(letter if letter.isprintable() else " " for letter in line) for line in lines)


def main() -> int:
    from ant_farm.__main__ import HOME, Api  # what the window needs is loaded only by the command

    parser = argparse.ArgumentParser(prog="python -m ant_farm.triage", description="Say where each open issue stands.")
    parser.add_argument("--config", type=Path, default=HOME / "config.local.json", metavar="FILE")
    parser.add_argument("--project", metavar="NAME", help="only this project, its issues one by one")
    parser.add_argument("--json", action="store_true", help="print all of it for an agent")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # a title can have any letter
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    api = Api(args.config.resolve())
    if api._problem:
        print(api._problem, file=sys.stderr)
        return 1
    projects = [project for project in api._projects if args.project in (None, project.config["name"])]
    if not projects:
        print(f"The config has no project {args.project or 'at all'}", file=sys.stderr)
        return 1
    found = [triage(project, datetime.now().astimezone()) for project in projects]
    if args.json:
        print(json.dumps({"projects": found}, indent=2, default=datetime.isoformat))
    else:
        print("\n\n".join(table(one, each=args.project is not None) for one in found))
    return 0


if __name__ == "__main__":
    sys.exit(main())
