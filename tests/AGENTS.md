# tests

Python's own `unittest`; no other tool.

- `test_records.py`: reading, estimate, limit, what waits and what is next, and the lock
  of the window on its page. Fixtures are written in the test and every value is invented.
- `test_repository.py`: nothing private in what git could publish, the policy of the page,
  and that these context files name paths that exist.

The test against private names is **skipped** when `denylist.local.txt` is missing, and
says so: on a new machine, write that file first. It looks for whole words, so a name
written in another way passes.

Run: `.\.venv\Scripts\python.exe -m unittest discover -s tests`
