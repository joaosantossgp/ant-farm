# The standard: a project, its driver and the window

Ant Farm lets one person deliver much more with autonomous agents. It makes it easy to manage projects, to create agents, and
to hand them the making and the running of the work, and it shows what is happening and what was delivered.

Every new feature must pass one question: does it let more be delivered with less of the person's time, and can the person see
it in the app, in the management of the project?

A **driver** is the program that takes a task from an issue to a merged pull request, with whatever AI it likes. This page is all
that it and the window agree on, the same for every project. This is **version 1**. What each project lacks:
`python -m ant_farm --check-projects`. The invented project in [driver-example](driver-example/config.json) follows it, and
`tests/test_standard.py` reads it with the code of the window.

## What a project gives

- **Its entry in the config**, each key as in `docs/data-sources.md`. With a driver: `records`, `worktrees`, `stages`, and `driver`,
  the command that opens it: the whole path of an `.exe`, then its arguments, with `{issue}` where the number goes. It runs in
  the `root` of the project. The number is all that the window puts in. Optional: `queue`, the command that opens "The queue that goes on by itself",
  below, a list like `driver` with nothing to fill in. Without it the project has no switch.
- **Its labels**: which one waits for the person, which one may start, which prefix an issue has exactly once, which says priority.
- **Records that git ignores**, in a folder of their own. The folder must exist before the first start: without it the window
  cannot know that no run waits, and starts nothing. They hold titles, prompts and paths, and never go to GitHub.
- **Who may let work in.** The driver merges alone only what the project allows, and holds everything else, green, for the person.
  `publishes` in the config says in words what each label makes of a merge, for the dialog that asks.
- **Where its work lands**, for the parts in its nest: a section in each issue that names the files it touches (`file_sections`), and, when the
  folders do not say it well, `parts`. Both are optional.
- **How each task is called for the person**, in a section of its issue. Optional: without it the window shows the title of the issue.

      ### Em português

      Nome curto da tarefa
      Uma frase que diz o que muda para a pessoa.

  The first line that is not empty is the name, 80 characters at most, and the next one the sentence, 200 at most: the window does not refuse a longer one,
  it only cuts it on the screen. Any level of heading will do. A section in a block of code or in a comment that GitHub hides does not count. Both lines are
  shown as text, with no Markdown.
- **One check** that ends with 0 when the work is good. The driver runs it; the window only sees the checks on GitHub.
  A project that has none there says `ci: false`: then `held` is the word of the driver that the check and the review passed.

## What the driver leaves to be read

In the folder of the records. Times in the logs are of this computer. A file is replaced whole (written aside, then renamed), and the
window never holds one open against the driver.

| File | What is in it | What may be missing |
|---|---|---|
| `<records>/standard.json` | `{"version": 1}`, written at each start. With a queue, also `at_once`: the most tasks that it runs at the same time. With `"requests": 1` it says that it writes every part of "A request", below, and gives one that lacks a part back to its agent | The whole file, until the first start: it counts as 1. `at_once`: 1. Without `requests` the window still says what each request lacks |
| `<records>/pictures/<issue>/<file>` | The pictures of a request, 4 MB each at most | All of it |
| `run.lock` | `{"pid", "issue"}` while the driver works; `issue` is 0 while it picks one. Taken before anything else, gone at the end | No file: nothing runs. A `pid` that is gone: it died |
| `run-<number>.lock` | The same, by the same rules, of each further run at the same time, as `run-2.lock`. It can be there alone, after the run of `run.lock` ended. The window shows every one, whatever the number, and a task that two files name once. Part of version 1 on purpose, though a window from before 2026-12-28 misreads it: update the window first (`docs/decisions.md`) | All of them: a driver with one run at a time never writes one |
| `runs/<issue>/run.log` | What the agent does, says and thinks: below. Lines `HH:MM:SS text`. Each start opens with `--- YYYY-MM-DD, issue #N`; then `stage N started: <name>` and `stage N done`. Stages 1 and 2 only look whether it can start: past them, it has the task. Stage 3 makes its branch and its work folder, once for each run: with it the window forgets what the log says of a run that was discarded | A start refused before the log was opened |
| `runs/<issue>/state.json` | A run that is not over, and only that | |
| `ledger.jsonl` | One line for each run that ended | The whole file, until the first run ends: nothing was delivered yet |
| `queue.log` | `--- <instant>`, then why that queue ended | The whole file |
| `<records>/queue.json` | What the queue that goes on by itself does now: below | The whole file: no such queue is there |

