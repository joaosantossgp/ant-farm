# tests

Python's own `unittest`, and the test runner that comes with Node; no other tool. What Node runs is started from Python,
by `test_kit.py` and `test_scene.py`.

- `test_records.py`: reading, estimate, limit, what waits and what is next, and the lock
  of the window on its page. Fixtures are written in the test and every value is invented.
- `test_land.py`: projects without a driver, every project at once, and that the invented example of
  the page has the same shape as the real answer. `Demo` in `test_records.py` gives it a project folder.
- `test_tasks.py`: every task of a project in its group, its text, and what the AI says of its own limit. GitHub and the
  program of the AI are stand-ins.
- `test_dev.py`: picks, queue and the agents' command, with a stand-in for the window. Derive a
  new class from `Shared`: it sets `ANT_FARM_SHARED`, so the real folder is never touched.
- `test_acts.py`: what a click does. GitHub is a stand-in, `GitHub`; the driver is a real process that the test writes. Derive
  from `Acts`, which sets the shared folder and answers the dialog. **Never point it, or `ant_farm/acts.py`, at a real project.**
- `test_standard.py`: the example of `docs/driver.md` read as the window reads it, and what a project lacks.
- `kit.test.mjs`: the words, the order, the search and the contrast of the parts of the page. `test_kit.py` runs it, and is
  skipped without Node. Alone: `node tests/kit.test.mjs` (`--test` needs a second process, which fails under some shells).
- `window.test.mjs`: asking again and again, and from what Python reads to what the scene draws. Also run by `test_kit.py`.
- `card.test.mjs`: the card of a task as React writes it, without a browser: what it says and which buttons it has. Also run by `test_kit.py`,
  and it needs `ui/node_modules`.
- `test_settings.py`: what the person chose, kept between openings, and that a broken file stays. Uses `Shared` too.
- `places.test.ts`: where the projects and the chambers go. Pure sums, no page. Run it alone: `node tests/places.test.ts`.
- `scene.test.ts`: from where the land is looked at, how far the ground goes, the helper when one of its jobs breaks, who works in
  a nest, and the life of a leaf in the nest by parts: nobody comes or goes in sight, no piece is made or lost. No page.
- `measure_window.py`: the same for the whole app, with 40 invented projects, or as many as it is told, and an invented GitHub. By hand too.
- `look_at_parts.py`: opens a window with the nest by parts, an invented project, to look at. Nothing of the app, not one of the checks.
- `look_at_structure.py`: the same for the three ways to see how a project is built (issue 44), with a bar to choose one. It reads this repository
  from git; the project of 5,000 files is invented. `structure.test.ts`: that no file is lost on the way, and that grains lie well.
- `measure_scene.py`: memory and time of the drawing in the real window, hidden. Not one of the checks; run it by hand.
- `test_repository.py`: nothing private in what git could publish, the policy of the page,
  and that these context files name paths that exist.
- `check.py`: every check in one command, with the limit of what the page loads at start and the names of
  what is loaded on demand. GitHub runs all of it; the hooks in `.githooks`, a part. Its test: `test_check.py`.
- `private_names.py`: finds the names of the list in a file, and in the commits a push would publish, and
  the personal addresses of who wrote them.
  Its test, `test_private_names.py`, makes its own repositories.

The one list is `denylist.local.txt` of the main checkout; a copy in a worktree is not read. Without it
the test fails when there is a `config.local.json` there or here, and is skipped when there is none:
`OK (skipped=1)` means that nothing was checked. An empty list fails. It looks for whole words, so a
name written in another way passes.

Run the tests alone: `.\.venv\Scripts\python.exe -m unittest discover -s tests`
