"""The one command: the weight of the page at start, and what a push looks at. The built page and the names are invented."""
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

    def test_a_push_runs_the_fast_part_and_refuses_a_private_name(self):
        given = f"refs/heads/x {'b' * 40} refs/heads/x {'a' * 40}\n"
        with mock.patch("sys.argv", ["check.py", "--push"]), mock.patch.object(check, "run_tests") as tests, \
                mock.patch.object(check, "read_terms", return_value=["invented"]), mock.patch.object(check, "find_addresses", return_value=[]), \
                mock.patch.object(check, "find_in_push", side_effect=[[], ["a.md: term of line 1"]]):
            with mock.patch("sys.stdin", io.StringIO(given)):
                check.main()
            tests.assert_called_once_with("test_repository.py")
            with mock.patch("sys.stdin", io.StringIO(given)), self.assertRaisesRegex(SystemExit, "term of line 1"):
                check.main()
            tests.assert_called_once()

    def test_a_push_refuses_a_personal_address(self):
        given = f"refs/heads/x {'b' * 40} refs/heads/x {'a' * 40}\n"
        with mock.patch("sys.argv", ["check.py", "--push"]), mock.patch.object(check, "run_tests") as tests, \
                mock.patch.object(check, "read_terms", return_value=[]), mock.patch.object(check, "find_in_push", return_value=[]), \
                mock.patch.object(check, "find_addresses", return_value=["commit abc: a personal address in its author"]), \
                mock.patch("sys.stdin", io.StringIO(given)), self.assertRaisesRegex(SystemExit, "(?s)commit abc.*user.email"):
            check.main()
        tests.assert_not_called()


if __name__ == "__main__":
    unittest.main()