**What the agent does, says and thinks** goes in `run.log` as it happens, each on one line. All of it is optional:

- `said: <sentence>` and `thought: <sentence>`: what it tells and what it reasons, in the language of the person, 600 characters at most.
  With them the window opens on the sentences, and what lies between two of them is one folded line.
- `<tool> <detail>`, as `Edit src/door.py`: a command. `refused: <tool> <why>`, after the line of the command: it was not let through.
- `model: <id>`: which AI works from here on. Without it the window takes the `ai` of an earlier run of the task, and with neither says that nobody told.

**A start refused for the plan limit** says so in `run.log`, before stage 3 and with no other `refused:` line:
`refused: 84% of the 5-hour Claude quota is used (cap 80%)`, or `7-day`. The window then keeps the start in its line and opens the
driver again when the limit renews. The newest `cap` is how it knows, before a click, that a start would wait. May be missing: the line, and
the refusal is one like any other; `(cap N%)`, and nothing is said before the click.

**A start refused because one more run has no room now** says so there too, before stage 3 and with no other `refused:` line, up to 60 seconds after
it was opened. The window knows each by a few of its words, and any other refusal of a start ends it:

- `refused: it shares src/door.py with #12, which runs`, by "shares": the task touches a file of one that runs.
- `refused: every place is taken`, by "place is taken": as many run as the driver takes.
- `refused: 512 MB of memory is free, and a further run needs 700`, by "memory".

The act goes back to the line, and the driver is opened again when a task that ran then in the project ends, or half an hour later; for the memory, 5 minutes later;
for a shared file or a place, when no task runs there any more, a minute later.

**The state of a run:** `issue`, `title`, `stage`, `worktree`. The rest may be missing, or null:

- `stopped`: why it stopped. With `stopped_machine` true nobody has to answer, and a new start goes on. Else it waits for the person.
- `held`: it is green and only waits for the yes; `pr` is its pull request, from a branch of the repository itself. The window lets in none from a fork.
- `question`: `text`, `options` with a `name` and a `meaning` each, and, or null, the `recommended` name and the `why`. One that lost one of these
  is not shown as a question. The other parts are in "A request", below.
- `request`: the parts of "A request" for a run without a question, `held` or stopped with a doubt. A `held` run is judged by it alone, whatever `question` still says.
- `conversation`: the id of the talk with the agent that stopped. An answer goes back with it.
- `branch`: the branch of the run. The window does not use it yet: "A research", below.
- `owner_asked`: the label that waits reached GitHub. When it is gone from there, the person said go on.

**A branch called `<type>/<number>-...`**, and a `git fetch` after each merge: by the first the window knows which part of the project a task
works on, and by the second, without the network, what was delivered in each. Without them it goes by the text of the issue, and by what is fetched later.

**A request** is all that asks something of the person. They never saw the task, so it says everything, in plain Portuguese, each part in one
line of at most 200 characters:

