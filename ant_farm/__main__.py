"""Opens the window: python -m ant_farm [--config FILE] [--replay ISSUE [--speed N]], or only looks: --check-projects, or puts
the icon that opens it on the desktop: --make-icon"""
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

from ant_farm import desktop_icon

if __name__ == "__main__":
    sys.excepthook = desktop_icon.failed  # before the other imports: one that fails is said too

from ant_farm import acts, failures, github, ideas, land, parts, records, reports, settings, shared, verdicts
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


@failures.edge
class Api:
    """What the page can call. Every method takes one object."""

    def __init__(self, config: Path) -> None:
        self._config = config
        self._projects: list[Project] = []
        self._trees: dict[int, object] = {}
        self._problem = None
        self._replay = None
        self._replayed = 0  # the project of the replay
        self._usage = Usage()
        self._asks = False  # whether the window asks by itself how much of the plan is used. The tests never do
        try:
            found = json.loads(config.read_text(encoding="utf-8"))
            projects = found["projects"]
            if any(type(most := one.get("at_once", 1)) is not int or most < 1 for one in (found, *projects)):
                raise ValueError("at_once must be a whole number, 1 or more")
            for project in projects:
                if missing := (KEYS | (DRIVER_KEYS if DRIVER_KEYS & project.keys() else set())) - project.keys():
                    raise ValueError(f"a project has no {', '.join(sorted(missing))}")
                if other := set(project.get("works", {}).values()) - land.WORKS:
                    raise ValueError(f"works has {', '.join(map(str, other))}, and knows only {', '.join(sorted(land.WORKS))}")
                if other := [stage for stage in project.get("works", {}) if not stage.isdecimal()]:
                    raise ValueError(f"works has the stage {', '.join(other)}, and a stage is a number")
                if why := _wrong_driver(project) or parts.wrong(project):
                    raise ValueError(why)
            self._projects = [Project(project, found.get("at_once", 1)) for project in projects]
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
        self._put_in_order()
        project.look_at_github(first=True)
        project.look_at_parts(first=True)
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
        self._put_in_order()
        for project in self._projects:
            project.look_at_github()
        found = land.every(self._projects, datetime.now().astimezone(), self._usage.last)
        if self._asks and not self._replay:
            self._usage.look(found["limit"])  # the page asks for the land only while it is seen, so a minimized window asks the AI for nothing
        return _stamped({"error": None} | found | {"usage": self._usage.state()}, asked)

    def tasks(self, asked: dict) -> dict:
        """Every task of `project` in its group. Asking reads GitHub again when the list is old, so the page asks only while
        it is on screen. `now`: read it again at once. Only {"stamp"} when it is what `stamp` had."""
        project = self._projects[asked.get("project") or 0]
        project.look_at_tasks(now=bool(asked.get("now")))
        return _stamped(project.tasks(), asked)

    def task_text(self, asked: dict) -> dict:
        """What the task `issue` says and its last comments, read from GitHub now. Raises when it does not answer."""
        return github.text(self._projects[asked.get("project") or 0].config, asked["issue"])

    def change(self, asked: dict) -> dict:
        """What the person sees before the yes: the files that `pr` changed up to `commit`, the one on screen, by part, and each check of it.
        The page asks when the card opens."""
        return self._projects[asked["project"]].change(asked["pr"], asked["commit"])

    def request_picture(self, asked: dict) -> dict:
        """A picture of what the task `issue` asks, as `data:`. None: it cannot be shown."""
        folder = self._projects[asked["project"]].folder
        return {"picture": folder and records.picture(folder, asked["issue"], asked["name"])}

    def researches(self, asked: dict) -> dict:
        """The researches of `project`, as `every` in ant_farm/reports.py says them. The page asks when the person opens them."""
        return reports.every(self._projects[asked["project"]].config["root"])

    def research(self, asked: dict) -> dict:
        """The one that the list calls `name`, whole."""
        return reports.whole(self._projects[asked["project"]].config["root"], asked["name"])

    def _tree(self, index: int):
        if index not in self._trees:
            from ant_farm.tree import Tree  # loaded only when somebody opens the tree
            self._trees[index] = Tree(self._projects[index])
        return self._trees[index]

    def tree(self, asked: dict) -> dict:
        """One level of `project`'s tree from the main branch, read in the background only while looked at. Only {"stamp"} when unchanged."""
        index = asked.get("project") or 0
        tree = self._tree(index)
        tree.look()
        return _stamped(tree.level(asked.get("path") or "", asked.get("part")), asked)

    def tree_file(self, asked: dict) -> dict:
        """One text file of `project`'s main branch, up to its size limit."""
        return self._tree(asked.get("project") or 0).file(asked["path"])

    def management(self, asked: dict) -> dict:
        """How the work of `project` goes, as `lately` in ant_farm/measures.py says it, with the titles the window knows for `tasks`,
        and `useful`, what the person said of it, as `sums` in ant_farm/verdicts.py; None: it cannot be read.
        The page asks when the person opens it. Raises when the kept table is broken."""
        from ant_farm import measures  # its memory is paid only by who opens the panel, or has kept rows

        projects = [Project(each.config) for each in self._projects]  # every log is read whole: with these, all of it is let go at the end
        project, live = projects[asked["project"]], self._projects[asked["project"]]
        found = measures.lately(projects, project, datetime.now().astimezone())
        try:
            ledger, _ = project._ledger()
        except OSError:
            ledger = []
        listed, gh = live.listed or {}, live.github
        known = (*ledger, *(listed.get("done") or ()), *(listed.get("open") or ()),
                 *((*gh["issues"].values(), *gh["ready"], *gh["waiting"]) if gh else ()))
        titles = {one["issue"]: one["title"] for one in known if one.get("title")}
        found["tasks"] = [live.titled(task | {"title": titles.get(task["issue"])}) for task in found["tasks"]]
        try:
            return found | {"useful": verdicts.sums(project.config["repo"])}
        except (OSError, ValueError) as exc:  # the measures still hold
            failures.caught(exc)
            return found | {"useful": None}

    def refresh_limit(self, _: dict) -> None:
        """Ask the AI again how much of the plan is used."""
        self._usage.ask()

    def _put_in_order(self) -> None:
        order = settings.order(self._config)  # read each time: another window may have changed it
        for project in self._projects:
            project.order = order.get(project.config["repo"], [])

    def act(self, asked: dict) -> dict:
        """One click of the person on one task, or on a step of a research: `Deed` in ui/src/lib/bridge.ts. Its first state."""
        if self._replay:  # what is on screen is not what is there
            index = self._projects.index(self._projects[asked["project"]])
            return {"id": "", "project": index, "issue": asked["issue"], "kind": asked["kind"], "at": datetime.now().astimezone().isoformat(),
                    "state": "refused", "why": {"code": "replay"}, "unsaid": False, "mark": asked.get("mark")}
        return acts.act(self._projects, self._config, asked)

    def acts(self, _: dict) -> list[dict]:
        """The acts on their way, ended in the last day or still to be said, and the steps that were filed. Raises when their file is broken."""
        return acts.every(self._projects)

    def saw_act(self, asked: dict) -> None:
        """The person saw that the start `id` was refused. Raises when that could not be kept."""
        acts.saw(asked["id"])

    def refresh(self, asked: dict) -> None:
        """Read GitHub again now."""
        self._projects[asked.get("project") or 0].look_at_github(now=True)

    def settings(self, _: dict) -> dict:
        """How the person likes the page: only what was chosen. Raises when the file is broken."""
        return settings.load(self._config)

    def save_settings(self, asked: dict) -> None:
        """Keep the settings in `asked`; the others stay as they are."""
        settings.save(self._config, asked)

    def note_failure(self, asked: dict) -> None:
        """An error of the page, as `Broke` in ui/src/lib/failures.ts. Its message is only looked at, never kept."""
        if not failures.expected(asked["kind"], asked["message"]):
            failures.note(asked["place"], asked["kind"])

    def delete_failures(self, _: dict) -> None:
        """Let go of the failures of the app that were kept, also when their file is broken."""
        failures.clear()

    def tell_idea(self, asked: dict) -> dict:
        """Keep the idea `text` of `project` on this computer. Raises when it is empty, too long or cannot be kept."""
        return ideas.tell(self._projects[asked["project"]].config["repo"], asked["text"])

    def ideas(self, asked: dict) -> list[dict]:
        """The ideas of `project`, the newest first. Raises when their file is broken."""
        return ideas.of(self._projects[asked["project"]].config["repo"])

    def put_away_idea(self, asked: dict) -> None:
        """The person wants the idea `id` no more. Raises when it does not wait."""
        ideas.end(asked["id"], None)

    def verdict(self, asked: dict) -> dict | None:
        """What the person said of the delivered task `issue`: was it useful. None: nothing yet. Raises when the file is broken."""
        return verdicts.of(self._projects[asked["project"]].config["repo"], asked["issue"])

    def judge(self, asked: dict) -> dict | None:
        """Keep on this computer whether the task `issue` was `useful`; None takes it back. Raises when it was not delivered or cannot be kept."""
        return verdicts.judge(self._projects[asked["project"]], asked["issue"], asked["useful"], asked.get("missing"), asked.get("idea"))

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
            raise failures.Foreseen("this project has no driver here")
        self.replay_stop({})
        self._replayed = index
        issue = int(asked["issue"])
        self._replay = Replay(folder / "runs" / str(issue) / "run.log", issue,
                              float(asked.get("speed") or 20))

    def replay_stop(self, _: dict) -> None:
        if self._replay:
            self._replay.close()
            self._replay = None

    # Dev mode too, and the answer to a research, which is a pick. The first of these, or the first command of an agent, loads ant_farm/dev.py.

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


