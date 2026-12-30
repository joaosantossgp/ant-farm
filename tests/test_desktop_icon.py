"""The icon on the desktop, and the window opened from it. No test writes on the real desktop or opens a message box."""
import contextlib
import inspect
import io
import json
import os
import struct
import subprocess
import sys
import threading
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from ant_farm import __main__ as window
from ant_farm import desktop_icon, failures
from ant_farm.github import run
from test_dev import Page, Shared

ROOT = Path(__file__).resolve().parents[1]
READ = """[Console]::OutputEncoding = [Text.Encoding]::UTF8
(New-Object -ComObject WScript.Shell).CreateShortcut($env:LINK) | Select-Object TargetPath, Arguments, WorkingDirectory, IconLocation | ConvertTo-Json"""


class Icon(Shared):
    def test_the_command_puts_it_on_the_desktop_and_replaces_the_one_there(self):
        desktop = self.folder / "Área de Trabalho"
        desktop.mkdir(parents=True)
        for _ in range(2):
            with mock.patch.object(desktop_icon, "desktop", return_value=desktop), mock.patch.object(sys, "argv", ["ant_farm", "--make-icon"]), \
                    contextlib.redirect_stdout(io.StringIO()) as said:
                window.main()
            link = desktop / "Ant Farm.lnk"
            self.assertEqual((said.getvalue().strip(), list(desktop.iterdir())), (str(link), [link]))
        found = json.loads(run(["powershell", "-NoProfile", "-Command", READ], env=os.environ | {"LINK": str(link)}))
        self.assertEqual({name: value.lower() for name, value in found.items()}, {
            "TargetPath": str(Path(sys.executable).with_name("pythonw.exe")).lower(), "Arguments": "-m ant_farm",
            "WorkingDirectory": str(ROOT).lower(), "IconLocation": f"{ROOT / 'ant_farm' / 'ant-farm.ico'},0".lower()})

    def test_a_folder_that_the_shortcut_cannot_hold_is_refused(self):
        self.folder.mkdir(parents=True, exist_ok=True)
        with mock.patch.object(desktop_icon, "HOME", self.folder / "蟻"), self.assertRaisesRegex(RuntimeError, "cannot hold the folder"):
            desktop_icon.make(self.folder)

    def test_windows_says_where_the_desktop_is(self):
        self.assertTrue(desktop_icon.desktop().is_absolute())

    def test_the_file_has_the_usual_sizes(self):
        data = desktop_icon.ICON.read_bytes()
        count = struct.unpack_from("<HHH", data)[2]
        rows = [struct.unpack_from("<BBBBHHII", data, 6 + 16 * i) for i in range(count)]
        self.assertLessEqual({16, 24, 32, 48, 256}, {row[0] or 256 for row in rows})
        for *_, size, at in rows:
            self.assertEqual(data[at:at + 4], b"\x89PNG")
            self.assertLessEqual(at + size, len(data))

    def test_pywebview_still_takes_the_icon(self):
        import webview
        self.assertIn("icon", inspect.signature(webview.start).parameters)