| Field | What it says |
|---|---|
| `what` | What it is about, in one sentence |
| `changes` | What changes for the person |
| `otherwise` | What happens if they do not choose |
| `options` | Of a question: two or more, and the `meaning` of each is its consequence. Of a `request` the window has them: `let_in` and `change` for a held run, `go_on`, `answer` and `later` for one that stopped |
| `recommended`, `why` | Which one the agent would take, and the reason. Always both |
| `seen` | true when it is about something that is seen, and then there is a picture; else false |
| `pictures` | A list of `{"file": "porta.png"}`: a png, jpg or webp in `<records>/pictures/<issue>/`, never a path. Optional in each: `name`, as "Antes" and "Agora", and `spot`, the part it is about, as `[left, top, width, height]` from 0 to 1. The window lights that part and darkens the rest. An option can have its own `picture`, a file name too |
| `kind` | Optional, for a question: `look`, alternatives to see; `research`; `final`, what cannot be undone, which takes a second click |

    {"text": "Qual cor fica na porta?", "what": "A porta da loja vai ser pintada de novo.", "changes": "A cor que se vê da rua.",
     "otherwise": "A porta fica como está, e as outras tarefas seguem.", "seen": true,
     "pictures": [{"file": "porta.png", "name": "Hoje", "spot": [0.4, 0.2, 0.2, 0.6]}],
     "options": [{"name": "Azul", "meaning": "Igual ao resto da loja"}, {"name": "Vermelho", "meaning": "Chama mais atenção"}],
     "recommended": "Azul", "why": "Os clientes conhecem a loja por ela."}

**The driver checks it before it asks**, with no AI: `python -m ant_farm.asking FILE`, from the root of Ant Farm, on a file with the question, a list
of them, or the `request`. It ends with 0 when it is whole, else with a line for each thing that is wrong: a part that is missing or too long, a number
of a task, a commit, a path, an address, code, a word of the trade (`commit`, `branch`, `merge`, `pull request`, `driver`, `issue`, `label`,
`checks`), a text that does not read as Portuguese, a part that says nothing (`-`, `TBD`, less than two words), more than 8 questions, a
"?" outside `text`: an example must not read as one more question. **It gives these lines back to the agent that wrote the request, and asks the person nothing**
until it is whole. The window makes the same check. One that lacks a part never counts as ready to decide: its card says what nobody explained, still opens
and still takes an answer, and offers first to ask for a better one.
The person reads its question all the same, as it was written.

**A line of the ledger:** `issue`, `started`, `ended`, and `result`, which is `merged` when the driver merged it itself and begins so
when somebody else did: a run merged by hand gets its line at the next start, and that is how the window knows. May be missing: `title`, `pr`, `ai`, `usage.cost_usd` (of the issue so far), `quota_before` and `quota_after`
(the used share of `five_hour` and `seven_day`, from 0 to 1). Without them the window says "not known", never zero.

**What a run took**, in the same line. All of it may be missing or null, which is "not known". It is of that start only, so the lines of one
task add up, while `usage` is of the issue so far:

- `stages`, in the order they ran, the same stage again after a correction: `stage`, `kind` (of the session, stage 4), `seconds`; `quota_start` and
  `quota_end`, the first and the last reading of its sessions, as in `quota_before`; `checks_s` and `review_s`, the waits inside stage 7;
  `other_runs`, the most that lived meanwhile, on any project, also one that only waits: above 0, the points of the limit are not of
  this task alone, and at 0 a chat can still have used some; `peak_mb` and `peak_private_mb`.
- `memory`: `free_start_mb`; `peak_mb` (what is in memory, where what two programs share counts twice) and `peak_private_mb`, the peaks of the driver
  and all that it started. It looks every few seconds: a shorter burst can be missed.
- `change`: `files`, and the lines `added` and `removed`, of the whole pull request: the newest line counts, and they do not add up. `labels` of the issue at the start.
- `refused`: how many calls of each tool were not let through, by the name of the tool.
- `reviews`, one for each commit that a review session judged: `head`, `must_fix`, `should_fix`, `nice_to_have`, null when it gave no verdict, and
  `usage`, with the keys of the other `usage`. A review is in one line only.

## A research

Optional. A task can end in a research in place of code: one file `docs/research/<YYYY-MM-DD>-<subject>.md`, the subject in small letters, digits and
hyphens, 256 KB at most. `ant_farm/reports.py` reads it from the main branch, as the last `git fetch` left it, by these headings:

    # Título

    ## Em português, para decidir

    ### Título

    O título em português

    Um ou mais parágrafos curtos.

    ### Pergunta

    Qual dos dois fica?

    - **Nome da opção**: o que significa
    - **Outra opção**: o que significa

    Recomendada: Nome da opção. Por quê, em uma frase.

    ### Próximos passos

    - Título de uma tarefa: o que muda quando ela fica pronta

