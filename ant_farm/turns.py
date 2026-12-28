"""Looks that are made beside, one at a time."""
from __future__ import annotations

import threading
from collections import deque
from collections.abc import Callable

from ant_farm import failures


class Turns:
    """A line with a thread of its own."""

    def __init__(self) -> None:
        self.waiting: deque[Callable[[], None]] = deque()
        self.lock = threading.Condition()  # who asks holds it while it looks at the line and puts something there
        threading.Thread(target=self._take, daemon=True).start()

    def put(self, look: Callable[[], None], first: bool = False) -> None:
        """At the end of the line, or in front of all that wait. One that waits already only moves to the front."""
        with self.lock:
            if look in self.waiting:
                if not first:
                    return
                self.waiting.remove(look)
            self.waiting.insert(0 if first else len(self.waiting), look)
            self.lock.notify()

    def _take(self) -> None:
        while True:
            with self.lock:
                self.lock.wait_for(lambda: self.waiting)
                look = self.waiting.popleft()
            try:
                look()
            except Exception as exc:  # the ones behind it still have their turn
                failures.caught(exc)
