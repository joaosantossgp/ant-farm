"""Opens the window: python -m ant_farm [--config FILE] [--replay ISSUE [--speed N]]"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import threading
import webbrowser
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit

from ant_farm import github, land, settings, shared
from ant_farm.board import Project
from ant_farm.usage import Usage

HOME = Path(__file__).resolve().parents[1]
PAGE = HOME / "ui/dist/index.html"
HOST = "ant-farm.example"  # exists only inside the window: the folder of PAGE, with no server and no port
ADDRESS = f"https://{HOST}/{PAGE.name}"
TOKENS = HOME / "ui/src/tokens.css"
KEYS = {"name", "repo", "root", "labels"}
DRIVER_KEYS = {"records", "worktrees", "stages"}  # all of them, or none in a project without a driver
LOOK_S = 0.5  # how often the window looks for a command of an agent
# Less memory: no drawing by the graphics card, and one page process.
BROWSER = "--disable-gpu --in-process-gpu --renderer-process-limit=1 --js-flags=--max-semi-space-size=1,--expose-gc"


class Api:
    """What the page can call. Every method takes one object."""

    def __init__(self, config: Path) -> None:
        self._config = config
        self._projects: list[Project] = []
        self._problem = None
        self._replay = None
        self._replayed = 0  # the project of the replay
        self._usage = Usage()
        self._asks = False  # whether the window asks by itself how much of the plan is used. The tests never do
        try:
            projects = json.loads(config.read_text(encoding="utf-8"))["projects"]
            for project in projects:
                if missing := (KEYS | (DRIVER_KEYS if DRIVER_KEYS & project.keys() else set())) - project.keys():
                    raise ValueError(f"a project has no {', '.join(sorted(missing))}")
                if wrong := set(project.get("works", {}).values()) - land.WORKS:
                    raise ValueError(f"works has {', '.join(map(str, wrong))}, and knows only {', '.join(sorted(land.WORKS))}")
            self._projects = [Project(project) for project in projects]
        except FileNotFoundError:
            self._problem = f"There is no {config.name}. Copy config.example.json to it and fill it in: {config}"
        except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
            self._problem = f"{config} cannot be read: {exc!r}"

    def read(self, asked: dict) -> dict:
        """The board of `project`, with the steps of the issue `opened`. Only {"stamp"} when it is what `stamp` had."""
        if self._problem or not self._projects:
            return {"stamp": "", "error": self._problem or "The config names no project.", "projects": []}
        index = asked.get("project") or 0
        project = self._projects[index]
        project.look_at_github()
        replay = self._replay if self._replayed == index else None
        board = project.board(asked.get("opened"), replay) | {
            "projects": [each.config["name"] for each in self._projects], "repo": project.config["repo"],
            "replay": replay and {"issue": replay.issue, "speed": replay.speed, "done": replay.done}}
        return _stamped(board, asked)

    def land(self, asked: dict) -> dict:
        """Every project in a short form, and what still fits in the plan limit. Only {"stamp"} when it is what `stamp` had."""
        if self._problem or not self._projects:
            return {"stamp": "", "error": self._problem or "The config names no project.", "projects": [],
                    "limit": {"five_hour": None, "seven_day": None}, "usage": self._usage.state()}
        for project in self._projects:
            project.look_at_github()
        if self._asks and not self._replay:
            self._usage.look()  # the page asks for the land only while it is seen, so a minimized window asks the AI for nothing
        return _stamped({"error": None} | land.every(self._projects, datetime.now().astimezone(), self._usage.last)
                        | {"usage": self._usage.state()}, asked)

    def tasks(self, asked: dict) -> dict:
        """Every task of `project` in its group. Asking reads GitHub again when the list is old, so the page asks only while
        it is on screen. `now`: read it again at once. Only {"stamp"} when it is what `stamp` had."""
        project = self._projects[asked.get("project") or 0]
        project.look_at_tasks(now=bool(asked.get("now")))
        return _stamped(project.tasks(), asked)

    def task_text(self, asked: dict) -> dict:
        """What the task `issue` says and its last comments, read from GitHub now. Raises when it does not answer."""
        return github.text(self._projects[asked.get("project") or 0].config, asked["issue"])

    def refresh_limit(self, _: dict) -> None:
        """Ask the AI again how much of the plan is used."""
        self._usage.ask()

    def refresh(self, asked: dict) -> None:
        """Read GitHub again now."""
        self._projects[asked.get("project") or 0].look_at_github(now=True)

    def settings(self, _: dict) -> dict:
        """How the person likes the page: only what was chosen. Raises when the file is broken."""
        return settings.load(self._config)

    def save_settings(self, asked: dict) -> None:
        """Keep the settings in `asked`; the others stay as they are."""
        settings.save(self._config, asked)

    def open_link(self, asked: dict) -> None:
        """Open a page of GitHub in the person's browser. No other address."""
        address = urlsplit(asked["url"])
        if (address.scheme, address.netloc) != ("https", "github.com"):
            raise ValueError(f"not a page of GitHub: {asked['url']}")
        webbrowser.open(asked["url"])

    def replay_runs(self, asked: dict) -> list[int]:
        """Dev mode: the issues with a log to replay, the newest first."""
        folder = self._projects[asked.get("project") or 0].folder
        logs = (folder / "runs").glob("*/run.log") if folder else ()
        return [int(log.parent.name) for log in sorted(logs, key=lambda log: log.stat().st_mtime, reverse=True)
                if log.parent.name.isdigit()]

    def replay_start(self, asked: dict) -> None:
        """Dev mode: replay the run of `issue` at `speed` times its pace."""
        from ant_farm.replay import Replay  # only dev mode loads it

        index = asked.get("project") or 0
        folder = self._projects[index].folder
        if folder is None:
            raise ValueError("this project has no driver here")
        self.replay_stop({})
        self._replayed = index
        issue = int(asked["issue"])
        self._replay = Replay(folder / "runs" / str(issue) / "run.log", issue,
                              float(asked.get("speed") or 20))

    def replay_stop(self, _: dict) -> None:
        if self._replay:
            self._replay.close()
            self._replay = None

    # Dev mode too. The first of these, or the first command of an agent, loads ant_farm/dev.py.

    def dev_picks(self, _: dict) -> dict:
        """The last pick of each prototype: {prototype: {variant, comment, picked_at, by: "owner" | "agent", branch}}."""
        from ant_farm import dev
        return dev.picks()

    def dev_pick(self, asked: dict) -> dict:
        """The owner clicked: keep `variant` and `comment` for `prototype`; `variant` null takes it back. All the picks."""
        from ant_farm import dev
        return dev.save_pick(asked["prototype"], asked["variant"], asked.get("comment") or "", "owner", HOME)[0]

    def dev_queue(self, _: dict) -> list[dict]:
        """The decisions in order: [{id, title, note?, prototype?, state: "building" | "next"}]."""
        from ant_farm import dev
        return dev.queue()

    def dev_answer(self, asked: dict) -> None:
        """What the page says to the command `id`: {ok: true, shows}, with `pick: {prototype, variant}` for the command
        pick, or {ok: false, error}."""
        from ant_farm import dev
        dev.answer(asked["id"], asked["answer"], HOME)


