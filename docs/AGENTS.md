# docs

What the code cannot say. One home for each fact: link to it from elsewhere.

- `decisions.md`: a choice, its date and its reason. Add to it; mark an old one as replaced.
- `data-sources.md`: each figure on screen, where it comes from, how old it can be and what
  shows when it fails. Change it in the same commit as the reading.
- `driver.md`: the standard between a project, its driver and the window, two pages at most. What it says of a file must hold
  for `driver-example`, which the tests read. A change that an older side would misread takes a new version (`VERSION` in `ant_farm/records.py`).
- `workflow.md`: from an issue to `main`: checks, review, who may merge, dependencies.
- `design.md`: the rules of look and words in use.
- `choices.md`: what the owner chose and turned down in the look, one line each. Add only what the owner said.

No plans, tasks or states: those are GitHub issues. Check: `tests/test_repository.py`
fails when a file names a path that is gone.
