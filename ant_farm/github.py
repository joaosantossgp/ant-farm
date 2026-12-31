"""A look at a project's GitHub, which changes nothing: `fetch` for the board, `opened` and `finished` for the whole list, `text`, `look` and `change` for
one task, `filed` for the one that a step of a research became. What does change something there is in `ant_farm/acts.py`, through `run`."""
from __future__ import annotations

import contextlib
import hashlib
import json
import re
import subprocess
from collections.abc import Iterable, Iterator
from datetime import datetime, timedelta
from pathlib import Path

from ant_farm import asking, failures

LIMIT = 100  # what one page of the query holds
LIST_S = 60  # for each of the two lists; each page of 100 takes 0.5 to 0.8 s
DONE_DAYS = 30
OURS = "<!-- ant-farm:"  # how each comment that this window writes begins
CALL_S = 20  # for each call. The three of a board together take 2 to 3 s; the rest is for a slow network and many pages
ASKED = 300  # issues and pull requests in one question: each takes up to some 85 characters, and Windows refuses a command over 32,767

_QUERY = """query($owner: String!, $name: String!, $waits: [String!], $ready: [String!], $goal: [String!]) {
  repository(owner: $owner, name: $name) {
    defaultBranchRef { name target { oid } }
    waiting: issues(first: 100, states: OPEN, labels: $waits, orderBy: {field: CREATED_AT, direction: ASC}) {
      totalCount
      nodes { ...facts comments(last: 20) { nodes { createdAt lastEditedAt body authorAssociation author { login } } }
              timelineItems(last: 20, itemTypes: [LABELED_EVENT]) { nodes { ... on LabeledEvent { createdAt label { name } } } } }
    }
    ready: issues(first: 100, states: OPEN, labels: $ready, orderBy: {field: CREATED_AT, direction: ASC}) {
      totalCount
      nodes { ...facts }
    }
    opened: issues(first: 100, states: OPEN, orderBy: {field: CREATED_AT, direction: ASC}) {
      totalCount
      nodes { ...facts updatedAt subIssuesSummary { total } milestone { number state } }
    }
    milestones(first: 100, states: [OPEN], orderBy: {field: NUMBER, direction: ASC}) {
      totalCount
      nodes {
        number title description
        open: issues(states: OPEN) { totalCount }
        done: issues(first: 100, states: CLOSED, orderBy: {field: UPDATED_AT, direction: DESC}) {
          totalCount
          nodes { number stateReason closedAt subIssuesSummary { total } }
        }
        goals: issues(first: 100, states: CLOSED, labels: $goal, orderBy: {field: UPDATED_AT, direction: DESC}) { nodes { number } }
      }
    }
    open: pullRequests(first: 100, states: OPEN) {
      totalCount
      nodes { number isCrossRepository headRefOid closingIssuesReferences(first: 20) { nodes { number } } }
    }
    refs(refPrefix: "refs/heads/", first: 100) { totalCount nodes { name } }
    releases(first: 10, orderBy: {field: CREATED_AT, direction: DESC}) {
      nodes { tagName isDraft isPrerelease publishedAt tagCommit { oid } }
    }
    %s
  }
}
"""
_FACTS = """fragment facts on Issue {
  number title state body labels(first: 50) { nodes { name } } blockedBy(first: 20) { nodes { number state } }
}"""
_PULL = "fragment pull on PullRequest { number state mergedAt baseRefName headRefOid mergeCommit { oid } }"
_CLOSES = "fragment closes on PullRequest { closingIssuesReferences(first: 10) { nodes { number body } } }"
_MORE = "query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { %s } }"  # what did not fit in `_QUERY`
_COMMENTED = "comments(last: 20) { nodes { createdAt lastEditedAt body authorAssociation author { login } } }"
_LABELLED = "timelineItems(last: 20, itemTypes: [LABELED_EVENT]) { nodes { ... on LabeledEvent { createdAt label { name } } } }"
_TASK = """query($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) { nameWithOwner issue(number: %d) { ...facts """ + f"{_LABELLED} {_COMMENTED}" + """
    closers: closedByPullRequestsReferences(first: 50, includeClosedPrs: true) { nodes { state repository { nameWithOwner } } } } %s }
}
"""
_PR = "pr: pullRequest(number: %d) { title state isCrossRepository headRefOid commits(last: 1) { nodes { commit { oid statusCheckRollup { state } } } } }"
_CHECKS = {None: "none", "SUCCESS": "green", "FAILURE": "failed", "ERROR": "failed"}  # any other: pending
_CHANGE = """query($owner: String!, $name: String!, $pr: Int!, $commit: GitObjectID!, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    pr: pullRequest(number: $pr) { headRefOid files(first: 100, after: $endCursor) { pageInfo { hasNextPage endCursor } nodes { path additions deletions } } }
    commit: object(oid: $commit) { ... on Commit { statusCheckRollup { state contexts(first: 100) {
      totalCount nodes { ... on CheckRun { name conclusion startedAt checkSuite { app { databaseId } workflowRun { event workflow { databaseId } } } }
                         ... on StatusContext { name: context state } } } } } }
  }
}"""
# How one check ended. Any other is pending here too, and so is one with no end yet.
_ONE = _CHECKS | {None: "pending", "NEUTRAL": "skipped", "SKIPPED": "skipped"} | dict.fromkeys(("TIMED_OUT", "CANCELLED", "ACTION_REQUIRED", "STARTUP_FAILURE"), "failed")

