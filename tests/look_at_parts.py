"""Opens a window with a nest seen by the parts of an invented project, to look at before it is built: python tests/look_at_parts.py

Not one of the checks, and nothing of the app: no record is read, no network is used. The page is built the first time, and
again only when the drawing changed. What the address of the page takes can follow: parts=14 tasks=9 pace=2 mode=light motion=little"""
from __future__ import annotations

import os
import re
import subprocess
import sys
from pathlib import Path

HOME = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HOME))
from ant_farm import __main__ as app  # noqa: E402

NAME, TITLE, BUILT = "parts", "Ant Farm: partes do projeto (inventado)", HOME / "ui/node_modules/.parts"  # look_at_depth.py has its own
BUILD = "import('vite').then((v) => v.build({ logLevel: 'error', build: { outDir: process.argv[1], emptyOutDir: true, rollupOptions: { input: process.argv[2] + '.html' } } }))"


def build() -> None:
    made = BUILT / f"{NAME}.html"
    if not made.is_file() or any(file.stat().st_mtime > made.stat().st_mtime for file in [HOME / f"ui/{NAME}.html", *(HOME / "ui/src").rglob("*.*")]):
        print("Preparing the page, about 10 seconds.", flush=True)
        subprocess.run(["node", "-e", BUILD, str(BUILT), NAME], cwd=HOME / "ui", check=True)
        # the same strict policy as the page of the app
        policy = re.search(r"<meta[^>]*Content-Security-Policy.*?>", (HOME / "ui/index.html").read_text(encoding="utf-8"), re.S)[0]
        made.write_text(made.read_text(encoding="utf-8").replace("<head>", f"<head>{policy}", 1), encoding="utf-8")


def main(**more) -> None:
    """`more`: of the window, for who looks at it with a script."""
    import webview

    build()
    os.environ["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = app.BROWSER
    app.PAGE = BUILT / f"{NAME}.html"
    app.ADDRESS = f"https://{app.HOST}/{NAME}.html?" + "&".join(word for word in sys.argv[1:] if "=" in word)
    then = more.pop("then", None)
    window = webview.create_window(TITLE, **{"url": app.ADDRESS, "width": 1380, "height": 805, "background_color": "#1f1711"} | more)
    window.events.before_show += app.guard
    webview.start(then, window if then else None)


if __name__ == "__main__":
    main()