class Start(Shared):
    def setUp(self):
        super().setUp()
        self.config, self.page = self.write("demo.local.json", '{"projects": []}'), self.write("index.html", "")
        self.boxes, self.opened = [], []
        for patch in (mock.patch.object(failures, "_config", None), mock.patch.object(failures, "PAUSE_S", 0),
                      mock.patch.object(threading, "excepthook", threading.excepthook), mock.patch.object(desktop_icon, "_box", self.boxes.append),
                      mock.patch.object(desktop_icon, "has_webview2", return_value=True), mock.patch.object(desktop_icon, "own_identity")):
            patch.start()
            self.addCleanup(patch.stop)
        self.addCleanup(self.settle)

    def settle(self) -> None:
        while failures._writing:
            time.sleep(0.01)

    def start(self, from_icon: bool, during=lambda: None) -> str:
        """Runs the app as Python would, up to where the window would be on screen. What it printed."""
        def create_window(*_, **__):
            self.opened.append(Page())
            self.opened[-1].events.before_show = mock.MagicMock()
            return self.opened[-1]

        webview = SimpleNamespace(settings={}, create_window=create_window, start=lambda icon: during())
        said = io.StringIO()
        with mock.patch.dict(sys.modules, {"webview": webview}), mock.patch.object(sys, "argv", ["ant_farm", "--config", str(self.config)]), \
                mock.patch.object(window, "PAGE", self.page), mock.patch.object(sys, "stderr", None if from_icon else said):
            try:
                window.main()
            except Exception as exc:
                desktop_icon.failed(type(exc), exc, exc.__traceback__)
            self.settle()
        return said.getvalue()

    def test_what_is_missing_is_said_in_a_box_or_printed_and_kept(self):
        def no_page():
            self.page = self.folder / "none.html"

        def no_config():
            self.config = self.folder / "none.local.json"

        def broken_config():
            self.config.write_text("{", encoding="utf-8")

        def no_webview2():
            desktop_icon.has_webview2.return_value = False

        def broken_import():
            window.address.side_effect = ImportError("No module named 'clr'")

        # what breaks, what the box says, what is printed, and whether a command still opens the window, whose page says it
        for breaks, words, printed, opens in ((no_page, "npm --prefix ui run build", "npm --prefix ui run build", False),
                                              (no_config, "Falta a configuração", "There is no none.local.json", True),
                                              (broken_config, "A configuração está quebrada", "cannot be read", True),
                                              (no_webview2, "Falta o WebView2", "Falta o WebView2", False),
                                              (broken_import, "requirements.txt", "ImportError: No module named 'clr'", False)):
            with self.subTest(breaks.__name__), mock.patch.object(window, "address", return_value=("", "")):
                self.config, self.page = self.write("demo.local.json", '{"projects": []}'), self.write("index.html", "")
                desktop_icon.has_webview2.return_value = True
                breaks()
                self.assertEqual((self.start(from_icon=True), self.opened), ("", []))
                self.assertEqual(len(self.boxes), 1)
                self.assertIn(words, self.boxes.pop())
                self.assertEqual([(entry["place"].split(":")[0], entry["count"]) for entry in failures.every()], [("ant_farm/__main__.py", 1)])
                said = self.start(from_icon=False)
                self.assertIn(printed, said)
                self.assertEqual((len(self.opened), self.boxes, "Traceback" in said), (int(opens), [], breaks is broken_import))
                self.opened.clear()
                failures.clear()

    def test_an_import_at_the_top_that_fails_is_said_too(self):
        script = ("import runpy, sys; from ant_farm import desktop_icon; desktop_icon._box = lambda words: print(ascii(words))\n"
                  "sys.modules['ant_farm.acts'] = None; sys.stderr = None; runpy.run_module('ant_farm', run_name='__main__')")
        done = subprocess.run([sys.executable, "-c", script], cwd=ROOT, capture_output=True, text=True, timeout=30, creationflags=subprocess.CREATE_NO_WINDOW)
        self.assertIn("Falta uma parte do programa", done.stdout)

    def test_an_error_after_the_real_pywebview_is_loaded_is_said_too(self):
        """pywebview puts streams of its own where `pythonw` has none, and then nobody could tell that there is no terminal."""
        said = self.folder / "said.txt"
        script = ("import sys\nfrom pathlib import Path\nconfig, page, said = map(Path, sys.argv[1:])\nsys.stdout = sys.stderr = None; sys.modules['clr'] = None\n"
                  "from ant_farm import __main__ as window, desktop_icon\n"
                  "window.PAGE, desktop_icon.has_webview2 = page, lambda: True\n"
                  "desktop_icon._box = lambda words: said.write_text(words, encoding='utf-8')\n"
                  "sys.excepthook, sys.argv = desktop_icon.failed, ['ant_farm', '--config', str(config)]\nwindow.main()")
        subprocess.run([Path(sys.executable).with_name("pythonw.exe"), "-c", script, str(self.config), str(self.page), str(said)], cwd=ROOT, env=os.environ | {"ANT_FARM_SHARED": str(self.folder)},
                       capture_output=True, timeout=60, creationflags=subprocess.CREATE_NO_WINDOW)
        self.assertTrue(said.exists(), "no box: the person double clicks and nothing happens")
        self.assertIn("pythonnet", said.read_text(encoding="utf-8"))

    def test_a_second_double_click_rings_and_opens_nothing(self):
        def again():
            self.assertEqual((self.start(from_icon=True), len(self.opened)), ("", 1))
            until = time.monotonic() + 5
            while not front.called and time.monotonic() < until:
                time.sleep(0.01)
            self.start(from_icon=False)  # a command opens its own
            self.assertEqual(len(self.opened), 2)

        with mock.patch.object(desktop_icon, "to_front") as front:
            self.start(from_icon=True, during=again)
            front.assert_called_once_with(self.opened[0])
            self.start(from_icon=True)  # the first one closed
        self.assertEqual((len(self.opened), self.boxes), (3, []))

    def test_each_config_has_its_own_bell_and_it_goes_with_its_window(self):
        first, was_open = desktop_icon.bell(self.config)
        other, other_open = desktop_icon.bell(self.folder / "other.local.json")
        same, same_open = desktop_icon.bell(Path(str(self.config).upper()))
        self.assertEqual((was_open, other_open, same_open), (False, False, True))
        desktop_icon.ring(same)
        self.assertEqual((desktop_icon.rung(other), desktop_icon.rung(first), desktop_icon.rung(first)), (False, True, False))
        for bell in (first, other, same):
            desktop_icon.let_go(bell)
        last, still_open = desktop_icon.bell(self.config)
        desktop_icon.let_go(last)
        self.assertFalse(still_open)

    def test_a_minimized_window_comes_back_as_it_was(self):
        page = SimpleNamespace(native=SimpleNamespace(Handle=SimpleNamespace(ToInt64=lambda: 7)))
        for minimized, shown in ((True, [mock.call(7, 9)]), (False, [])):
            with mock.patch.object(desktop_icon, "_user") as user:
                user.IsIconic.return_value = minimized
                desktop_icon.to_front(page)
                self.assertEqual(user.ShowWindow.mock_calls, shown)
                user.SetForegroundWindow.assert_called_once_with(7)


if __name__ == "__main__":
    unittest.main()