SECTIONS = ("Files it touches", "Files and areas")  # what the section of an issue that names its files is called, without `file_sections` in the config
_TITLE = re.compile(r"#+\s+(.*)")
FENCE = re.compile(r" {0,3}(`{3,}+(?!.*`)|~{3,})")  # what opens a block of code
# A comment, which GitHub does not show: to the end when nothing closes it, but only from the start of a line. In a line, it ends in its paragraph.
# The group is what nothing closes in a line: it stays, and is taken whole, because to try again from each opening in it takes many seconds.
HIDDEN = re.compile(r"^ {0,3}<!--.*?(?:-->|\Z)|<!--(?:(?!\n\s*\n).)*?-->|(<!--(?:(?!\n\s*\n|\n {0,3}<!--).)*)", re.DOTALL | re.MULTILINE)
_NAME = re.compile(r"`([^`\n]+)`|((?<![\w.@-])[\w.@-]*[\\/][\w.@\\/*-]*)")  # without what may not be before, a long word takes minutes
NAMES = 100  # shortcut: the files read of one issue; more when a task really names so many
WRITERS = {"OWNER", "MEMBER", "COLLABORATOR"}  # anyone else can write a comment on a public repository, and nothing more
_MERGED = "merged: pullRequests(first: 100, states: MERGED, orderBy: {field: UPDATED_AT, direction: DESC}) { nodes { number title mergedAt headRefOid } }"


def run(command: list[str], timeout: float = CALL_S, said: str | bytes | None = None, raw: bool = False, **place) -> str | bytes:
    """What the command says to `said`, its input. `raw`: both are bytes. `place`: its `cwd` and `env`, if not ours. At the limit it is ended with all it started.
    `subprocess.run` ends only the command, and then waits without a limit for whoever else holds its output."""
    child = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE, stdin=subprocess.DEVNULL if said is None else subprocess.PIPE,
                             encoding=None if raw else "utf-8", errors=None if raw else "replace", creationflags=subprocess.CREATE_NO_WINDOW, **place)
    try:
        answer, wrong = child.communicate(said, timeout=timeout)
    except subprocess.TimeoutExpired:
        # One whose parent is gone already is not found by this. It is left to end by itself, and nothing waits for it.
        with contextlib.suppress(OSError, subprocess.TimeoutExpired):
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(child.pid)], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                           stderr=subprocess.DEVNULL, timeout=5, creationflags=subprocess.CREATE_NO_WINDOW)
        child.kill()
        raise RuntimeError(f"{command[0]} timed out after {timeout:g} s") from None
    if child.returncode:
        wrong = wrong.decode("utf-8", errors="replace") if raw else wrong
        raise RuntimeError(f"{command[0]} exited with {child.returncode}: {wrong.strip()[:500]}")
    return answer