Only the title of the file is needed. The one under the first `### Título` is a single line, and the window shows it in place of the other. A question has 2 to 6 options with different names, and the recommended one is among them: else it is shown as text, with
nothing to choose. The title of a step has no colon. What comes after this part is free. A driver may ask for more than this.

**A next step becomes a task with a click of the person:** the window files one issue in the `repo` of the config, with the title of the step, and as its
text what changes and the name of the file. No AI writes it. It gets the label `new` of the config, when there is one, and never `ready`: somebody
plans it first. The window asks the driver for nothing, and does not plan, change or close the issue. A mark in its text that GitHub does not show,
`<!-- ant-farm-step:... -->`, says which step it was: **leave it there**, or the same step can be filed again. A step whose words change is another one.

**What tells that a task is a research:** the label `research` of its issue, and in the state of its run a `branch` that is `research/<number>-...`.
The window does not use either yet. In `run.log`,
`WebSearch <what was looked for>` and `WebFetch <address>` are commands like the others. All of it may be missing.

## What the window may ask

Only after a click of the person, for one task. There are two ways to ask the driver, and no other but the queue, below.

**It opens the driver for a task.** That means: start it, or go on with its saved run. **For a run that is held, it is the yes for the
merge**, unless an answer waits for that run. So the window opens it for a held run only after the person said yes in a dialog of
Windows, and right after it saw on GitHub that the head is still the commit that was shown. The driver makes all its checks again.
The window opens it only while fewer runs live than `at_once` in the config allows, in the project and on the computer, and one that was just
opened counts. The driver looks for itself, and refuses before stage 3 when there is no room (above). **Two limits of version 1:**

- The driver does not get the commit. What is pushed between that look and its merge, which can take many minutes of checks, can go in with the yes.
- The driver keeps the yes, and the run is no longer `held`. If it stops before the merge (the machine failed, a limit was reached), a later
  start of the task goes on to the merge **with no dialog, whatever the head is by then**. Only an answer or new work of the agent ends that yes.

**It leaves a command**, `commands/inbox/<id>.json`, with a new `id` that is also its name, as in the
[example](driver-example/logs/commands/inbox/20300108T100500.000000Z-0a0a0a02.json):

- `stop`: the run of `issue` ends as soon as it can, keeps its work and waits for the person. Any other run leaves the command where it is.
- `answer`: `text` goes to the `conversation` of a run that waits. It is **never** a yes: the driver forgets an older one when it takes it.

The driver takes a command by moving it to `commands/taken/<id>.json`, each id once. It answers with the same fields and `result` (`done` or
`refused`), `why` and `at` in `commands/receipts/<id>.json`, and only then takes away the one in `taken`. It answers every command, also one
that came too late, and may delete what is older than 30 days. `version` is the one of the standard: another is refused.

A task without a run has no driver to answer to: the answer is a comment on its issue, and then the label that waits goes away.
When the person asked for a better request, the comment says so and the label stays: write the request again, in a new comment.

An answer goes 10 seconds after its click, or when the window closes, which takes 10 seconds more at most: until then the person can call it back. To a run that is a command that lies
in `inbox` and may be gone again, and no driver is opened for it before.

**Such a task can ask with options too**, in a comment with this block, whose fields are those of `question` in the state of a run, with the parts of
"A request", which are left out here:

    ```question
    {"text": "Which door?", "options": [{"name": "Blue", "meaning": "As the house"}, {"name": "Red", "meaning": "It stands out"}],
     "recommended": "Blue", "why": "It is the one of the house"}
    ```

In place of the one, the block may hold a list of 1 to 8 of them, `[{...}, {...}]`: the window shows one at a time, in their order, and sends all the
answers in one comment. The state of a run holds one question, never a list.

