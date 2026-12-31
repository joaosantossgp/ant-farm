"""Measures the whole app, with invented projects, 40 without a number, in its own window, which stays hidden: python tests/measure_window.py [light] [how many projects]

Reserved memory of every process while a person goes through it, time to open a nest, and that nothing is drawn or
asked while it is minimized. Build the page before. Not one of the checks: it takes a minute and 400 MB. No network is
used: GitHub is invented here too."""
from __future__ import annotations

import json
import os
import sys
import tempfile
import threading
import time
from datetime import datetime, timedelta
from pathlib import Path

HOME = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(HOME), str(HOME / "tests")]
from ant_farm import __main__ as app, github, parts  # noqa: E402
from measure_scene import WATCH, peak, show, watch_memory  # noqa: E402

LABELS = {"waits": "mine", "ready": "ready", "goal": "epic", "exactly_one": "size:", "priority": "p"}
NOW = datetime.now().astimezone()
TITLES = ("Filtro por data", "Tabela de preços", "Busca por nome", "Tela de entrada", "Conferir totais", "Menu do lado")


def invent(root: Path, count: int) -> Path:
    """A config with that many projects: some run, some wait, one in seven has no driver."""
    projects = []
    for i in range(count):
        folder = root / f"p{i}"
        project = {"name": f"Projeto {i + 1}", "repo": f"demo/p{i}", "root": str(folder), "labels": LABELS}
        if i % 7 != 6:
            runs = folder / "logs/runs"
            runs.mkdir(parents=True)
            project |= {"records": "logs", "worktrees": ".trees", "stages": 10, "works": {"4": "carrier"}}
            (folder / "logs/ledger.jsonl").write_text("\n".join(json.dumps({
                "issue": n, "title": TITLES[n % 6], "pr": n + 100, "started": (NOW - timedelta(hours=n * 5, minutes=30)).isoformat(),
                "ended": (NOW - timedelta(hours=n * 5)).isoformat(), "result": "merged", "usage": {"cost_usd": 3 + n % 4},
                "quota_before": {"seven_day": 0.2}, "quota_after": {"seven_day": 0.21}}) for n in range(1, 40)), encoding="utf-8")
            if i % 3 == 0:
                (runs / "70").mkdir()
                (runs / "70/run.log").write_text(f"{NOW - timedelta(minutes=20):%H:%M:%S} --- {NOW:%Y-%m-%d}, issue #70\n" + "\n".join(
                    [f"{NOW - timedelta(minutes=19):%H:%M:%S} stage 4 started: Author session"]
                    + [f"{NOW - timedelta(minutes=19 - n / 20):%H:%M:%S} Read src/part{n}.py" for n in range(300)]) + "\n", encoding="utf-8")
                (folder / "logs/run.lock").write_text(json.dumps({"pid": os.getpid(), "issue": 70}), encoding="utf-8")
            if i % 4 == 0:
                (runs / "71").mkdir()
                (folder / ".trees/71-door").mkdir(parents=True)
                (runs / "71/state.json").write_text(json.dumps({
                    "issue": 71, "title": "Qual porta?", "stage": 9, "pr": 171, "owner_asked": True, "stopped": "a doubt",
                    "worktree": str(folder / ".trees/71-door"), "question": {"text": "Qual porta fica?", "options": [
                        {"name": "A azul", "meaning": "Como está"}, {"name": "A verde", "meaning": "Mais clara"}], "recommended": "A azul", "why": None}}), encoding="utf-8")
        projects.append(project)
    config = root / "demo.local.json"
    config.write_text(json.dumps({"projects": projects}), encoding="utf-8")
    return config


def fetch(project: dict, issues: set[int], prs: set[int], held: set[int], unnamed: dict[int, int]) -> dict:
    def issue(number: int) -> dict:
        return {"issue": number, "title": TITLES[number % 6], "open": True, "labels": ["ready", "size:s"], "blocked": [], "names": []}

    return {"at": datetime.now().astimezone(), "base": "main", "head": "", "unreleased": None, "release": None, "waiting": [], "ready": [issue(n) for n in range(80, 88)],
            "opened": [issue(n) | {"updated": NOW, "parent": False, "milestone": n % 6 + 1} for n in range(70, 100)],
            "milestones": [{"number": n, "title": f"Frente {n}", "name": None, "sentence": "O que a pessoa ganha com ela", "open_count": 5, "done": [{"at": NOW}] * 8, "cut": False} for n in range(1, 7)],
            "issues": {n: issue(n) for n in issues}, "prs": {n: {"number": n, "state": "OPEN", "mergedAt": None, "baseRefName": "main", "headRefOid": "", "mergeCommit": None} for n in prs},
            "merged": [{"issue": n, "title": TITLES[n % 6], "pr": n, "head": "", "at": NOW - timedelta(hours=9 * n)} for n in range(1, 30)], "names": {}, "closing": {}, "heads": {}, "branches": {}, "cut": [], "fronts_cut": []}


def tasks(_: dict) -> list[dict]:
    """A long list: 300 tasks, most of them not planned yet."""
    return [
        {"issue": n, "title": f"{TITLES[n % 6]} {n}", "name": None, "open": True, "labels": ["ready", "size:s"] if n < 340 else [], "blocked": [], "parent": False,
         "at": NOW - timedelta(hours=n)} for n in range(300, 600)]