@contextlib.contextmanager
def git_in(root: str) -> Iterator[None]:
    """Around a git that reads the project at `root`: that there is no such folder, or no git in it, is told to the person as `Foreseen`."""
    try:
        yield
    except RuntimeError as exc:
        if not Path(root).is_dir():
            raise failures.Foreseen("The folder of the project does not exist") from exc
        if "not a git repository" in str(exc):
            raise failures.Foreseen("The folder of the project is not a git repository") from exc
        raise


def fetch(project: dict, issues: set[int], prs: set[int], held: set[int] = frozenset(), unnamed: dict[int, int] = {}) -> dict:
    """What GitHub knows of the project now, with the state of these issues and pull requests, and what those that are `held` for the
    person say. `unnamed`: of some of the pull requests, the issue whose name is asked for too. Raises when a call fails."""
    at = datetime.now().astimezone()
    asked = [f"i{number}: issue(number: {number}) {{ ...facts }}" for number in sorted(issues)] + [
        f"p{number}: pullRequest(number: {number}) {{ ...pull{' ...closes' if number in unnamed else ''}{' title body isCrossRepository' if number in held else ''} }}"
        for number in sorted(prs)] + ([] if project.get("records") else [_MERGED])  # with a driver, its ledger says it
    labels, raw = project["labels"], {}
    for start in range(0, len(asked) or 1, ASKED):
        query = (_MORE if start else _QUERY) % " ".join(asked[start:start + ASKED])
        # GitHub refuses a question with a fragment or a variable that it does not use.
        query += "".join(text for name, text in (("...facts", _FACTS), ("...pull", _PULL), ("...closes", _CLOSES)) if name in query)
        chosen = [] if start else ["-f", f"waits[]={labels['waits']}", "-f", f"ready[]={labels['ready']}", "-f", f"goal[]={labels['goal']}"]
        raw |= json.loads(run(["gh", "api", "graphql", "-f", f"query={query}", *_names(project), *chosen]))["data"]["repository"]
    base = raw["defaultBranchRef"]["name"]
    release = next((found for found in raw["releases"]["nodes"] if not found["isDraft"] and found["tagCommit"]), None)
    unreleased = None if release is None else set(run([
        "gh", "api", "--paginate", f"repos/{project['repo']}/compare/{release['tagName']}...{base}?per_page=100",
        "--jq", ".commits[].sha"]).split())
    with git_in(project["root"]):
        local = run(["git", "-C", project["root"], "for-each-ref", "--format=%(refname:short)", "refs/heads"]).split()
    task = lambda node: _issue(node) | {"names": named(node["body"], project.get("file_sections", SECTIONS))}
    ours = [pr for pr in raw["open"]["nodes"] if not pr["isCrossRepository"]]  # a fork could block any task
    return {
        "at": at, "base": base, "head": raw["defaultBranchRef"]["target"]["oid"], "unreleased": unreleased,
        "release": release and {"tag": release["tagName"], "pre": release["isPrerelease"]},
        "waiting": [task(node) | {"since": _labelled(node, labels["waits"]), "body": node["body"]} | _comments(node, _labelled(node, labels["waits"]))
                    for node in raw["waiting"]["nodes"]],
        "ready": [task(node) for node in raw["ready"]["nodes"]],
        "opened": [task(node) | {"updated": datetime.fromisoformat(node["updatedAt"]).astimezone(), "parent": _parent(node),
                                 "milestone": node["milestone"]["number"] if node["milestone"] and node["milestone"]["state"] == "OPEN" else None}
                   for node in raw["opened"]["nodes"]],
        "milestones": [_milestone(node) for node in sorted(raw["milestones"]["nodes"], key=lambda item: item["number"])],
        "issues": {number: task(raw[f"i{number}"]) for number in issues},
        "prs": {number: _pr(raw[f"p{number}"], number in held) for number in prs},
        "names": {issue: next((called(node["body"])[0] for node in raw[f"p{pr}"]["closingIssuesReferences"]["nodes"] if node["number"] == issue), None)
                  for pr, issue in unnamed.items()}
        | {node["number"]: called(node["body"])[0] for node in (*raw["waiting"]["nodes"], *raw["ready"]["nodes"], *raw["opened"]["nodes"], *(raw[f"i{number}"] for number in issues))},
        "merged": [] if project.get("records") else [
            {"issue": pr["number"], "title": pr["title"], "pr": pr["number"], "head": pr["headRefOid"], "at": datetime.fromisoformat(pr["mergedAt"]).astimezone()}
            for pr in raw["merged"]["nodes"]],
        "closing": {closed["number"]: pr["number"] for pr in ours for closed in pr["closingIssuesReferences"]["nodes"]},
        "heads": {closed["number"]: pr["headRefOid"] for pr in ours for closed in pr["closingIssuesReferences"]["nodes"]},
        "branches": {int(found[1]): name for name in (*(ref["name"] for ref in raw["refs"]["nodes"]), *local)
                     if (found := re.match(r"[a-z]+/(\d+)-", name))},
        "cut": [what for what in ("waiting", "ready", "open", "refs") if raw[what]["totalCount"] > LIMIT],
        "fronts_cut": [what for what in ("opened", "milestones") if raw[what]["totalCount"] > LIMIT],  # apart: only the fronts need these whole
    }


