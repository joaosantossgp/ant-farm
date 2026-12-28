"""Read-only looks at a project's GitHub: `fetch` for the board, `opened` and `finished` for the whole list, `text` for one task."""
from __future__ import annotations

import contextlib
import json
import re
import subprocess
from datetime import datetime, timedelta

LIMIT = 100  # what one page of the query holds
LIST_S = 60  # for each of the two lists; each page of 100 takes 0.5 to 0.8 s
DONE_DAYS = 30
CALL_S = 20  # for each of the three calls. All three together take 2 to 3 s; the rest is for a slow network and many pages

_QUERY = """query($owner: String!, $name: String!, $waits: [String!], $ready: [String!]) {
  repository(owner: $owner, name: $name) {
    defaultBranchRef { name }
    waiting: issues(first: 100, states: OPEN, labels: $waits, orderBy: {field: CREATED_AT, direction: ASC}) {
      totalCount
      nodes { ...facts body comments(last: 1) { nodes { createdAt body } }
              timelineItems(last: 20, itemTypes: [LABELED_EVENT]) { nodes { ... on LabeledEvent { createdAt label { name } } } } }
    }
    ready: issues(first: 100, states: OPEN, labels: $ready, orderBy: {field: CREATED_AT, direction: ASC}) {
      totalCount
      nodes { ...facts }
    }
    open: pullRequests(first: 100, states: OPEN) {
      totalCount
      nodes { number closingIssuesReferences(first: 20) { nodes { number } } }
    }
    refs(refPrefix: "refs/heads/", first: 100) { totalCount nodes { name } }
    releases(first: 10, orderBy: {field: CREATED_AT, direction: DESC}) {
      nodes { tagName isDraft isPrerelease publishedAt tagCommit { oid } }
    }
    %s
  }
}
fragment facts on Issue {
  number title state labels(first: 50) { nodes { name } } blockedBy(first: 20) { nodes { number state } }
}"""


_MERGED = "merged: pullRequests(first: 100, states: MERGED, orderBy: {field: UPDATED_AT, direction: DESC}) { nodes { number title mergedAt } }"


def run(command: list[str], timeout: float = CALL_S, **place) -> str:
    """What the command says. `place`: its `cwd` and `env`, if not ours. At the limit it is ended with all it started. `subprocess.run` ends only the command, and
    then waits without a limit for whoever else holds its output."""
    child = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE, stdin=subprocess.DEVNULL,
                             encoding="utf-8", errors="replace", creationflags=subprocess.CREATE_NO_WINDOW, **place)
    try:
        said, wrong = child.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        # One whose parent is gone already is not found by this. It is left to end by itself, and nothing waits for it.
        with contextlib.suppress(OSError, subprocess.TimeoutExpired):
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(child.pid)], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                           stderr=subprocess.DEVNULL, timeout=5, creationflags=subprocess.CREATE_NO_WINDOW)
        child.kill()
        raise RuntimeError(f"{command[0]} timed out after {timeout:g} s") from None
    if child.returncode:
        raise RuntimeError(f"{command[0]} exited with {child.returncode}: {wrong.strip()[:500]}")
    return said


def fetch(project: dict, issues: set[int], prs: set[int]) -> dict:
    """What GitHub knows of the project now, with the state of these issues and pull requests. Raises when a call
    fails."""
    at = datetime.now().astimezone()
    asked = [f"i{number}: issue(number: {number}) {{ ...facts }}" for number in sorted(issues)] + [
        f"p{number}: pullRequest(number: {number}) {{ number state mergedAt baseRefName mergeCommit {{ oid }} }}"
        for number in sorted(prs)] + ([] if project.get("records") else [_MERGED])  # with a driver, its ledger says it
    labels = project["labels"]
    raw = json.loads(run(["gh", "api", "graphql", "-f", f"query={_QUERY % ' '.join(asked)}", *_names(project),
                          "-f", f"waits[]={labels['waits']}", "-f",
                          f"ready[]={labels['ready']}"]))["data"]["repository"]
    base = raw["defaultBranchRef"]["name"]
    release = next((found for found in raw["releases"]["nodes"] if not found["isDraft"] and found["tagCommit"]), None)
    unreleased = None if release is None else set(run([
        "gh", "api", "--paginate", f"repos/{project['repo']}/compare/{release['tagName']}...{base}?per_page=100",
        "--jq", ".commits[].sha"]).split())
    local = run(["git", "-C", project["root"], "for-each-ref", "--format=%(refname:short)", "refs/heads"]).split()
    return {
        "at": at, "base": base, "unreleased": unreleased,
        "release": release and {"tag": release["tagName"], "pre": release["isPrerelease"]},
        "waiting": [_issue(node) | {"since": _labelled(node, labels["waits"]), "body": node["body"],
                                    "comment": _comment(node)} for node in raw["waiting"]["nodes"]],
        "ready": [_issue(node) for node in raw["ready"]["nodes"]],
        "issues": {number: _issue(raw[f"i{number}"]) for number in issues},
        "prs": {number: raw[f"p{number}"] for number in prs},
        "merged": [{"issue": pr["number"], "title": pr["title"], "pr": pr["number"], "at": datetime.fromisoformat(pr["mergedAt"]).astimezone()}
                   for pr in raw.get("merged", {"nodes": []})["nodes"]],
        "closing": {closed["number"]: pr["number"] for pr in raw["open"]["nodes"]
                    for closed in pr["closingIssuesReferences"]["nodes"]},
        "branches": {int(found[1]): name for name in (*(ref["name"] for ref in raw["refs"]["nodes"]), *local)
                     if (found := re.match(r"[a-z]+/(\d+)-", name))},
        "cut": [what for what in ("waiting", "ready", "open", "refs") if raw[what]["totalCount"] > LIMIT],
    }


