# tests

Python's own `unittest`, and the test runner that comes with Node; no other tool. What Node runs is started from Python,
by `test_kit.py` and `test_scene.py`.

- `test_records.py`: reading, estimate, limit, what waits and what is next, and the lock
  of the window on its page. Fixtures are written in the test and every value is invented.
- `test_asking.py`: each rule of what a request to the person must say, and its command.
- `test_land.py`: projects without a driver, every project at once, and that the invented example of
  the page has the same shape as the real answer. `Demo` in `test_records.py` gives it a project folder.
- `test_parts.py`: the parts of a project, what was delivered in each and the part of a task, and that the invented example of the page has the
  shape of the real answer. `Repository` makes a small git by itself, with no file on the disk, and nothing is fetched. Also the order in which the
  projects are read, and what is kept for the next window.
- `test_reports.py`: the researches of a project, from repositories it makes. `research.example.txt` is the example that the driver tests too: keep
  the two the same. Its name does not end as a document, because the paths it names are invented.
- `test_tasks.py`: every task of a project in its group, its text, and what the AI says of its own limit. GitHub and the
  program of the AI are stand-ins.
- `test_github.py`: what `fetch` and `look` make of an answer of GitHub: published, the checks, the branches, a list that is cut, a part that is
  missing. The answers are written in the test. A skipped test there is a fault that was found and not mended yet.
- `test_dev.py`: picks, queue and the agents' command, with a stand-in for the window. Derive a
  new class from `Shared`: it sets `ANT_FARM_SHARED`, so the real folder is never touched.
- `test_acts.py`: what a click does. GitHub is a stand-in, `GitHub`; the driver is a real process that the test writes. Derive
  from `Acts`, which sets the shared folder and answers the dialog. **Never point it, or `ant_farm/acts.py`, at a real project.**
- `test_verdicts.py`: whether a delivered task was useful: kept, changed, taken back, added up by part and by AI, and that a broken file stays.
- `test_failures.py`: the app's own failures, kept once each and without a private name. It turns the keeping on for itself: a test that runs
  `main` of the window must stand in for `failures.start`, or every test after it keeps them too.
- `test_desktop_icon.py`: the icon on the desktop, in a folder of its own and **never the real one**, what is said when the window cannot open, and
  the second double click. The message box is a stand-in: a real one would wait for a person.
- `draw_icon.mjs`: draws the icon of the app with the ant of the page, in Edge. Not one of the checks; run it by hand.
- `test_habits.py`: what was used in the window, only counted, that nothing else can be kept, and that its lists are the ones of the app.
- `test_measures.py`: the row of each finished task, the table that keeps them and its summary.
- `test_levels.py`: the level of four answers, a refused answer, and what a folder has and lacks, in folders it makes.
- `test_stumbles.py`: each kind of finding over and under its threshold, from kept rows, and what is said when nobody can tell.
- `test_triage.py`: the place of each open issue, the order between the places, and the notes. GitHub and git are stand-ins.
- `test_replay.py`: a past run played again by the real `Replay`: stage, clock, the wait between two starts, and what stays after `close`. A skipped
  test there is a fault that was found and not mended yet.
- `test_standard.py`: the example of `docs/driver.md` read as the window reads it, and what a project lacks.
- `kit.test.mjs`: the words, the order, the search and the contrast of the parts of the page. `test_kit.py` runs it, and is
  skipped without Node. Alone: `node tests/kit.test.mjs` (`--test` needs a second process, which fails under some shells).
- `window.test.mjs`: asking again and again, from what Python reads to what the scene draws, and the lines of a run. Also run by `test_kit.py`.
- `card.test.mjs`: the card of a task, the panels of a nest and the researches as React writes them, without a browser: what it says and which buttons it has. Also run by `test_kit.py`,
  and it needs `ui/node_modules`.
- `pictures.mjs`: pictures of the built page in Edge, for a pull request that changes `ui/`: `docs/workflow.md`. Not in `check.py`. Python is
  `stand_in.mjs`: a method that the page begins to call there needs an answer in it. Its `STATES` are what is seldom seen (empty, failed, old, waiting),
  each a small change of the example, some with clicks after it (`then`), in the smallest window, or the usual one (`wide`): one whose words do not show fails the run, so a change of those words on the page changes
  them there too. Its test, `pictures.test.mjs`, opens no browser, and `test_kit.py` runs it.
- `eye.mjs`: what `pictures.mjs` looks for in each view: words cut and not whole under the pointer, what is too small to click, parts that lie over
  each other or leave the window, a page that scrolls sideways. It fails nothing: the figure of each view is in the log of the run, the list in a
  file beside its picture. It does not see words drawn on a canvas. `eye.test.mjs` tests it with boxes written there, and `test_kit.py` runs it.
- `waiting.test.mjs`: the order and the minutes of what waits in all the projects, and where that is not known. Also run by `test_kit.py`.
- `fronts.test.mjs`: what a front says, what it touches, and what of the day is in none. How they look is in the states `fronts…` of `stand_in.mjs`. Also run by `test_kit.py`.
- `structure.test.mjs`: "Estrutura" without a browser: its rows, search, keys and words. The keys in a long list, and what changes while a folder is closed, are the
  state `structure` of `stand_in.mjs`; a search before the first reading ended, and the smallest window with a file open, are `structure-searched-too-soon`. Also run by `test_kit.py`.
- `management.test.mjs`: what "Gestão" says and how it is rounded: usual, few tasks, a part missing, nothing at all. Also run by `test_kit.py`.
- `test_settings.py`: what the person chose, kept between openings, and that a broken file stays. Uses `Shared` too.
- `places.test.ts`: where the projects, the chambers and their names go. Pure sums, no page. Run it alone: `node tests/places.test.ts`.
- `scene.test.ts`: from where the land is looked at, how far the ground goes, the helper when one of its jobs breaks, the
  ways in a nest, the life of a leaf there (nobody comes or goes in sight, no piece is made or lost), and how the ants walk and mind each other. No page; what a nest tells the page is
  heard with a canvas that draws nothing.
- `measure_window.py`: the same for the whole app, with 40 invented projects, or as many as it is told, and an invented GitHub. By hand too.
- `measure_scene.py`: memory and time of the drawing in the real window, hidden. Not one of the checks; run it by hand.
- `test_look.py`: the page takes its colors, letters, sizes and radii from `ui/src/tokens.css`, and has no word of English. What was
  outside before it is in its list `KNOWN`, which only shrinks.
- `test_repository.py`: nothing private in what git could publish, the policy of the page,
  and that these context files name paths that exist.
- `check.py`: every check in one command, with the limit of what the page loads at start and the names of
  what is loaded on demand. GitHub runs all of it; the hooks in `.githooks`, a part. Its test: `test_check.py`.
- `private_names.py`: finds the names of the list in a file, and in the commits a push would publish, and
  the personal addresses of who wrote them.
  Its test, `test_private_names.py`, makes its own repositories.

The one list is `denylist.local.txt` of the main checkout; a copy in a worktree is not read. Without it
the test fails when there is a `config.local.json` there or here, and is skipped when there is none:
a skip that says `NOTHING WAS CHECKED` means just that, and `-v` shows the reason of each skip. An empty list fails. It looks for whole words, so a
name written in another way passes.

Run the tests alone: `.\.venv\Scripts\python.exe -m unittest discover -s tests`
