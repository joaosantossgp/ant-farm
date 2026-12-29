"""What a project lacks of the standard in docs/driver.md, for `python -m ant_farm --check-projects`. It changes nothing."""
from __future__ import annotations

import json
from pathlib import Path

from ant_farm import github, records
from ant_farm.board import Project


def missing(project: Project) -> list[str]:
    """One line for each thing, in plain words. Empty: it follows the standard."""
    config, found = project.config, []
    if not Path(config["root"]).is_dir():
        return [f"its folder is not on this computer: {config['root']}"]
    found += _on_github(config) + _parts(project)
    if project.folder is None:
        return [*found, "it has no driver: the config has no records, so the window shows only its GitHub"]
    if "driver" not in config:
        found.append("the config does not say how to open its driver, so nothing can be started from the window")
    elif not Path(config["driver"][0]).is_file():
        found.append(f"the program of its driver does not exist: {config['driver'][0]}")
    if "queue" in config and not Path(config["queue"][0]).is_file():
        found.append(f"the program of its queue does not exist: {config['queue'][0]}")
    if "publishes" not in config:
        found.append("the config has no words for what a merge publishes, so the dialog that lets work in says that nobody knows")
    try:
        github.run(["git", "-C", config["root"], "check-ignore", "-q", str(project.folder / "ledger.jsonl")])
    except (RuntimeError, OSError):
        found.append(f"git does not ignore its records, and they hold private texts: {config['records']}")
    if not project.folder.is_dir():
        return [*found, "its driver has never run: there are no records yet"]
    return found + _records(project)


def _on_github(config: dict) -> list[str]:
    try:
        names = {label["name"] for label in json.loads(github.run(
            ["gh", "label", "list", "--repo", config["repo"], "--limit", "500", "--json", "name"]))}
    except (RuntimeError, OSError):
        return [f"its GitHub cannot be read, so its labels were not looked at: {config['repo']}"]
    labels = config["labels"]
    return [f"GitHub has no label {labels[key]}, which the config calls {key}" for key in ("waits", "ready", "goal", *({"new"} & labels.keys())) if labels[key] not in names] + [
        f"GitHub has no label that begins with {labels[key]}, which the config calls {key}"
        for key in ("exactly_one", "priority") if not any(name.startswith(labels[key]) for name in names)]


def _parts(project: Project) -> list[str]:
    """The paths of the parts of the config that are of no file."""
    if "parts" not in project.config:
        return []
    try:
        tree = project.parts.files()
    except (RuntimeError, OSError) as exc:
        return [f"its git cannot be read, so the paths of its parts were not looked at: {exc}"]
    return [f"no file of today begins with {path}, a path of the part {part['name']}" for part in project.config["parts"]
            for path in part["paths"] if not any(f"{name}/".startswith(path) for name in tree)]


def _records(project: Project) -> list[str]:
    found, version = [], records.version(project.folder)
    if version is None:
        found.append("its driver does not say which version of the standard it follows: 1 is assumed")
    elif version != records.VERSION:
        found.append(f"its driver follows version {version} of the standard, and this window {records.VERSION}: it can be seen, not asked for anything")
    if records.read_automatic(project.folder)["broken"]:
        found.append("its commands/automatic.json cannot be read, so its queue counts as off")
    if records.read_queue(project.folder)["state"] == "unreadable":
        found.append("its queue.json cannot be read, so nobody knows whether its queue works, and it cannot be turned on")
    locks, runs, unread, unlisted = project._saved_runs()
    found += [f"its {lock['file']} cannot be read, so nobody knows whether it runs" for lock in locks if lock["state"] == "unreadable"]
    try:
        if bad := project._ledger()[1]:
            found.append(f"its ledger has lines that cannot be read: {', '.join(map(str, bad))}")
        elif not (project.folder / "ledger.jsonl").exists():
            found.append("it has no ledger yet: no run ended")
    except OSError as exc:
        found.append(f"its ledger cannot be read: {exc}")
    if unlisted:
        found.append(f"its saved runs cannot be listed: {unlisted}")
    found += [f"the saved run of #{issue} cannot be read" for issue in unread]
    found += [f"the saved run of #{run['issue']} has no {key}" for run in runs for key in ("title", "stage", "worktree") if not run[key]]
    found += [f"the saved run of #{run['issue']} waits for the person and names no conversation, so an answer cannot reach it"
              for run in runs if run["question"] and not run["conversation"]]
    for run in runs:
        try:
            if not project._view(project.folder, run["issue"], None)["stage"]:
                found.append(f"the log of #{run['issue']} names no stage, so nobody sees where it is or whether a start worked")
        except (OSError, ValueError) as exc:
            found.append(f"the log of #{run['issue']} cannot be read: {exc}")
    return found