def _wrong_driver(project: dict) -> str | None:
    """What is wrong with the two keys that say how work starts, and what is said before it is let in."""
    command, words = project.get("driver", ["C:/x.exe", "{issue}"]), project.get("publishes", {})
    if not isinstance(command, list) or not all(isinstance(part, str) for part in command) or "{issue}" not in "".join(command[1:]):
        return "driver must be a list: a program, its arguments, and {issue} among them"
    if not Path(command[0]).is_absolute() or Path(command[0]).suffix.lower() != ".exe":
        return "driver must start with the whole path of an .exe: a script would go through a shell"
    if "driver" in project and "records" not in project:
        return "a project with a driver needs its records"
    if not isinstance(words, dict) or not all(isinstance(word, str) for word in words.values()):
        return "publishes must have words for each label"
    if project.get("ci") not in (None, False, True):
        return "ci must be true or false"
    return None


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


def listen(window, folder: Path, config: Path, closed: threading.Event, bell: int | None = None) -> None:
    """Let the agents' command find this window in `folder`, and hand on what it leaves there. Come to the front when a second
    double click on the icon rings the `bell`."""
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
            failures.caught(exc)
        try:
            if bell and desktop_icon.rung(bell):
                desktop_icon.to_front(window)
        except Exception as exc:  # and the next double click
            print(f"The window could not come to the front: {exc!r}", file=sys.stderr)
            failures.caught(exc)


