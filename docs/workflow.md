# How work is done

The rules of the code are in `AGENTS.md`; this is the way from an idea to `main`.

## Issues

- **Goal** (`goal`): an outcome with tasks under it as sub-issues. Closed by hand, when they are done.
- **Task** (`enhancement`) and **bug** (`bug`): what one pull request can close. Say what the forms in
  `.github/ISSUE_TEMPLATE` ask: the outcome, how one knows it is done, the files it touches.
- **Where it stands** is a second label: not looked at yet, may start, waits for the owner, will not be
  done. `gh label list` shows each with its meaning. An agent starts only what is marked as ready, and
  neither starts nor goes on with what waits for the owner.
- **Nothing private here either.** Issues, pull requests, branch names and commit messages will be public
  with the code, and no test looks at them.

## A change

1. Branch from `main` as `<type>/<issue>-<slug>`. One issue, one pull request; `main` changes
   in no other way.
2. The hooks are on (`README.md`, Set up). A commit runs the rules of the repository; a push runs every
   check, on a tree with nothing left to commit. Never skip a hook.
3. The same by hand, all of it: `.\.venv\Scripts\python.exe tests/check.py`
4. Fill in the pull request template, with `Closes #n`, or `Refs #n` for a goal.

## Merge

- **A reader that did not write the change reviews it:** a new session, given the issue and the change
  and not the author's opinion. The findings go in the pull request, each one corrected or answered.
- **An agent merges by itself** when `main` has been merged in, every check passes on the last commit,
  the findings are settled and nothing on screen changed.
- **The owner decides the rest.** For a change of look, the owner picks. A change to the rules
  (`AGENTS.md`, this file), to the checks (`tests/check.py` and its test, `tests/test_repository.py`,
  `.githooks`, `.github`) or to what may be published (`.gitignore`, the list of private names) waits for a yes.

## Documents

- A change and its document go in the same pull request. What goes where: `docs/AGENTS.md`.
- After a large change, a reader with no memory of the project answers questions about it from the files
  alone. What misled that reader is corrected in the files.

## Modules

- No dependency, option or abstraction without a need of today, written down: a dependency in
  `docs/decisions.md`, the rest in the pull request.
- When memory, processor or start time may move, measure before and after, and give both figures.
- What nobody uses is removed, in the same change that left it without use.

## Dependencies

Dependabot looks once a month (`.github/dependabot.yml`) and needs no issue. Its branch skips the hooks:
take it, run `npm --prefix ui ci` or install `requirements.txt` again, then run every check.

- **assistant-ui** stays at an exact version and comes in a pull request of its own. A build does not
  show that the step list broke (`ui/src/screens/AGENTS.md`): open a task in a replay and look.
- **pywebview** holds the lock of the window on its page. Read the decision about the private address in
  `docs/decisions.md` again, and open the window.
