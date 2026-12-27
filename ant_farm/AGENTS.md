# ant_farm

The Python side: opens the window, reads the records and GitHub, and gives the page one
object, the board. It writes nothing in a followed project.

## Where to enter

- **Window and methods of the page:** `__main__.py`. `Api.read` is what the page calls
  every few seconds.
- **The board:** `Project.board` in `board.py` puts the sections together and decides:
  what waits, what comes next, what was published.
- **One file of the records:** `records.py`. Its first lines describe the format.
- **GitHub:** `fetch` in `github.py`, run in a thread by `Project.look_at_github`.
- **Replay:** `replay.py` writes a past log little by little in a temporary folder and
  lends its clock. The rest of the code reads it as a live run.

## What breaks silently

- **The driver's files:** a plain `open` makes the driver's own replace or delete fail
  while it lasts. Read through `read_text`, and never open the saved state of the
  issue that runs: there even `read_text` is in the way.
- **The clock:** a replay has its own. Use the `now` that is passed on, not
  `datetime.now()`, for anything about a run.
- **A console that flashes:** start every process through `run` in `github.py`.
- **Memory:** an import at the top of a file is paid at every start. `replay.py` is
  imported only by `Api.replay_start`.
- **The page's types:** nothing compares a field here with `ui/src/lib/bridge.ts`.
  Change both.

## Check

`tests/test_records.py`. For a new rule, also compare the screen with the raw file by
hand. Sources, age and failure of each figure: `docs/data-sources.md`.
