# lib

What the screens share and does not draw.

- `bridge.ts`: the only way to Python, and the types of what comes back. No screen uses
  `window.pywebview`. Nothing checks these types against `ant_farm/`: change both.
- `poll.ts` and `usePoll.ts`: asking Python again and again. A slow answer never lands on a newer one, the last good
  one stays with its age, and nothing is asked while the window cannot be seen.
- `farm.ts`: from what Python reads to what the scene draws: which part, which state, who is called. What nobody noted is null there too.
- `land.example.json`: an invented answer of `land`, with every state. Only the tests load it. `tests/test_land.py` holds its shape and Python's together: a change goes in the three.
- `parts.example.json`: four invented `parts` of a board: read, old, not read yet, and without git. `tests/test_parts.py` holds its shape and Python's together.
- `acts.example.json`: an invented answer of `acts`. `tests/test_acts.py` holds its shape, and that every code Python says is in `bridge.ts`.
- `projects.ts`: what a project says in Portuguese, its state, order and search. These two import values only
  by names with their ending, so that Node can test them.
- `acts.ts`: what an act says in Portuguese, and which one a card tells, for how long, which refused starts a nest says, and which of the tasks that wait shows. A new code of `bridge.ts` needs its words here: `tests/kit.test.mjs`.
- `waiting.ts`: what waits for the person in all the projects: its order, about how many minutes it takes, and where that is not known. No React in it: `tests/waiting.test.mjs`.
- `day.ts`: what the list of the day holds, of all the projects or of one: its order, its counts, and what nobody read. No React in it: `tests/day.test.mjs`.
- `fronts.ts`: what the fronts of a project say beside its nest: the blocks of the bar, whether one is stuck, the chambers it touches, what of the day is in none, and what was not read. No React in it: `tests/fronts.test.mjs`.
- `request.ts`: from what waits to what the person reads: its kind, title, parts, what lacks and what can be clicked. No React in it: `tests/waiting.test.mjs`.
- `management.ts`: what "Gestão" says of the finished tasks of a project, how it is rounded, and what was not read. No React in it: `tests/management.test.mjs`.
- `interview.ts`: the steps of an answer to one question or to several: which is on the card, what is open, "Decidir o resto", and the text that is sent. No React in it.
- `look.ts`: how the person likes the page, on the root of the page and kept by Python (`ant_farm/settings.py`).
  `tests/test_settings.py` holds the values of both together.
- `keep.ts`: how each choice is read and sent, only what changed. No React in it, so that Node can test it.
- `failures.ts`: what an error of the page tells Python, which `ui/src/main.tsx` hears. One that Python raised is not told again (`fromPython` in `bridge.ts`).
- `steps.ts`: from the steps of a stage to the lines of its list, with the commands between two sentences as one, but one that failed.
- `format.ts`: dates and times, in the time of this computer.
- `prototypes.ts` and `usePrototypeVariant.ts`: how a question with variants is declared,
  and which one is on. The type keeps fields that no code here reads yet, for the dev
  tools to come.

Check: `npm --prefix ui run build`, `tests/kit.test.mjs` and `tests/window.test.mjs`.