_LIST = """query($owner: String!, $name: String!, $since: DateTime, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    list: issues(first: 100, after: $endCursor, states: %s, filterBy: {since: $since}, orderBy: {field: CREATED_AT, direction: DESC}) {
      pageInfo { hasNextPage endCursor }
      nodes { number title state createdAt closedAt stateReason labels(first: 50) { nodes { name } }
              blockedBy(first: 20) { nodes { number state } } subIssuesSummary { total } }
    }
  }
}"""


def _pages(project: dict, state: str, *more: str) -> list[dict]:
    said = run(["gh", "api", "graphql", "--paginate", "--slurp", "-f", f"query={_LIST % state}", *_names(project), *more], LIST_S)
    return [node for page in json.loads(said) for node in page["data"]["repository"]["list"]["nodes"]]


def opened(project: dict) -> list[dict]:
    """Every open issue, the newest first. Raises when the call fails."""
    return [_issue(node) | {"at": datetime.fromisoformat(node["createdAt"]).astimezone(), "parent": _parent(node)}
            for node in _pages(project, "OPEN")]


def finished(project: dict) -> list[dict]:
    """The issues that got ready in the last days, the last first. Raises when the call fails."""
    since = datetime.now().astimezone() - timedelta(days=DONE_DAYS)
    closed = [_issue(node) | {"at": datetime.fromisoformat(node["closedAt"]).astimezone()}
              for node in _pages(project, "CLOSED", "-f", f"since={since.isoformat()}") if node["stateReason"] == "COMPLETED" and not _parent(node)]
    return sorted((issue for issue in closed if issue["at"] >= since), key=lambda issue: issue["at"], reverse=True)


_TEXT = """query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    task: issueOrPullRequest(number: $number) { ... on Issue { %s } ... on PullRequest { %s } }
  }
}""" % (("body comments(last: 30) { totalCount nodes { createdAt body author { login } } }",) * 2)


def text(project: dict, number: int) -> dict:
    """What a task says, and its last comments, the newest last. `more`: how many older ones there are. In a project without a driver what
    got ready is a pull request, and its number is of that."""
    issue = json.loads(run(["gh", "api", "graphql", "-f", f"query={_TEXT}", *_names(project), "-F", f"number={int(number)}"])
                       )["data"]["repository"]["task"]
    said = issue["comments"]["nodes"]
    return {"body": issue["body"], "more": issue["comments"]["totalCount"] - len(said),
            "comments": [{"by": (node["author"] or {}).get("login"), "at": datetime.fromisoformat(node["createdAt"]).astimezone().isoformat(),
                          "text": node["body"]} for node in said]}


def _names(project: dict) -> list[str]:
    owner, _, name = project["repo"].partition("/")
    return ["-f", f"owner={owner}", "-f", f"name={name}"]


def _parent(node: dict) -> bool:
    return node["subIssuesSummary"]["total"] > 0


def _issue(node: dict) -> dict:
    return {"issue": node["number"], "title": node["title"], "open": node["state"] == "OPEN",
            "labels": [label["name"] for label in node["labels"]["nodes"]],
            "blocked": [other["number"] for other in node["blockedBy"]["nodes"] if other["state"] == "OPEN"]}


def _labelled(node: dict, label: str) -> datetime | None:
    found = [event["createdAt"] for event in node["timelineItems"]["nodes"]
             if event and event.get("label") and event["label"]["name"] == label]
    return datetime.fromisoformat(found[-1]).astimezone() if found else None


def _comment(node: dict) -> dict | None:
    last = node["comments"]["nodes"]
    return {"at": datetime.fromisoformat(last[0]["createdAt"]).astimezone(), "text": last[0]["body"]} \
        if last else None