def named(text: str, titles: Iterable[str] = SECTIONS) -> list[str]:
    """The files and folders that an issue says it touches: in the section with one of the `titles`, what is between backticks, or has a slash."""
    wanted, found, inside = {title.casefold() for title in titles}, [], False
    for line in text.splitlines():
        if title := _TITLE.match(line):
            inside = title[1].rstrip(" \t#:").casefold() in wanted
        elif inside:
            found += [(one[1] or one[2]).replace("\\", "/").partition("*")[0].strip().rstrip(".").removeprefix("./") for one in _NAME.finditer(line)]
    return [name for name in dict.fromkeys(found) if re.search(r"\w", name) and re.search(r"[/.]", name)][:NAMES]


def called(text: str) -> tuple[str | None, str | None]:
    """The name and the sentence for the person that an issue has in its section "Em português". None: it does not say it."""
    found, inside, fence = [], False, None
    for line in HIDDEN.sub(r"\1", text).splitlines():
        words = line.strip()
        if fence:
            if words.startswith(fence) and not words.strip(fence[0]):
                fence = None
        elif opened := FENCE.match(line):
            fence = opened[1]
        elif title := _TITLE.match(line):
            if inside:
                break
            inside = title[1].rstrip(" \t#:").casefold() == "em português"
        elif inside and words.strip("_") not in ("", "No response"):  # what a form of GitHub writes for an empty field
            found.append(words)
    return (*found, None, None)[:2]


_LIST = """query($owner: String!, $name: String!, $since: DateTime, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    list: issues(first: 100, after: $endCursor, states: %s, filterBy: {since: $since}, orderBy: {field: CREATED_AT, direction: DESC}) {
      pageInfo { hasNextPage endCursor }
      nodes { number title body state createdAt closedAt stateReason labels(first: 50) { nodes { name } }
              blockedBy(first: 20) { nodes { number state } } subIssuesSummary { total } }
    }
  }
}"""


_BODIES = """query($owner: String!, $name: String!, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    list: issues(first: 100, after: $endCursor) { pageInfo { hasNextPage endCursor } nodes { number body authorAssociation } }
  }
}"""


def _pages(project: dict, query: str, *more: str) -> list[dict]:
    said = run(["gh", "api", "graphql", "--paginate", "--slurp", "-f", f"query={query}", *_names(project), *more], LIST_S)
    return [node for page in json.loads(said) for node in page["data"]["repository"]["list"]["nodes"]]


def opened(project: dict) -> list[dict]:
    """Every open issue, the newest first. Raises when the call fails."""
    return [_issue(node) | {"name": called(node["body"])[0], "at":datetime.fromisoformat(node["createdAt"]).astimezone(), "parent": _parent(node)}
            for node in _pages(project, _LIST % "OPEN")]


def finished(project: dict) -> list[dict]:
    """The issues that got ready in the last days, the last first. Raises when the call fails."""
    since = datetime.now().astimezone() - timedelta(days=DONE_DAYS)
    closed = [_issue(node) | {"name": called(node["body"])[0], "at":datetime.fromisoformat(node["closedAt"]).astimezone()}
              for node in _pages(project, _LIST % "CLOSED", "-f", f"since={since.isoformat()}") if node["stateReason"] == "COMPLETED" and not _parent(node)]
    return sorted((issue for issue in closed if issue["at"] >= since), key=lambda issue: issue["at"], reverse=True)


