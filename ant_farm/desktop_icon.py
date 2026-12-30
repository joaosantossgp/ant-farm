"""The icon on the desktop, and what a window opened from it needs, because no terminal is behind it: an error is said in a message
box, and a second double click brings the open window to the front.

At the top it imports only what comes with Python: it has to say, too, that an import failed.
"""
from __future__ import annotations

import ctypes
import hashlib
import os
import sys
import winreg
from ctypes import wintypes
from pathlib import Path

HOME = Path(__file__).resolve().parents[1]
ICON = HOME / "ant_farm/ant-farm.ico"  # drawn by tests/draw_icon.mjs
# The paths go in as variables, so none of them can be read as code.
# shortcut: this object of Windows writes only the letters of the language of the computer and refuses a folder with others, use IShellLinkW when there is one
_MAKE = """$ErrorActionPreference = 'Stop'
$shell = New-Object -ComObject WScript.Shell
$link = $shell.CreateShortcut($env:ANT_FARM_LINK)
$link.TargetPath = $env:ANT_FARM_PYTHON
$link.Arguments = '-m ant_farm'
$link.WorkingDirectory = $env:ANT_FARM_HOME
$link.IconLocation = $env:ANT_FARM_ICON + ',0'
$link.Save()
if ($shell.CreateShortcut($env:ANT_FARM_LINK).WorkingDirectory -ne $env:ANT_FARM_HOME) { throw "the shortcut cannot hold the folder $env:ANT_FARM_HOME" }"""
_WEBVIEW2 = r"Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"  # where Microsoft says to look for it
_ALREADY_EXISTS = 183

_user = ctypes.WinDLL("user32")
_user.IsIconic.argtypes = _user.SetForegroundWindow.argtypes = [wintypes.HWND]
_user.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]
_kernel = ctypes.WinDLL("kernel32", use_last_error=True)
_kernel.CreateEventW.argtypes = [ctypes.c_void_p, wintypes.BOOL, wintypes.BOOL, wintypes.LPCWSTR]
_kernel.CreateEventW.restype = wintypes.HANDLE
_kernel.SetEvent.argtypes = _kernel.CloseHandle.argtypes = [wintypes.HANDLE]
_kernel.WaitForSingleObject.argtypes = [wintypes.HANDLE, wintypes.DWORD]


class CannotOpen(Exception):
    """The window cannot open. Its message says to the person what is wrong and what to do."""


def desktop() -> Path:
    """The folder that Windows says is the desktop, also when it was moved."""
    found = ctypes.create_unicode_buffer(wintypes.MAX_PATH)
    if wrong := ctypes.WinDLL("shell32").SHGetFolderPathW(None, 0x10, None, 0, found):  # 0x10: CSIDL_DESKTOPDIRECTORY
        raise ctypes.WinError(wrong)
    return Path(found.value)


def make(folder: Path) -> Path:
    """Put the icon in `folder`, in place of the one that is there."""
    from ant_farm.github import run

    link, python = folder / "Ant Farm.lnk", Path(sys.executable).with_name("pythonw.exe")
    if not python.exists():
        raise FileNotFoundError(f"there is no {python}")
    run(["powershell", "-NoProfile", "-NonInteractive", "-Command", _MAKE], env=os.environ | {
        "ANT_FARM_LINK": str(link), "ANT_FARM_PYTHON": str(python), "ANT_FARM_HOME": str(HOME), "ANT_FARM_ICON": str(ICON)})
    return link


def no_terminal() -> bool:
    """Whether it was opened from the icon: `pythonw` has nowhere to print."""
    return sys.stderr is None


def has_webview2() -> bool:
    for root, folder in ((winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node"), (winreg.HKEY_LOCAL_MACHINE, "SOFTWARE"), (winreg.HKEY_CURRENT_USER, "Software")):
        try:
            with winreg.OpenKey(root, rf"{folder}\{_WEBVIEW2}") as key:
                if winreg.QueryValueEx(key, "pv")[0] not in ("", "0.0.0.0"):
                    return True
        except OSError:
            pass
    return False


def failed(kind: type[BaseException], exc: BaseException, trace) -> None:
    """In the place of `sys.excepthook`: what ended the app is kept, and said where the person can see it."""
    if not isinstance(exc, Exception):  # Ctrl+C
        return sys.__excepthook__(kind, exc, trace)
    try:
        from ant_farm import failures
        if no_terminal() and failures._config is None:  # it failed before `main`, and the icon has no other config
            failures.start(HOME / "config.local.json")
        failures.caught(exc.with_traceback(trace))
    except Exception:  # what is broken may be that very import, and the person must still be told
        pass
    if not no_terminal():
        return print(exc, file=sys.stderr) if isinstance(exc, CannotOpen) else sys.__excepthook__(kind, exc, trace)
    if isinstance(exc, CannotOpen):
        words = str(exc)
    elif isinstance(exc, ImportError):
        words = (f"Falta uma parte do programa, ou ela está quebrada: {exc}\n\nNa pasta {HOME}, rode:\n"
                 r".\.venv\Scripts\python.exe -m pip install -r requirements.txt")
    else:
        words = (f"O Ant Farm parou por um erro: {kind.__name__}: {exc}\n\nPara ver onde foi, na pasta {HOME}, rode:\n"
                 r".\.venv\Scripts\python.exe -m ant_farm")
    _box(words)


def _box(words: str) -> None:
    _user.MessageBoxW(None, words, "Ant Farm", 0x10 | 0x10000 | 0x40000)  # an error, in front of the other windows


def own_identity() -> None:
    """Without it the taskbar puts the window under Python, with the icon of Python. Before the window is made."""
    ctypes.WinDLL("shell32").SetCurrentProcessExplicitAppUserModelID(ctypes.c_wchar_p("AntFarm.Window"))


# One window for each config. The first one holds a bell, an event of Windows with the name of its config, from before it is on screen.
# Windows takes the bell away with the process, so a window that was killed leaves none.


def bell(config: Path) -> tuple[int, bool]:
    """The bell of this config, and whether an open window has it already."""
    ctypes.set_last_error(0)
    found = _kernel.CreateEventW(None, False, False, "Local\\ant-farm-" + hashlib.sha1(str(config).casefold().encode()).hexdigest())
    if not found:
        raise ctypes.WinError(ctypes.get_last_error())
    return found, ctypes.get_last_error() == _ALREADY_EXISTS


def ring(bell: int) -> None:
    """Ask the window that has the bell to come to the front. Only who was just clicked may let another process do that."""
    _user.AllowSetForegroundWindow(-1)  # any process
    _kernel.SetEvent(bell)


def rung(bell: int) -> bool:
    """Whether it rang since the last time this was asked."""
    return _kernel.WaitForSingleObject(bell, 0) == 0


def let_go(bell: int) -> None:
    _kernel.CloseHandle(bell)


def to_front(window) -> None:
    handle = window.native.Handle.ToInt64()
    if _user.IsIconic(handle):
        _user.ShowWindow(handle, 9)  # SW_RESTORE: as it was. `restore` of pywebview would make a maximized window small
    _user.SetForegroundWindow(handle)
