"""Opens a round to choose how the fronts of a project are seen (#230): python tests/look_at_fronts.py [--answer FILE]

Not one of the checks, and nothing of the app. What is chosen goes to `fronts-answer.local.json`, in the root, which git ignores, at every click.
Nothing given in it reaches a project. No network is used."""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from datetime import datetime
from pathlib import Path

HOME = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(HOME), str(HOME / "tests")]
from ant_farm import __main__ as app  # noqa: E402

BUILT = HOME / "ui/node_modules/.fronts"
BUILD = "import('vite').then((v) => v.build({ logLevel: 'error', build: { outDir: process.argv[1], emptyOutDir: true, rollupOptions: { input: 'fronts.html' } } }))"


def build() -> Path:
    made = BUILT / "fronts.html"
    if not made.is_file() or any(file.stat().st_mtime > made.stat().st_mtime for file in [HOME / "ui/fronts.html", *(HOME / "ui/src").rglob("*.*")]):
        print("Preparing the page, about 10 seconds.", flush=True)
        subprocess.run(["node", "-e", BUILD, str(BUILT)], cwd=HOME / "ui", check=True)
        # the same strict policy as the page of the app
        policy = re.search(r"<meta[^>]*Content-Security-Policy.*?>", (HOME / "ui/index.html").read_text(encoding="utf-8"), re.S)[0]
        made.write_text(made.read_text(encoding="utf-8").replace("<head>", f"<head>{policy}", 1), encoding="utf-8")
    return made


class Api:
    def __init__(self, answer: Path) -> None:
        self._answer = answer

    def data(self) -> dict | None:
        return json.loads(self._answer.read_text(encoding="utf-8")) if self._answer.is_file() else None

    def save(self, answer: dict) -> None:
        new = self._answer.with_name(self._answer.name + ".new")  # whole or not at all
        new.write_text(json.dumps(answer | {"at": datetime.now().isoformat(timespec="seconds")}, ensure_ascii=False, indent=1), encoding="utf-8")
        new.replace(self._answer)


def main(**more) -> None:
    """`more`: of the window, for who looks at it with a script."""
    # Read before anything opens: a wrong option, or --help, must not put a window on the screen.
    parser = argparse.ArgumentParser(description="Open the round about the fronts.")
    parser.add_argument("--answer", type=Path, default=HOME / "fronts-answer.local.json", help="where the choices are written")
    asked = parser.parse_args()
    import webview

    app.PAGE = build()
    os.environ["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = app.BROWSER
    app.ADDRESS = f"https://{app.HOST}/fronts.html"
    then = more.pop("then", None)
    window = webview.create_window("Ant Farm: como ver as frentes", **{"url": app.ADDRESS, "js_api": Api(asked.answer), "width": 1380, "height": 805, "min_size": (1180, 700), "maximized": not then, "background_color": "#1f1711"} | more)
    window.events.before_show += app.guard
    webview.start(then, window if then else None)


if __name__ == "__main__":
    main()
