# tests

Python's own `unittest`; no other tool.

- `test_records.py`: reading, estimate, limit, what waits and what is next, and the lock
  of the window on its page. Fixtures are written in the test and every value is invented.
- `test_repository.py`: nothing private in what git could publish, the policy of the page,
  and that these context files name paths that exist.
- `check.py`: every check in one command, with the limit of what the page loads at start and the names of
  what is loaded on demand. The hooks in `.githooks` run it. Its test: `test_check.py`.
- `private_names.py`: finds the names of the list in a file, and in the commits a push would publish.
  Its test, `test_private_names.py`, makes its own repositories.

The one list is `denylist.local.txt` of the main checkout; a copy in a worktree is not read. Without it
the test fails when there is a `config.local.json` there or here, and is skipped when there is none:
`OK (skipped=1)` means that nothing was checked. An empty list fails. It looks for whole words, so a
name written in another way passes.

Run the tests alone: `.\.venv\Scripts\python.exe -m unittest discover -s tests`