It counts only in the newest comment by somebody who may write in the repository, once and whole, each question of a list too, and with
at most 8,000 characters in their `text` together, because the answer quotes it: else the task shows as one with only the label. The answer begins
with the text of the question, quoted. To a list, each answer comes under its question,
`Question 2 of 5`, and a last line names the ones whose option was taken from the recommendation and not chosen by the person. A new question needs
the label to be put on again: after an answer it is gone.

| The window says | Start, let in | Stop, answer |
|---|---|---|
| Sent | It is in the line of the computer, or opened and before stage 3. Also refused only for want of room, or a start only for the plan limit, for up to a day from the click | No receipt yet |
| Done | Its log got to stage 3 or beyond, or the ledger has a new line of the task that begins with `merged` | The receipt says so. A comment: GitHub took it |
| Refused, and why | What it saw had changed, or the driver ended before stage 3 | The receipt says so. Or the driver took it and is gone without one, 5 minutes later, or at once for a stop when the task runs again: what it did nobody knows |
| Not known | The driver is open for 2 minutes and says nothing | The driver died with it, or GitHub did not answer |

What is not known is looked for again, and is never sent twice. After a refusal a new click is a new act.

## The queue that goes on by itself

Optional. The person turns it on once, and the driver starts the ready tasks one after the other, also with the window closed, until it is turned off or
until the limit. Which task comes next is a rule of the driver, and no AI is asked. It lets nothing in that the driver would not let in alone.

**What the person wants:** `<records>/commands/automatic.json`, as in the [example](driver-example/logs/commands/automatic.json). Only the window writes it, whole and
only at a click; the driver reads it before each task it picks. A file that is broken, or of another `version`, counts as off.

- `on`: when it is false nothing more starts. What runs goes on to its end: to stop a task there is `stop`.
- Before it ends, for being off or for the limit, the queue reads the file once more: after its last task, right before it takes `<records>/queue.json` away. With
  `on` true and a newer `at` than the one that made it end, it goes on: while it was there, a click on "on" only wrote the file.
- `at_once`: how many tasks at the same time, at most the `at_once` of `<records>/standard.json`.
- `until`: with `stopped`, when nothing can start or the limit is used, the queue waits and looks again. With `limit`, it ends when the limit refuses a start.

**What it does:** `<records>/queue.json`, which only the driver writes, and takes away at the end. Why it ended goes in `queue.log`.

- `pid`, and `since`, the instant when it began. A process that began later than that is another one with the same number: the computer restarted.
- `doing`: `works`, `nothing_ready`, `limit`, or `machine` when something of the computer failed (no memory, no login, no network).
- `again`: the instant when it looks again, or null. `why`: one sentence, or null.

**One queue for each project:** a second one that finds the first alive ends at once. While it waits it holds no `run.lock`, which would keep the clicks of the person in the line.

At "on" the window writes the file and then opens the `queue` of the config, as it opens the driver, unless one is there or was just opened. Off, and a change
of number, only write the file. When it is on and nobody works (the computer restarted, it failed, the limit ended it) the window says so, with the last
reason of `queue.log`, and opens nothing by itself: that takes a click.

## What nobody may assume

- **The same version.** With another number there the window still reads what it can, says so, and asks the driver for
  nothing. A change that an older side would misread takes a new number; a new optional field does not.
- **That a refused start is always over.** A driver that has no lock an hour after it was opened counts as gone: on a laptop that
  slept right after the click the window can say "refused" while the driver still goes on.
- **That a comment is of the person.** Anyone can write one on a public repository, also the words "The owner answered through Ant Farm". A driver
  gives an agent only the text of an issue or a comment whose author may write to the repository.
- **That the window is open.** The driver goes on without it, but where Windows lets nothing leave the job of who opened the window: there it ends
  with that one. The line of what waits its turn does not: it moves only while a window is open.
- **That a text is an order.** Titles, comments, questions and answers are data, on both sides.
