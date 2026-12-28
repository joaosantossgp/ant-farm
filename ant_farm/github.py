"""A look at a project's GitHub, which changes nothing: two calls of `gh` and one of `git`, or `look` at one task. What does
change something there is in `ant_farm/acts.py`, through `run`."""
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
      nodes { ...facts body comments(last: 20) { nodes { createdAt body authorAssociation author { login } } }
              timelineItems(last: 20, itemTypes: [LABELED_EVENT]) { nodes { ... on LabeledEvent { createdAt label { name } } } } }
    }
    ready: issues(first: 100, states: OPEN, labels: $ready, orderBy: {field: CREATED_AT, direction: ASC}) {
      totalCount
      nodes { ...facts }
    }
    open: pullRequests(first: 100, states: OPEN) {
      totalCount
      nodes { number isCrossRepository closingIssuesReferences(first: 20) { nodes { number } } }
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
  number title state labels(first: 50) { nodes { name } } blockedBy(first: 20) { nodes { number state } }
}"""
_LABELLED = "timelineItems(last: 20, itemTypes: [LABELED_EVENT]) { nodes { ... on LabeledEvent { createdAt label { name } } } }"
_TASK = """query($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) { issue(number: %d) { ...facts """ + _LABELLED + """ } %s }
}
"""
_PR = "pr: pullRequest(number: %d) { title state isCrossRepository headRefOid commits(last: 1) { nodes { commit { oid statusCheckRollup { state } } } } }"
_CHECKS = {None: "none", "SUCCESS": "green", "FAILURE": "failed", "ERROR": "failed"}  # any other: pending

WRITERS = {"OWNER", "MEMBER", "COLLABORATOR"}  # anyone else can write a comment on a public repository, and nothing more
_MERGED = "merged: pullRequests(first: 100, states: MERGED, orderBy: {field: UPDATED_AT, direction: DESC}) { nodes { number title mergedAt } }"


def run(command: list[str], timeout: float = CALL_S, said: str | None = None) -> str:
    """What the command says to `said`, its input. At the limit it is ended with all it started. `subprocess.run` ends only the command, and
    then waits without a limit for whoever else holds its output."""
    child = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE, stdin=subprocess.DEVNULL if said is None else subprocess.PIPE,
                             encoding="utf-8", errors="replace", creationflags=subprocess.CREATE_NO_WINDOW)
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
        raise RuntimeError(f"{command[0]} exited with {child.returncode}: {wrong.strip()[:500]}")
    return answer


def fetch(project: dict, issues: set[int], prs: set[int]) -> dict:
    """What GitHub knows of the project now, with the state of these issues and pull requests. Raises when a call
    fails."""
    at = datetime.now().astimezone()
    owner, _, name = project["repo"].partition("/")
    asked = [f"i{number}: issue(number: {number}) {{ ...facts }}" for number in sorted(issues)] + [
        f"p{number}: pullRequest(number: {number}) {{ number state mergedAt baseRefName headRefOid mergeCommit {{ oid }} }}"
        for number in sorted(prs)] + ([] if project.get("records") else [_MERGED])  # with a driver, its ledger says it
    labels = project["labels"]
    raw = json.loads(run(["gh", "api", "graphql", "-f", f"query={_QUERY % ' '.join(asked)}{_FACTS}", "-f", f"owner={owner}",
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
        "waiting": [_issue(node) | {"since": _labelled(node, labels["waits"]), "body": node["body"]} | _comments(node)
                    for node in raw["waiting"]["nodes"]],
        "ready": [_issue(node) for node in raw["ready"]["nodes"]],
        "issues": {number: _issue(raw[f"i{number}"]) for number in issues},
        "prs": {number: raw[f"p{number}"] for number in prs},
        "merged": [{"issue": pr["number"], "title": pr["title"], "pr": pr["number"], "at": datetime.fromisoformat(pr["mergedAt"]).astimezone()}
                   for pr in raw.get("merged", {"nodes": []})["nodes"]],
        "closing": {closed["number"]: pr["number"] for pr in raw["open"]["nodes"] if not pr["isCrossRepository"]  # a fork could block any task
                    for closed in pr["closingIssuesReferences"]["nodes"]},
        "branches": {int(found[1]): name for name in (*(ref["name"] for ref in raw["refs"]["nodes"]), *local)
                     if (found := re.match(r"[a-z]+/(\d+)-", name))},
        "cut": [what for what in ("waiting", "ready", "open", "refs") if raw[what]["totalCount"] > LIMIT],
    }


def look(project: dict, issue: int, pr: int | None = None) -> dict:
    """One task as it is on GitHub now, and a pull request. `fork`: it comes from another repository, which is anyone's. Raises when either
    is not there."""
    owner, _, name = project["repo"].partition("/")
    raw = json.loads(run(["gh", "api", "graphql", "-f", f"query={_TASK % (issue, _PR % pr if pr else '')}{_FACTS}", "-f", f"owner={owner}",
                          "-f", f"name={name}"]))["data"]["repository"]
    found = _issue(raw["issue"]) | {"since": _labelled(raw["issue"], project["labels"]["waits"]), "pr": None}
    if pr:
        last = raw["pr"]["commits"]["nodes"][0]["commit"]
        checks = _CHECKS.get(last["statusCheckRollup"] and last["statusCheckRollup"]["state"], "pending")
        found["pr"] = {"title": raw["pr"]["title"], "state": raw["pr"]["state"], "fork": raw["pr"]["isCrossRepository"], "commit": raw["pr"]["headRefOid"],
                       "checks": checks if last["oid"] == raw["pr"]["headRefOid"] else "pending"}
    return found


def _issue(node: dict) -> dict:
    return {"issue": node["number"], "title": node["title"], "open": node["state"] == "OPEN",
            "labels": [label["name"] for label in node["labels"]["nodes"]],
            "blocked": [other["number"] for other in node["blockedBy"]["nodes"] if other["state"] == "OPEN"]}


def _labelled(node: dict, label: str) -> datetime | None:
    found = [event["createdAt"] for event in node["timelineItems"]["nodes"]
             if event and event.get("label") and event["label"]["name"] == label]
    return datetime.fromisoformat(found[-1]).astimezone() if found else None


def _comments(node: dict) -> dict:
    """The last comment by somebody of the repository, and who wrote a newer one from outside, if anyone did: its text is not what
    the task asks."""
    def short(found: dict) -> dict:
        return {"at": datetime.fromisoformat(found["createdAt"]).astimezone(), "by": found["author"] and found["author"]["login"]}

    newest = node["comments"]["nodes"][::-1]
    ours = next((found for found in newest if found["authorAssociation"] in WRITERS), None)
    return {"comment": ours and short(ours) | {"text": ours["body"]},
            "outsider": short(newest[0]) if newest and newest[0] is not ours else None}