def chambers(_: parts.Parts, now: datetime, merged: list[dict], built: dict, waits: bool = False) -> dict:
    """Seven parts in every project, in the place of what git would say."""
    names = ("Telas", "Dados", "Testes", "Textos", "Relatórios", "Site", "Entrada")
    return {"list": [{"id": name, "name": name, "size": 12 * i + 8, "delivered": 9 * i, "recent": i} for i, name in enumerate(names)], "lost": {"delivered": 2, "recent": 0},
            "behind": False, "reading": False, "why": None, "done": [], "tasks": {issue: {"part": names[issue % 7], "cut": 0.5} for issue in built}}


def measure(window) -> None:
    js = window.evaluate_js

    def say(name: str, seconds: float = 2) -> None:
        js("work.length = gaps.length = 0")
        time.sleep(seconds)
        gaps = sorted(json.loads(js("JSON.stringify(gaps)")))
        print(f"{name}: at {js('stage.dataset.at')}, {len(gaps) / seconds:.0f} frames a second, 95% under {gaps[int(len(gaps) * .95)] if gaps else 0:.0f} ms; reserved {peak.get('now', 0):.0f} MB, peak {peak['reserved']:.0f}", flush=True)

    def press(key: str) -> None:
        js(f"(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', {{ key: '{key}', bubbles: true, cancelable: true }}))")
        time.sleep(0.8)

    def more(name: str) -> None:
        for one in ("Mais", name):
            js(f"[...document.querySelectorAll('button')].findLast((e) => e.textContent.startsWith({one!r})).click()")
            time.sleep(0.3)

    def minimize(down: bool) -> None:
        from System import Action
        from System.Windows.Forms import FormWindowState
        window.native.Invoke(Action(lambda: setattr(window.native, "WindowState", FormWindowState.Minimized if down else FormWindowState.Normal)))
        time.sleep(1.5)

    try:
        window.events.loaded.wait(20)
        show(window, True)
        time.sleep(5)
        js(f"window.stage = document.querySelector('.scene'); {WATCH}")
        print("the page can ask for a collection:", js("typeof gc === 'function'"))
        print("size", js("[innerWidth, innerHeight, devicePixelRatio, document.hidden, stage.innerText.length].join(' ')"), "| said:", js("[...document.querySelectorAll('[role=status]')].map((e) => e.textContent).join(' | ')") or "nothing")
        say("land", 5)
        js("window.turn = setInterval(() => document.querySelector('.scene-land').dispatchEvent(new WheelEvent('wheel', { deltaY: Math.sin(Date.now() / 700) > 0 ? -120 : 120, clientX: 600, clientY: 400, bubbles: true, cancelable: true })), 60)")
        say("wheel", 6)
        js("clearInterval(turn)")
        press("0")
        press("l")
        say("list")
        for i in range(4):  # from nest to nest, with a task open in each
            if i:
                press("l")
            for _ in range(i + 1):
                press("ArrowDown")
            js("window.t = performance.now(); window.took = 0; (function see() { if (stage.dataset.at === 'nest') took = performance.now() - t; else setTimeout(see, 4); })()")
            press("Enter")
            time.sleep(1)
            print("to the nest, ms:", round(js("took")))
            js("document.querySelector('.scene-name button').click()")
            say("near a chamber", 4)
            press("Escape")
            js("document.querySelector('.scene-tasks button')?.click()")
            say("nest and task")
            more("Todas as tarefas")
            say("nest and every task", 3)
            print("tasks in the list:", js("document.querySelectorAll('[role=option]').length"))
            js("document.querySelector('[data-lines] button').click()")
            say("nest and a front")
            for _ in range(3):  # "Mais", closed, the land
                press("Escape")
        press("m")
        say("map")
        press("Escape")
        more("Quem é quem")
        say("who is who")
        press("Escape")
        press("Escape")
        say("land again", 5)
        minimize(True)
        print("minimized, the page is told:", js("document.hidden"))
        say("minimized", 3)
        minimize(False)
        show(window, True)
        say("again", 3)
        print(f"peak reserved: {peak['reserved']:.0f} MB")
    finally:
        peak["stop"]()
        window.destroy()


def main() -> None:
    import webview

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        config = invent(Path(folder), next((int(word) for word in sys.argv[1:] if word.isdigit()), 40))
        if "light" in sys.argv:
            app.Api(config).save_settings({"mode": "light"})
        create = webview.create_window

        def hidden(*args, **more):
            window = create(*args, **more | {"hidden": True, "maximized": False, "width": 1552, "height": 849})
            threading.Thread(target=measure, args=(window,), daemon=True).start()
            return window

        webview.create_window, github.fetch, github.opened, github.finished, app.shared = hidden, fetch, tasks, lambda _: [], lambda: Path(folder) / "shared"
        parts.Parts.answer = chambers
        os.environ["ANT_FARM_SHARED"] = str(Path(folder) / "shared")  # else its line of acts would be the real one
        app.Usage.look = lambda self, limit: None  # the AI is real
        threading.Thread(target=watch_memory, daemon=True).start()
        sys.argv = ["ant_farm", "--config", str(config)]
        app.main()


if __name__ == "__main__":
    main()
