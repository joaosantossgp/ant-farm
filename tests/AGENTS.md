# tests

Python's own `unittest`; no other tool.

- `test_records.py`: reading, estimate, limit, what waits and what is next, and the lock
  of the window on its page. Fixtures are written in the test and every value is invented.
- `test_repository.py`: nothing private in what git could publish, the policy of the page,
  and that these context files name paths that exist.

The test against private names needs `denylist.local.txt`. Without it the test fails when there
is a `config.local.json`, and is skipped when there is none: `OK (skipped=1)` means that
nothing was checked. It looks for whole words, so a name written in another way passes.

Run: `.\.venv\Scripts\python.exe -m unittest discover -s tests`
