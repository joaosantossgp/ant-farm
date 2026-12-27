"""One read-only look at a project's GitHub: two calls of `gh` and one of `git`."""
from __future__ import annotations

import contextlib
import json
import re
import subprocess
from datetime import datetime

LIMIT = 100  # what one page of the query holds
CALL_S = 20  # for each of the three calls. All three together take 2 to 3 s; the rest is for a slow network and many pages

_QUERY = """query($owner: String!, $name: String!, $waits: [String!], $ready: [String!]) {
  repository(owner: $owner, name: $name) {
    defaultBranchRef { name }
    waiting: issues(first: 100, states: OPEN, labels: $waits, orderBy: {field: CREATED_AT, direction: ASC}) {
      totalCount
      nodes { ...facts bodyText comments(last: 1) { nodes { createdAt bodyText } }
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


def run(command: list[str], timeout: float = CALL_S) -> str:
    """What the command says. At the limit it is ended with all it started. `subprocess.run` ends only the command, and
    then waits without a limit for whoever else holds its output."""
    child = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE, stdin=subprocess.DEVNULL,
                             encoding="utf-8", errors="replace", creationflags=subprocess.CREATE_NO_WINDOW)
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
    owner, _, name = project["repo"].partition("/")
    asked = [f"i{number}: issue(number: {number}) {{ ...facts }}" for number in sorted(issues)] + [
        f"p{number}: pullRequest(number: {number}) {{ number state mergedAt baseRefName mergeCommit {{ oid }} }}"
        for number in sorted(prs)] + ([] if project.get("records") else [_MERGED])  # with a driver, its ledger says it
    labels = project["labels"]
    raw = json.loads(run(["gh", "api", "graphql", "-f", f"query={_QUERY % ' '.join(asked)}", "-f", f"owner={owner}",
                          "-f", f"name={name}", "-f", f"waits[]={labels['waits']}", "-f",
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
        "waiting": [_issue(node) | {"since": _labelled(node, labels["waits"]), "body": node["bodyText"][:600],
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
    return {"at": datetime.fromisoformat(last[0]["createdAt"]).astimezone(), "text": last[0]["bodyText"][:600]} \
        if last else None