def filed(project: dict, mark: str) -> int | None:
    """The issue, open or closed, with this mark in its text, by somebody of the repository. Raises when the call fails. It reads them all:
    the search of GitHub learns of a new one only later, and does not say so."""
    return next((node["number"] for node in _pages(project, _BODIES) if mark in node["body"] and node["authorAssociation"] in WRITERS), None)


_TEXT = """query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    task: issueOrPullRequest(number: $number) { ... on Issue { %s } ... on PullRequest { %s } }
  }
}""" % (("body authorAssociation author { login } comments(last: 30) { totalCount nodes { createdAt body authorAssociation author { login } } }",) * 2)


def text(project: dict, number: int) -> dict:
    """What a task says and who opened it, and its last comments, the newest last. `more`: how many older ones there are. `outside`: by
    somebody who cannot write in the repository. In a project without a driver what got ready is a pull request, and its number is of that."""
    issue = json.loads(run(["gh", "api", "graphql", "-f", f"query={_TEXT}", *_names(project), "-F", f"number={int(number)}"])
                       )["data"]["repository"]["task"]
    said, by = issue["comments"]["nodes"], lambda node: {"by": (node["author"] or {}).get("login"), "outside": node["authorAssociation"] not in WRITERS}
    return by(issue) | {"body": issue["body"], "more": issue["comments"]["totalCount"] - len(said),
            "comments": [by(node) | {"at": datetime.fromisoformat(node["createdAt"]).astimezone().isoformat(),
                          "text": node["body"]} for node in said]}


def _names(project: dict) -> list[str]:
    owner, _, name = project["repo"].partition("/")
    return ["-f", f"owner={owner}", "-f", f"name={name}"]


def _parent(node: dict) -> bool:
    return node["subIssuesSummary"]["total"] > 0


def look(project: dict, issue: int, pr: int | None = None) -> dict:
    """One task as it is on GitHub now, and a pull request. `fork`: it comes from another repository, which is anyone's. `merged`: the
    task is closed, and a pull request of the project that closes it was merged. Raises when either is not there."""
    raw = json.loads(run(["gh", "api", "graphql", "-f", f"query={_TASK % (issue, _PR % pr if pr else '')}{_FACTS}", *_names(project)]))["data"]["repository"]
    since = _labelled(raw["issue"], project["labels"]["waits"])
    found = _issue(raw["issue"]) | {"since": since, "version": _comments(raw["issue"], since)["version"], "pr": None}
    found["merged"] = not found["open"] and any(
        (one["state"], one["repository"]["nameWithOwner"]) == ("MERGED", raw["nameWithOwner"]) for one in raw["issue"]["closers"]["nodes"])
    if pr:
        last = raw["pr"]["commits"]["nodes"][0]["commit"]
        checks = _CHECKS.get(last["statusCheckRollup"] and last["statusCheckRollup"]["state"], "pending")
        found["pr"] = {"title": raw["pr"]["title"], "state": raw["pr"]["state"], "fork": raw["pr"]["isCrossRepository"], "commit": raw["pr"]["headRefOid"],
                       "checks": checks if last["oid"] == raw["pr"]["headRefOid"] else "pending"}
    return found


def change(project: dict, pr: int, commit: str) -> dict:
    """`lines`: how many the pull request changed in each file; None: its last commit is not `commit` any more. `checks`: the newest run
    of each one of `commit`, empty when nobody recorded any. Raises when the call fails."""
    said = run(["gh", "api", "graphql", "--paginate", "--slurp", "-f", f"query={_CHANGE}", *_names(project), "-F", f"pr={int(pr)}", "-f", f"commit={commit}"])
    pages = [page["data"]["repository"] for page in json.loads(said)]
    rollup = pages[0]["commit"]["statusCheckRollup"]
    ended = rollup["contexts"]["nodes"] if rollup else []
    # A run that a newer one replaced may still be there. Two workflows can have a check of the same name, and one with no start yet is the newest.
    newest = {(node["name"], str(node.get("checkSuite"))): node for node in sorted(ended, key=lambda node: node.get("startedAt") or "9")}
    checks = [{"name": node["name"], "state": _ONE.get(node["conclusion"] if "conclusion" in node else node["state"], "pending")} for node in newest.values()]
    if rollup and (more := rollup["contexts"]["totalCount"] - len(ended)):
        # shortcut: past the first 100 they are one, in the state that GitHub gives to all; read the other pages when a project has so many
        checks.append({"name": f"+{more}", "state": _ONE.get(rollup["state"], "pending")})
    same = all(page["pr"]["headRefOid"] == commit for page in pages)
    return {"lines": {node["path"]: node["additions"] + node["deletions"] for page in pages for node in page["pr"]["files"]["nodes"]} if same else None,
            "checks": checks}


