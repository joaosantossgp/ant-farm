# screens

The one screen: the land with every project, and the nest of the one the person goes into.

- `Home.tsx`: where the person is, what is open, the keys, and what covers the drawing.
- `Opening.tsx`: the scout that stands over the words while the projects are read for the first time.
- `Farm.tsx`: the drawing (`ui/src/scene`) with the cards and the names of parts, tasks and leaves in the boxes it gives.
- `AllTasks.tsx`: every task of a project, over the nest. `Limits.tsx`: the limit of each AI, always in the header, and the frame of a panel under it (`Corner`).
- `Day.tsx`: the day in one list, always at the left, on the land and in a nest. What goes in it, and in which order, is `ui/src/lib/day.ts`. During a replay it is still the day of now.
- `Desk.tsx`: the "Mesa", when the settings ask for it (`desk`): all that waits, the one that is open, and the keys 1 to 9, Enter and the arrows.
- `Request.tsx`: how a request to the person looks, one pattern for each kind, in the card and in the "Mesa". What it says is in `ui/src/lib/request.ts`.
- `Ideas.tsx`: the foot of the list of the day, where the person writes an idea and, in a nest, sees the ones told before. What is written is kept by project, and by itself on the land.
- `Reports.tsx`: the researches of a project, over the nest, opened by the search. One that is open is `report` in `Home.tsx`, for Esc to go back first. Each next step has "Virar tarefa" there, and says which task it became.
- `KeptFailures.tsx`: in the settings, whether the app keeps its own failures, and the way to delete them.
- `Management.tsx`: "Gestão", how the work of a project goes, over the nest, opened by the search. Its words are in `ui/src/lib/management.ts`.
- `NestBar.tsx`: the queue and the limit of a project, and what is in one of its parts. `Task.tsx`: one task, whole, beside the
  nest. `Deeds.tsx`: what a click does to it, and what became of the last one. **What is written and what came
  back are kept by project and task, not by card:** a card closes, and two projects have a task 5. `Steps.tsx`: its run, stage by stage.

**Something new goes in a place that exists, or takes the place of something** (`docs/design.md`, "Everywhere"): no new panel, button or screen without what leaves for it.

## What breaks silently

- **What the list of the day takes at the left is told to the drawing** (`margins` in `Home.tsx`), so that no chamber is dug under it. Its width follows the window and the letter alone.
- **Esc is one step back**, one at a time. A panel that closes itself with Esc stops the key; the rest is in `onKey`
  of `Home.tsx`, in the order of what lies on top.
- **`show` comes before `enter`:** the effects of `Farm.tsx` run in the order they are written. `fit` comes last: it measures the words that are in the boxes.
- **From the click on "Começar" on somebody is there:** `last` in `Home.tsx` is the click until the list of acts tells it. Without it the ants wait for the next look.
- **Weight:** `Steps.tsx` and the dev bar are loaded on demand. A normal `import` of either
  puts it back in every start.
- **`Steps.tsx` is the only file that uses assistant-ui.** Its read-only thread only keeps
  the end in sight, and the lines are drawn here, from `rowsOf` in `ui/src/lib/steps.ts`. The thread stops following when something with
  `aria-expanded` opens, and does not go on by itself where all of it fits: a new part that opens needs `useFollowing`,
  and a button that opens what somebody reads needs `data-group`, or the list moves under them. In a list longer than
  the card, a scroll to the end makes the thread follow again, also with a group open: `data-group` does not stop that.
- **Only a click acts**, and no other file calls `act` but `Home.tsx`. What waits for a yes shows what changed, its pull request and its commit
  before the button is there: without them there is no button.
- **The request on a card never becomes another by itself**: when it stops waiting, or asks something else, `Task.tsx` keeps what was there without its buttons, and a click brings what comes.
- **An answer goes back with the `conversation`, the `since` and the `version` of when the person began to write** (`isOlder` in `ui/src/lib/interview.ts`), never of a later look. The draft
  keeps the questions too: those in a comment can change while both stay the same. What was written stays until the answer arrived.
- **Unknown values:** each field that can be null has its own words here. A new one needs
  them too.

- **`ui/src/lib/usePoll.ts` asks for the tasks only while `AllTasks` is open.** Asking always would read 300 issues for each nest.

## Check

Look at the land and at a nest with a run (replay one), with nothing running, in a project without a driver, and
with GitHub failing: `--config failing.local.json`, a copy of the config with a repository that does not
exist, is enough. The name must end in `.local.json`, or git would publish it. Wording and look: `docs/design.md`.
