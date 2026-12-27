"""The one command: the weight of the page at start, and a push that only deletes. The built page here is invented."""
import io
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import check


class Command(unittest.TestCase):
    def test_counts_all_that_was_built_but_what_is_loaded_on_demand(self):
        with tempfile.TemporaryDirectory() as folder:
            (Path(folder) / "assets").mkdir()
            for name, size in {"index.html": 1, "assets/index-a.js": 10, "assets/Chart-b.js": 100, "assets/Steps-c.js": 1000,
                               "assets/DevBar-d.js": 1000}.items():
                (Path(folder) / name).write_bytes(b"x" * size)
            self.assertEqual(check.loaded_at_start(Path(folder)), 111)

    def test_a_push_that_only_deletes_passes_at_once(self):
        with mock.patch("sys.argv", ["check.py", "--push"]), mock.patch.object(check, "run_tests") as tests, \
                mock.patch("sys.stdin", io.StringIO(f"(delete) {'0' * 40} refs/heads/x {'a' * 40}\n")):
            check.main()
        tests.assert_not_called()


if __name__ == "__main__":
    unittest.main()
