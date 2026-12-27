# tests

Python's own `unittest`; no other tool.

- `test_records.py`: reading, estimate, limit, what waits and what is next, and the lock
  of the window on its page. Fixtures are written in the test and every value is invented.
- `test_repository.py`: nothing private in what git could publish, the policy of the page,
  and that these context files name paths that exist.
- `check.py`: every check in one command, with the limit of what the page loads at start. The hooks in
  `.githooks` run it. `test_check.py` tests how that weight is counted.

The test against private names needs `denylist.local.txt`; a worktree without one uses the list
of the main checkout. With neither, the test fails when there is a `config.local.json`, and is
skipped when there is none: `OK (skipped=1)` means that nothing was checked. It looks for whole
words, so a name written in another way passes.

Run the tests alone: `.\.venv\Scripts\python.exe -m unittest discover -s tests`
