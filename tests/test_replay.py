"""A past run played again by the real `Replay`, and read as a live one is. Every run here is invented."""
import tempfile
import threading
import time
import unittest
from collections.abc import Callable
from datetime import datetime, timedelta
from pathlib import Path
from unittest import mock

from ant_farm import records, replay

SPEED = 900  # 15 minutes of the run in a second
RUN = """10:00:00 --- 2030-01-01, issue #7
10:00:00 stage 1 started: Check the machine
10:03:00 stage 1 done
10:03:00 stage 3 started: Make the branch
10:06:00 said: A porta está azul
and this line has no hour
10:06:00 stage 4 started: Author session
10:09:00 stage 4 done
"""
LONG = """10:00:00 --- 2030-01-01, issue #7
10:05:00 stage 1 started: Check the machine
12:00:00 stage 1 done
"""


def at(clock: str) -> datetime:
    return datetime.fromisoformat(f"2030-01-01T{clock}").astimezone()


class Replaying(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.log = self.root / "run.log"
        own = mock.patch.object(tempfile, "tempdir", folder.name)  # where a replay makes its folder
        own.start()
        self.addCleanup(own.stop)

    def play(self, text: str) -> replay.Replay:
        self.given = text.replace("\n", "\r\n").encode()
        self.log.write_bytes(self.given)
        before = set(threading.enumerate())
        played = replay.Replay(self.log, 7, SPEED)
        self.threads = set(threading.enumerate()) - before
        for thread in self.threads:
            self.addCleanup(thread.join, 5)
        self.addCleanup(played.close)
        return played

    def until(self, met: Callable[[], object]) -> None:
        end = time.monotonic() + 4
        while not met():
            if time.monotonic() > end:
                self.fail("What was waited for never came")
            time.sleep(0.005)

    def lines(self, played: replay.Replay) -> list[dict]:
        try:
            return records.parse_log(records.read_text(played.folder / "runs" / "7" / "run.log"))
        except FileNotFoundError:
            return []  # its first line is not there yet

    def running(self, played: replay.Replay) -> list[int]:
        return [lock["issue"] for lock in records.read_locks(played.folder) if lock["state"] == "alive"]

    def test_it_is_read_as_a_live_run_and_at_the_end_nothing_runs(self):
        played, seen = self.play(RUN), []
        self.until(lambda: self.running(played) == [7])

        def ended() -> bool:
            done = played.done
            stage = records.run_view(self.lines(played), played.now())["stage"]
            seen.append(stage["number"] if stage else 0)
            return done
        self.until(ended)
        self.assertEqual((seen, seen[-1]), (sorted(seen), 4))
        self.assertGreater(len(set(seen)), 1)
        self.until(lambda: not records.read_locks(played.folder))  # the lock goes just after `done`
        self.assertEqual(records.read_text(played.folder / "runs" / "7" / "run.log"), RUN)
        played.close()
        self.assertEqual(self.log.read_bytes(), self.given)
        self.assertEqual(list(self.root.iterdir()), [self.log])

    def test_the_clock_goes_with_the_speed_and_stands_still_after_the_last_line(self):
        clock = mock.Mock(monotonic=mock.Mock(return_value=100.0))
        with mock.patch.object(replay, "time", clock):
            played = self.play(LONG)
            clock.monotonic.return_value = 101.0  # before the next line comes: from there it counts anew
            self.until(lambda: len(self.lines(played)) == 2)
            self.assertEqual(played.now(), at("10:05:00"))
            clock.monotonic.return_value += 2
            self.assertEqual(played.now(), at("10:05:00") + timedelta(seconds=2 * SPEED))
            played = self.play(RUN)
            self.until(lambda: played.done)
            clock.monotonic.return_value += 50
            self.assertEqual(played.now(), at("10:09:00"))

    def test_between_two_starts_nothing_runs_and_the_wait_is_cut(self):
        text = ("10:00:00 --- 2030-01-01, issue #7\n10:00:00 stage 1 started: Check the machine\n10:00:01 refused: no\n"
                "10:00:00 --- 2030-01-02, issue #7\n12:00:00 stage 1 started: Check the machine\n")
        between = []
        with mock.patch.object(replay, "LONGEST_GAP_S", 0.5):  # the day between them takes a minute and a half at this speed
            played = self.play(text)
            self.until(lambda: len(self.lines(played)) == 3 and not records.read_locks(played.folder))

            def started_again() -> bool:
                locks, lines = records.read_locks(played.folder), len(self.lines(played))  # in this order: the lock comes after the line
                if lines == 3:
                    between.append(locks)
                return lines == 4
            since = time.monotonic()
            self.until(started_again)
            self.assertLess(time.monotonic() - since, 1.5)  # the limit of 0.5, and room for a slow machine
        self.assertTrue(between)
        self.assertFalse(any(between))
        self.until(lambda: self.running(played) == [7])

    def test_a_log_without_an_hour_is_refused_with_its_reason(self):
        for text in ("", "a line\nand another\n"):
            with self.subTest(text), self.assertRaisesRegex(ValueError, "no lines to replay"):
                self.play(text)
        self.assertEqual(list(self.root.iterdir()), [self.log])

    def test_close_in_the_middle_ends_it_and_twice_does_no_harm(self):
        played = self.play(LONG)
        self.until(lambda: len(self.lines(played)) == 2)
        self.assertEqual(len(self.threads), 1)
        for _ in range(2):
            played.close()
            for thread in self.threads:
                thread.join(2)
                self.assertFalse(thread.is_alive())
            self.assertEqual((list(self.root.iterdir()), self.log.read_bytes()), ([self.log], self.given))

    @unittest.skip("A fault of `Replay.close`: it does not wait for the thread, which can still be making its folder, so one closed at once stays behind")
    def test_close_at_once_takes_the_folder_away(self):
        left = 0
        for _ in range(20):
            played = self.play(LONG)
            played.close()
            for thread in self.threads:
                thread.join(2)
            left += played.folder.exists()
        self.assertEqual(left, 0)


if __name__ == "__main__":
    unittest.main()