def check_projects(config: Path) -> int:
    """One line for each thing a project lacks. 0: all follow the standard."""
    from ant_farm import standard  # only this command loads it

    api, lacks = Api(config), 0
    if api._problem:
        print(api._problem)
        return 1
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # a name can have any letter
    for project in api._projects:
        found = standard.missing(project)
        lacks += len(found)
        print("\n".join(f"{project.config['name']}: {line}" for line in found or ["follows the standard"]))
    return 1 if lacks else 0


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m ant_farm", description="Follow autonomous coding agents.")
    parser.add_argument("--config", type=Path, default=HOME / "config.local.json", metavar="FILE")
    parser.add_argument("--replay", type=int, metavar="ISSUE", help="open in dev mode and replay this past run")
    parser.add_argument("--speed", type=float, default=20, help="how many times faster the replay goes (default 20)")
    parser.add_argument("--check-projects", action="store_true", help="open nothing, and say what each project lacks of docs/driver.md")
    parser.add_argument("--make-icon", action="store_true", help="open nothing, and put on the desktop the icon that opens the window with no terminal")
    args = parser.parse_args()
    config = args.config.resolve()
    if args.make_icon:
        print(desktop_icon.make(desktop_icon.desktop()))
        return
    if args.check_projects:
        sys.exit(check_projects(config))
    if args.speed <= 0:
        parser.error("--speed must be above 0")
    failures.start(config)
    if not PAGE.exists():
        raise desktop_icon.CannotOpen(f"A página do Ant Farm ainda não foi montada.\n\nNa pasta {HOME}, rode:\n"
                                      "npm --prefix ui ci\nnpm --prefix ui run build")
    if not desktop_icon.has_webview2():
        raise desktop_icon.CannotOpen("Falta o WebView2, a parte do Windows que mostra a janela.\n\nInstale o \"Evergreen Runtime\" da Microsoft "
                                      "e abra de novo:\nhttps://developer.microsoft.com/microsoft-edge/webview2")
    api = Api(config)
    api._asks = True
    if api._problem:
        if desktop_icon.no_terminal():
            raise desktop_icon.CannotOpen(f"A configuração está quebrada. Corrija o arquivo {config}\n\n{api._problem}" if config.exists() else
                                          f"Falta a configuração. Copie config.example.json, da pasta {HOME}, para este arquivo e preencha:\n{config}")
        print(api._problem, file=sys.stderr)  # and the page says it
    parts.begin([project.parts for project in api._projects])
    if args.replay is not None:
        try:
            api.replay_start({"issue": args.replay, "speed": args.speed})
        except (OSError, ValueError, IndexError) as exc:
            parser.error(f"#{args.replay} cannot be replayed: {exc}")

    bell = None  # a replay is not the window that a double click looks for
    if args.replay is None:
        bell, is_open = desktop_icon.bell(config)
        if is_open and desktop_icon.no_terminal():  # a command still opens another one: an agent may need its own
            desktop_icon.ring(bell)
            desktop_icon.let_go(bell)
            return
    desktop_icon.own_identity()
    os.environ["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = BROWSER  # read when the window is created
    streams = sys.stdout, sys.stderr
    import webview  # noqa: PLC0415 - after the arguments, so a wrong one answers at once
    sys.stdout, sys.stderr = streams  # with no terminal pywebview puts its own there: an error would go nowhere, or fail at a letter

    webview.settings["OPEN_EXTERNAL_LINKS_IN_BROWSER"] = False  # a new window is a navigation, which `guard` cancels
    webview.settings["ALLOW_FILE_URLS"] = False
    page, background = address(config)
    window = webview.create_window("Ant Farm", url=page, js_api=api, width=1366, height=768, maximized=True,
                                   min_size=(900, 600), background_color=background)
    window.events.before_show += guard
    folder, closed = shared() / "windows" / str(os.getpid()), threading.Event()
    threading.Thread(target=listen, args=(window, folder, config, closed, bell), daemon=True).start()
    tending = threading.Thread(target=acts.tend, args=(api._projects, closed), daemon=True)
    tending.start()
    webview.start(icon=str(desktop_icon.ICON))
    closed.set()
    if bell:
        desktop_icon.let_go(bell)  # what is left to do may take a while, and a double click must open a new window by now
    shutil.rmtree(folder, ignore_errors=True)
    api.replay_stop({})
    acts.close(api._projects, tending)


if __name__ == "__main__":
    main()