def _stamped(answer: dict, asked: dict) -> dict:
    text = json.dumps(answer, default=datetime.isoformat)
    stamp = hashlib.sha1(text.encode()).hexdigest()
    return {"stamp": stamp} if stamp == asked.get("stamp") else json.loads(text) | {"stamp": stamp}


def address(config: Path) -> tuple[str, str]:
    """The page with the look that was chosen, which ui/public/look.js puts on it before the first paint, and the color of
    the window until then. A broken file is said by the page itself."""
    try:
        found = settings.load(config)
    except (OSError, ValueError):
        found = {}
    look = "&".join(f"{name}={found[name]}" for name in settings.LOOK if name in found)
    colors = re.findall(r"--color-ground: (#\w+)", TOKENS.read_text(encoding="utf-8"))  # the dark one comes first
    return f"{ADDRESS}#{look}", colors[found.get("mode") == "light"]


def own_page(address: str) -> bool:
    return address.partition("#")[0] == ADDRESS


def guard(window) -> None:
    """Give the window its page, and keep it there: any page it shows could call the methods of `Api`."""
    from Microsoft.Web.WebView2.Core import CoreWebView2HostResourceAccessKind  # pywebview has loaded it by now
    from System import Action

    def serve(view, _) -> None:
        view.CoreWebView2.SetVirtualHostNameToFolderMapping(HOST, str(PAGE.parent), CoreWebView2HostResourceAccessKind.Deny)

    def check(_, navigation) -> None:
        if not own_page(str(navigation.Uri)):
            navigation.Cancel = True

    def look(seen: bool) -> None:
        """A page in a minimized window is not told, and would go on drawing and asking."""
        window.native.BeginInvoke(Action(lambda: setattr(view, "Visible", seen)))

    view = window.native.browser.webview
    view.CoreWebView2InitializationCompleted += serve
    view.NavigationStarting += check
    window.events.minimized += lambda: look(False)
    window.events.restored += lambda: look(True)
    window.events.maximized += lambda: look(True)


