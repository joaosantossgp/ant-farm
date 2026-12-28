"""How a small JSON file of ours is read and written: whole or not at all, one writer at a time, and a broken one stays."""
from __future__ import annotations

import json
import msvcrt
import os
import tempfile
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path

from ant_farm import shared

SIZE = 256 * 1024  # of a file, in bytes


def patiently(action: Callable, tries: int = 20):
    """`action`, tried again while Windows refuses it because another process has the file open."""
    for left in range(tries, -1, -1):
        try:
            return action()
        except PermissionError:
            if not left:
                raise
            time.sleep(0.05)


@contextmanager
def alone():
    """One thread of one process at a time. Windows frees the lock of a process that dies."""
    shared().mkdir(parents=True, exist_ok=True)
    with open(shared() / "lock", "ab") as file:
        patiently(lambda: msvcrt.locking(file.fileno(), msvcrt.LK_NBLCK, 1), tries=100)
        try:
            yield
        finally:
            msvcrt.locking(file.fileno(), msvcrt.LK_UNLCK, 1)


def surely(action: Callable):
    """`action`, ended even when the window closes meanwhile: the threads of pywebview die with it, and Python waits for
    one of a pool. So a click is not lost."""
    with ThreadPoolExecutor(1) as pool:
        return pool.submit(action).result()


def load(path: Path):
    """The JSON of a file. Raises OSError, or ValueError when it is broken or too large."""
    def start() -> bytes:
        with open(path, "rb") as file:
            return file.read(SIZE + 1)

    data = patiently(start)
    if len(data) > SIZE:
        raise ValueError(f"it has more than {SIZE} bytes")
    try:
        return json.loads(data.decode("utf-8-sig"))  # PowerShell writes the mark in front
    except RecursionError:
        raise ValueError("it is nested too deep") from None


def read(path: Path, empty, check: Callable):
    """What a file of ours holds, or `empty` when there is none. A broken one is never written over."""
    try:
        return check(load(path))
    except FileNotFoundError:
        return empty
    except ValueError as exc:
        raise ValueError(f"{path} cannot be read, and was left as it is: {exc}") from exc


def write(path: Path, value) -> None:
    """Whole or not at all."""
    data = json.dumps(value, indent=2).encode()
    if len(data) > SIZE:
        raise ValueError(f"{path.name} would pass its limit of {SIZE} bytes, so nothing was written. Shorten a text, or "
                         "take back what is no longer needed.")
    put(path, data)


def put(path: Path, data: bytes) -> None:
    """Whole or not at all, of any size."""
    # A killed write leaves its draft there, and it can name projects: git ignores this ending.
    handle, draft = tempfile.mkstemp(".local.json", dir=path.parent)
    try:
        with open(handle, "wb") as file:
            file.write(data)
            file.flush()
            os.fsync(file.fileno())
        patiently(lambda: os.replace(draft, path))
    except BaseException:
        os.unlink(draft)
        raise
