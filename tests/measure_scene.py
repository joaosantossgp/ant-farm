"""Measures the scene with 40 invented projects in the window of the app, which stays hidden: python tests/measure_scene.py [light] [tree]

Reserved memory of every process, time to open a nest, time of each frame, and that nothing is drawn while nobody looks.
Not one of the checks: it takes a minute and 400 MB."""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

HOME = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HOME))
from ant_farm import __main__ as app  # noqa: E402

BUILD = "import('vite').then((v) => v.build({ logLevel: 'error', build: { outDir: process.argv[1], emptyOutDir: true, rollupOptions: { input: 'scene.html' } } }))"
# Every number of the page comes from here: how long the work of each frame took, and how far apart the frames were.
WATCH = """(() => { const ask = requestAnimationFrame; window.work = []; window.gaps = []; let last = 0;
window.requestAnimationFrame = (draw) => ask((now) => { if (now !== last) gaps.push(now - last); last = now; const t = performance.now(); draw(now); work.push(performance.now() - t); }); })()"""
# The pointer comes to a project, and the click comes some time after it.
OPEN = """(() => { const { scene, plots, insideOf, look } = demo, plot = plots[%d]; window.took = 0; scene.nest.show(plot, insideOf(%d, %d), look);
setTimeout(() => { const t = performance.now(), see = () => { if (document.querySelector("#stage").dataset.at === "nest") took = performance.now() - t; else setTimeout(see, 4); }; scene.enter(plot.id); see(); }, %d); })()"""
peak = {"reserved": 0.0}


def watch_memory() -> None:
    """Adds up this process and all it started, about twice a second."""
    ask = "while ($true) { ConvertTo-Json -Compress @(Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, PrivatePageCount, Name); Start-Sleep -Milliseconds 300 }"
    looking = subprocess.Popen(["powershell", "-NoProfile", "-Command", ask], stdout=subprocess.PIPE, text=True, creationflags=subprocess.CREATE_NO_WINDOW)
    peak["stop"] = looking.kill
    for line in looking.stdout:
        every = json.loads(line)
        ours, size = {os.getpid()}, 0
        while size != len(ours):
            size = len(ours)
            ours |= {p["ProcessId"] for p in every if p["ParentProcessId"] in ours and p["ProcessId"] != looking.pid}
        peak["now"] = sum(p["PrivatePageCount"] for p in every if p["ProcessId"] in ours) / 2**20
        peak["reserved"] = max(peak["reserved"], peak["now"])


def show(window, seen: bool) -> None:
    """The window stays hidden; its page is told that it is on the screen, or draws nothing."""
    from System import Action
    from System.Reflection import BindingFlags
    view = window.native.browser.webview
    field = next(f for f in view.GetType().GetFields(BindingFlags.NonPublic | BindingFlags.Instance) if f.FieldType.Name == "CoreWebView2Controller")
    window.native.Invoke(Action(lambda: setattr(field.GetValue(view), "IsVisible", seen)))


def measure(window) -> None:
    js = window.evaluate_js

    def frames(name: str, seconds: float) -> None:
        js("work.length = gaps.length = 0")
        time.sleep(seconds)
        work, gaps = (sorted(json.loads(js(f"JSON.stringify({what})"))) for what in ("work", "gaps"))
        at = lambda values, share: round(values[min(len(values) - 1, int(len(values) * share))], 1) if values else None  # noqa: E731
        print(f"{name}: {len(work) / seconds:.0f} frames a second, work {at(work, .5)} ms, 95% under {at(work, .95)}, worst {at(work, 1)}; between frames {at(gaps, .5)}, 95% under {at(gaps, .95)}; reserved {peak.get('now', 0):.0f} MB", flush=True)

    try:
        window.events.loaded.wait(20)
        show(window, True)
        time.sleep(4)
        print("size", js("[innerWidth, innerHeight, devicePixelRatio, demo.plots.length, document.hidden].join(' ')"))
        js(WATCH)
        frames("land at rest", 6)
        js("demo.wheel = setInterval(() => document.querySelector('.scene-land').dispatchEvent(new WheelEvent('wheel', { deltaY: Math.sin(Date.now() / 700) > 0 ? -120 : 120, clientX: 600, clientY: 400, bubbles: true, cancelable: true })), 60)")
        frames("wheel in and out", 8)
        js("clearInterval(demo.wheel); demo.scene.land.whole()")
        time.sleep(1.5)
        times = []
        for i in range(6):
            js(OPEN % (i, 14, 9, 300 * (i % 2)))
            time.sleep(1.9)
            times.append(round(js("took")))
            if i == 5:
                frames("nest of 14 parts and 9 tasks, some 30 ants", 5)
            js("demo.scene.leave()")
            time.sleep(1)
        js(OPEN % (6, 3, 1, 300))
        time.sleep(1.9)
        frames("nest of 3 parts and 1 task, some 8 ants", 5)
        js("demo.scene.leave()")
        time.sleep(1)
        print("from the click to the nest, cut included, ms: clicked at once", *times[::2], "| 300 ms after the pointer came", *times[1::2])
        frames("land again", 4)
        show(window, False)
        time.sleep(1)
        frames("nobody looks", 4)
        show(window, True)
        frames("looked at again", 3)
        print("told by the scene:", js("demo.told.join(' | ')") or "nothing wrong")
        print(f"peak reserved: {peak['reserved']:.0f} MB")
    finally:
        peak["stop"]()
        window.destroy()


def main() -> None:
    os.environ["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = app.BROWSER
    import webview

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        subprocess.run(["node", "-e", BUILD, folder], cwd=HOME / "ui", check=True)
        app.PAGE = Path(folder) / "scene.html"
        asked = "&".join(choice for word, choice in (("light", "mode=light"), ("tree", "nest=tree")) if word in sys.argv)
        app.ADDRESS = f"https://{app.HOST}/scene.html" + (f"?{asked}" if asked else "")
        # the same strict policy as the page of the app
        policy = re.search(r"<meta[^>]*Content-Security-Policy.*?>", (HOME / "ui/index.html").read_text(encoding="utf-8"), re.S)[0]
        app.PAGE.write_text(app.PAGE.read_text(encoding="utf-8").replace("<head>", f'<head>{policy}', 1), encoding="utf-8")
        window = webview.create_window("Scene", url=app.ADDRESS, width=1552, height=849, hidden=True)
        window.events.before_show += app.guard
        threading.Thread(target=watch_memory, daemon=True).start()
        webview.start(measure, window)


if __name__ == "__main__":
    main()
