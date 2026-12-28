"""How the person likes the page: one file beside the config, read at each opening.

It has the names of LOOK, each with one of its values, and two maps by the `repo` of a project: `stars`, to true or
false, and `soils`, to one of SOILS. `order` has by the same `repo` the tasks the person put first; only `first` writes it, so
the page cannot. `failures` is false when the person wants none of the app's own failures kept, and `desk` is true when requests
open on the "Mesa". What was never chosen is not there: the page says what it is then. Any other name is of
another version, and stays in the file.
"""
from __future__ import annotations

from pathlib import Path

from ant_farm import kept

NAME = "settings.local.json"  # git ignores it: it names projects
LOOK = {"mode": ("dark", "light"), "motion": ("normal", "little"), "letter": (12.8, 14.5, 17.6), "spacing": ("tight", "normal", "wide")}
SOILS = ("terra-roxa", "cerrado", "barro-amarelo", "massape", "terra-preta", "areia", "varzea")  # as in ui/src/scene/soils.ts
MAPS = {"stars": (True, False), "soils": SOILS}
SWITCHES = ("failures", "desk")  # true or false
REPO = 200  # characters


def _check(found) -> dict:
    if not isinstance(found, dict):
        raise ValueError("the settings are not an object")
    for name, values in LOOK.items():
        if name in found and found[name] not in values:
            raise ValueError(f"{name} must be one of {', '.join(map(str, values))}")
    for name, values in MAPS.items():
        chosen = found.get(name, {})
        if not isinstance(chosen, dict) or not all(0 < len(repo) <= REPO for repo in chosen):
            raise ValueError(f"{name} must be an object with the repo of each project")
        if any(type(value) is not type(values[0]) or value not in values for value in chosen.values()):  # 1 is not true
            raise ValueError(f"{name} must have for each project one of {', '.join(map(str, values))}")
    for name in SWITCHES:
        if type(found.get(name, True)) is not bool:
            raise ValueError(f"{name} must be true or false")
    order = found.get("order", {})
    if not isinstance(order, dict) or not all(isinstance(tasks, list) and all(type(task) is int for task in tasks) for tasks in order.values()):
        raise ValueError("order must have for each project the numbers of its tasks")
    return found


def load(config: Path) -> dict:
    """What was chosen. Raises ValueError when the file is broken."""
    found = kept.read(config.with_name(NAME), {}, _check)
    return {name: found[name] for name in (*LOOK, *MAPS, *SWITCHES) if name in found}


def save(config: Path, changes: dict) -> None:
    """Put `changes` in place of what was there under the same names; in a map, under the same projects."""
    if other := _check(changes).keys() - {*LOOK, *MAPS, *SWITCHES}:
        raise ValueError(f"there is no setting {', '.join(sorted(other))}")
    path = config.with_name(NAME)

    def write() -> None:
        with kept.alone():
            found = kept.read(path, {}, _check)
            kept.write(path, found | changes | {name: found.get(name, {}) | changes[name] for name in MAPS if name in changes})

    kept.surely(write)


def order(config: Path) -> dict[str, list[int]]:
    """The tasks the person put first, by the repo of each project. None when the file is broken, which `load` says."""
    try:
        return kept.read(config.with_name(NAME), {}, _check).get("order", {})
    except (OSError, ValueError):
        return {}


def first(config: Path, repo: str, task: int, queue: list[int] | None) -> None:
    """Put `task` in front of the order of `repo`. What is no more in `queue` drops out; None: the queue is not known whole."""
    path = config.with_name(NAME)

    def write() -> None:
        with kept.alone():
            found = kept.read(path, {}, _check)
            before = found.get("order", {}).get(repo, [])
            now = [task] + [other for other in before if other != task and (queue is None or other in queue)]
            kept.write(path, found | {"order": found.get("order", {}) | {repo: now}})

    kept.surely(write)