def listen(window, folder: Path, config: Path, closed: threading.Event) -> None:
    """Let the agents' command find this window in `folder`, and hand on what it leaves there."""
    window.events.loaded.wait()
    shutil.rmtree(folder, ignore_errors=True)  # of a killed window that had the same process id
    folder.mkdir(parents=True, exist_ok=True)
    draft = folder / "window.tmp"
    draft.write_text(json.dumps({"root": str(HOME), "config": str(config)}), encoding="utf-8")
    draft.replace(folder / "window.json")
    while not closed.wait(LOOK_S):
        try:
            if any(folder.glob("*.command.json")):
                from ant_farm import dev
                dev.take(folder, window)
        except Exception as exc:  # the next command must still be heard
            print(f"A command of an agent failed: {exc!r}", file=sys.stderr)


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m ant_farm", description="Follow autonomous coding agents.")
    parser.add_argument("--config", type=Path, default=HOME / "config.local.json", metavar="FILE")
    parser.add_argument("--replay", type=int, metavar="ISSUE", help="open in dev mode and replay this past run")
    parser.add_argument("--speed", type=float, default=20, help="how many times faster the replay goes (default 20)")
    args = parser.parse_args()
    if not PAGE.exists():
        parser.error("the page is not built: npm --prefix ui install, then npm --prefix ui run build")
    if args.speed <= 0:
        parser.error("--speed must be above 0")
    api = Api(args.config.resolve())
    api._asks = True
    if args.replay is not None:
        try:
            api.replay_start({"issue": args.replay, "speed": args.speed})
        except (OSError, ValueError, IndexError) as exc:
            parser.error(f"#{args.replay} cannot be replayed: {exc}")

    os.environ["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = BROWSER  # read when the window is created
    import webview  # noqa: PLC0415 - after the arguments, so a wrong one answers at once

    webview.settings["OPEN_EXTERNAL_LINKS_IN_BROWSER"] = False  # a new window is a navigation, which `guard` cancels
    webview.settings["ALLOW_FILE_URLS"] = False
    page, background = address(args.config.resolve())
    window = webview.create_window("Ant Farm", url=page, js_api=api, width=1366, height=768, maximized=True,
                                   min_size=(900, 600), background_color=background)
    window.events.before_show += guard
    folder, closed = shared() / "windows" / str(os.getpid()), threading.Event()
    threading.Thread(target=listen, args=(window, folder, args.config.resolve(), closed), daemon=True).start()
    webview.start()
    closed.set()
    shutil.rmtree(folder, ignore_errors=True)
    api.replay_stop({})


if __name__ == "__main__":
    main()