def _pr(node: dict, held: bool) -> dict:
    commit = node["mergeCommit"]
    found = {key: node[key] for key in ("number", "state", "mergedAt", "baseRefName", "headRefOid")} | {
        "mergeCommit": None if commit is None else {"oid": commit["oid"]}}
    return found | {key: node[key] for key in ("title", "body", "isCrossRepository")} if held else found


def _issue(node: dict) -> dict:
    return {"issue": node["number"], "title": node["title"], "open": node["state"] == "OPEN",
            "labels": [label["name"] for label in node["labels"]["nodes"]],
            "blocked": [other["number"] for other in node["blockedBy"]["nodes"] if other["state"] == "OPEN"]}


def _milestone(node: dict) -> dict:
    name, sentence = called(node["description"] or "")
    goals = {issue["number"] for issue in node["goals"]["nodes"]}
    done = [{"at": datetime.fromisoformat(issue["closedAt"]).astimezone()} for issue in node["done"]["nodes"]
            if issue["stateReason"] in ("COMPLETED", None) and not _parent(issue) and issue["number"] not in goals]
    return {"number": node["number"], "title": node["title"], "name": name, "sentence": sentence,
            "open_count": node["open"]["totalCount"], "done": done, "cut": node["done"]["totalCount"] > LIMIT}


def _labelled(node: dict, label: str) -> datetime | None:
    found = [event["createdAt"] for event in node["timelineItems"]["nodes"]
             if event and event.get("label") and event["label"]["name"] == label]
    return datetime.fromisoformat(found[-1]).astimezone() if found else None


def _comments(node: dict, since: datetime | None = None) -> dict:
    """The last comment by somebody of the repository, but the answers of this window, which ask nothing, and who wrote a newer one from outside, if anyone did: its text is not what
    the task asks. `explained`: when the person asked after it for a better request, which is no question and hides none. `version`: the mark
    of its text, for an answer to say which one it is for. `since`: when the label that waits came. One that was answered before that asks nothing.
    An edit brings a comment forward only after such an answer: until then the newest one written is what the task asks."""
    def written(found: dict) -> datetime:
        return datetime.fromisoformat(found["createdAt"]).astimezone()

    def edited(found: dict) -> datetime:
        return datetime.fromisoformat(found["lastEditedAt"] or found["createdAt"]).astimezone()

    def short(found: dict, at: datetime) -> dict:
        return {"at": at, "by": found["author"] and found["author"]["login"]}

    newest = node["comments"]["nodes"][::-1]
    inside = [found for found in newest if found["authorAssociation"] in WRITERS]
    asks = [found for found in inside if not found["body"].startswith(OURS)]
    ours = asks[0] if asks else None
    answers = [written(found) for found in inside[:inside.index(ours)] if asking.EXPLAIN not in found["body"]] if ours else []
    if answers:
        before = [at for at in answers if since and at < since]
        again = [found for found in asks if edited(found) > max(before or answers)]
        ours = max(again, key=edited) if again else None if before else ours  # None: the label came back, and nobody wrote what it asks now
    last = newest[0] if newest and (not ours or written(newest[0]) > edited(ours)) else None
    explains = inside[0] if inside and (not ours or written(inside[0]) > edited(ours)) else None
    return {"comment": ours and short(ours, edited(ours)) | {"text": ours["body"]},
            "version": ours and hashlib.sha256(ours["body"].encode()).hexdigest()[:16],
            "explained": written(explains) if explains and explains["body"].startswith(OURS) and asking.EXPLAIN in explains["body"] else None,
            "outsider": short(last, written(last)) if last and last["authorAssociation"] not in WRITERS else None}
