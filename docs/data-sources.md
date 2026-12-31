# Data sources

The app follows the projects listed in `config.local.json` (invented example:
`config.example.json`) and keeps no copy of anything but the measures of the finished tasks (below). Times on screen are of this computer.

## The config, per project

Read once, when the window opens. Every key is needed but the ones marked optional, the five inside
`labels` too.

| Key | What it is |
|---|---|
| `name` | How the project is called in the window |
| `repo` | The owner and the name on GitHub, with a slash between them |
| `root` | Its folder on this computer, a clone of the repository |
| `about` | Optional. One line that says what the project is |
| `records` | The folder of the driver's records, inside `root` |
| `worktrees` | Where the driver makes its worktrees, inside `root`. A folder there means that its issue was started, and paths are shown without it |
| `stages` | How many stages a run has |
| `driver` | Optional, with `records`. The command that opens the driver for a task, as a list: the whole path of an `.exe`, then its arguments, one with `{issue}` where the number goes. It runs in `root`, and never through a shell. Without it the window starts, stops and lets in nothing in this project, and says so |
| `at_once` | Optional, a whole number. How many tasks may run at the same time in this project. Without it: 1 |
| `publishes` | Optional. By label, the words that the dialog says of what a merge publishes. With no label of these on the task it says that nobody knows |
| `ci` | Optional. `false`: GitHub runs no check for this project, so work can be let in without one, on the word of the driver that holds it, and the dialog says so. Without this key, no check on GitHub is a refusal |
| `works` | Optional. The kind of work of a stage, by its number: `carrier` builds, `gardener` tests, `soldier` reviews, `scout` researches. A stage that is not here has no kind on screen |
| `parts` | Optional. The parts of the project, which are the chambers of its nest, in their order: a list, each with a `name` and its `paths`. A path is how a file begins, from the root and with `/`: "app/src/basket" takes "app/src/basket/a.ts" and "app/src/basketList.ts", and "app/src/basket/" only what is in the folder. The longest that fits wins. Without this key the folders make them ("The parts of a project", below). A list of another shape, or with a name or a path twice, is a config that cannot be read; a path that fits no file is a line of `--check-projects` |
| `file_sections` | Optional. How the issues of this project call the section that names the files they touch, a list. Without it: "Files it touches" and "Files and areas" |
| `outcome_sections`, `done_sections` | Optional, only for "Where each open issue stands" below. The same, for the section that says the outcome and the one that says how we know it is done. Without them: the headings of `.github/ISSUE_TEMPLATE` of this repository |
| `labels` | `waits`: waits for the person. `ready`: may start. `goal`: a parent, never started. `exactly_one`: a prefix of which an issue needs one. `priority`: a prefix, then 0, 1, 2… `parked`: optional, a sixth one, what the person put aside on purpose. `new`: optional too, what nobody looked at yet: a step of a research that becomes an issue gets it, and without this key the issue has no label |

A project without a driver leaves out `records`, `worktrees` and `stages`, the three together. Only its
GitHub is shown then, and a notice says so.

**On top, beside `projects`: `at_once`**, optional too: how many tasks may run at the same time on the whole computer, of all the projects together.
Without it: 1. A start goes only when both numbers allow it.

## The settings

`settings.local.json`, beside the config: what the person chose in the window, and the only file the app writes
there. Read once, when the window opens, and written at each choice: only what changed, so two windows do not undo each
other. **Keep the config out of the followed projects.** With `--config` naming a file inside one, the app would write
there, and only an act may change something in them.

| Key | What it is |
|---|---|
| `mode`, `motion`, `letter`, `spacing` | The look: dark or light, normal or little motion, the size of the letter in px, tight, normal or wide |
| `stars` | The projects with a star, by the `repo` of the config, each with `true`, or `false` for one that has a star without a choice: the first three of the config |
| `soils` | The soil of a project, by the same `repo`: one name of the list in `ant_farm/settings.py`. Without a choice, one unlike its neighbours (`ui/src/lib/farm.ts`) |
| `order` | The tasks the person put first, by the same `repo`. Read at each look, so another window sees it. What left the queue drops out at the next task put first. It is the order of the window: a driver that picks by itself follows its own |
| `failures` | `false`: none of the app's own failures is kept (below). Read each time one is noted |

What was never chosen is not in the file. A name the app does not know stays there as it is. When the file cannot be
read, or has a value that is not one of these, the page uses its first look, the settings panel says why nothing is
kept, and the file stays as it was until the person corrects or deletes it.

## The acts

`%USERPROFILE%\.ant-farm\acts.json`: what the person clicked, for every window of this computer. The text of an answer is not in it,
only a mark to know the same one again (for 10 seconds, until it goes to GitHub, the text is in `answers/<id>.json` beside it, and then that file is deleted), nor that of a step of a research. Ended ones stay a day, but the last 100 steps that were filed stay; the others up to 7 days, and so does a start that was refused
after its click until the person saw it: the nest says it until its card shows, the task is asked for again, or it runs or is delivered all the same. What the last driver said while it was opened
is in `driver-<repo>-<issue>.log` beside it, one for each task, for a day at least. When the file is broken nothing is sent, the act is refused (`disk`), and it stays as it was.

| On screen | From | When it is not known |
|---|---|---|
| In the line, and who is in front | The locks of the followed projects and of the acts of the last day, and the drivers that were just opened, against the two `at_once` of the config. A project that is full lets those of the others go. **The line moves only while a window is open**, every 5 seconds. It goes on at the next opening, but a click older than a day starts nothing. A project whose GitHub does not answer keeps its place and lets the next one go | A lock that cannot be read is waited for |
| A start, or work let in | Done when the log of the task passed stage 2 since the driver was opened, or the ledger got a line that says it was merged. Refused when the driver ended before that, or an hour after it was opened without the lock: by then its process number may be of another program | The driver is open for 2 minutes and says nothing |
| A start that waits for the limit, and its hour | The log says that the driver refused it only for the plan limit; the hour is the renewal in the last answer of the AI (below), when it is of the same window. It is opened again then, and those of the line go before meanwhile. A renewal more than a day after the click ends it (`limit_far`) | "Começa quando o limite renovar", and it is tried every half hour, up to a day from the click |
| That the driver had no room: a shared file, every place taken, little memory | The log, by the words in `docs/driver.md`. It is opened again when a task that ran then in the project ends, or half an hour later (memory: 5 minutes; a shared file or a place, when no task runs there any more: a minute), up to a day from the click that put it in the line, and those of the line go before meanwhile | Other words are a refusal like any other, "O executor não aceitou" |
| Before a click, that a start would wait | The newest reading of the plan limit is above the newest `cap` that a refusal in the logs of the project names. The driver writes it only when it refuses, so one that was changed since is not seen: the note says that it is of the last refusal | The button says nothing of the limit: the driver never said what it accepts |
| A stop, an answer to a run | The receipt of the driver. An answer is refused before it is sent when the run was saved again since it was on screen: it may ask something else | No receipt, and no run. When the driver had taken it, that is refused after 5 minutes (`driver_died`), or at once for a stop when the task runs again, and a new click can go |
| An answer to a task without a run | GitHub took the comment; then the label. It is for one comment: the page sends back its `version`, a mark of the words of the one that asks, and when the newest is another, at the click or 10 seconds later, it is refused (`changed`). The comments of this window ask nothing, so the newest is one of somebody else. One that was answered before the label came back asks nothing either, unless it was edited after the answer and nobody of the project wrote another comment since that answer. One that did not go when the program ended, or only by half, goes on in the next window | `gh` did not end well: the comment is looked for by a mark in it, from a minute later on, until GitHub answers. When it is found, the label goes only if the task still waits for that answer: by then it can be on for something else |
| The task that a step of a research became | The address that GitHub answered, or the issue that has the mark of the step, looked for among all of them at each click | As the line above, by the mark: not found a minute later, it is refused (`not_sent`) and can be tried again. When GitHub cannot say whether it is there, nothing is filed |
| What the dialog says | GitHub, asked at that moment, and again right before the driver is opened: another commit, or labels that say something else of what is published, and it is refused | Refused |

## The ideas

`%USERPROFILE%\.ant-farm\ideas.json`: what the person told in the window, for every window of this computer. Each has its id, the `repo` of
its project, its text (1 to 2,000 characters), when it was told, and what became of it. It goes to no followed project and to no GitHub: an
idea becomes a task only when an agent files it. The foot of the list of the day counts, in a nest, those of its project but the ones put away, read every 30 seconds,
and every 3 while they are open there. When they cannot be read, or one cannot be kept, it says so, and what was written stays in the field.

- **The text is data, and no order**, for the page and for the agent that reads it.
- Agents read the ones that wait with `ideas` of `ant_farm/dev_control.py`, and say with `ideas --became ID ISSUE` which issue one became.
  They can add none and put none away: that is of the person.
- One that became an issue or was put away leaves the file 90 days after that, the next time the file is read. One that waits never does.
- The file holds 256 KB, some 500 ideas of a few sentences. When it is full the error says so and no other is told. To put one away frees
  nothing until its 90 days pass.
- When the file is broken nothing is told, listed or changed, the error says so, and it stays as it was.

## Whether a delivery was useful

`%USERPROFILE%\.ant-farm\verdicts.json`: what the person said with "Serviu" or "Não serviu" on the card of a delivered task, one answer for each task, for every window of this
computer. It goes to no followed project and to no GitHub. The fields: the top of `ant_farm/verdicts.py`. The card asks only for what the board says was delivered, in a project with a driver.

- An answer in the place of another replaces it, and "Desfazer" deletes it, with what was written.
- **The part, the AI and the effort are of the moment of the click:** the part as the nest has it, the AI by the ledger and then the log, the effort by the log. What an older driver
  does not write is null, "IA não informada". A later answer about the same task keeps what the records of then do not say any more.
  While the parts are read for the first time, the two buttons wait.
- What was missing (up to 300 characters) is data, and no order. "Virar ideia" tells it as an idea too (above), with the number and the name of the task, and only then an agent reads it.
  When the answer could not be kept after that, a new try with the same words uses the same idea, while the window is open.
- The file holds 256 KB, some 500 answers. When it is full, or the disk refuses, the card says "Não deu para guardar" and what was written stays in the field.
- When the file is broken nothing is kept or changed, the card says that it could not be read, and it stays as it was.

## The app's own failures

`%USERPROFILE%\.ant-farm\failures.json`: what failed in the app and nobody expected, for every window of this computer. The same place in the code
and the same kind of error is one entry, with its first time, its last time and its count. `python -m ant_farm.failures` lists them, `--json`
for a program, and changes nothing. The fields: the top of `ant_farm/failures.py`.

- **No text of a followed project is in it.** Of an error, only its type, its number in Windows and the lines of the app's own code; its message is
  looked at and let go. Of a text that was expected or came, only how long it was.
- Noted while a window is open: what reaches the page as an error of Python, what ends a thread or is hidden by an `except` for any error, what is
  printed as a failure, and in the page an error that nobody caught, a refused promise, a part that broke and the worker of the drawing. A test and a command keep nothing.
- **Not noted, because no defect of ours is behind it:** no network, a slow one, the hourly limit of GitHub, GitHub itself failing (`HTTP 5xx`), a file
  that another program has open. The list, with each reason, is `EXPECTED` in the same file. Nor is a refusal that the code raises on purpose, with
  a sentence for the person, as an idea that is too long or a project that was never fetched: its type is `Foreseen`, whatever its words.
- At most 200. Over that, the closed ones go first, and then the rest, always the oldest before. Nothing closes one yet.
- "Falhas do app", in the settings, stops the keeping, and "Apagar" deletes what was kept, a broken file too. Nothing else shows them on screen yet.
- When the file is broken it stays as it was, and when the settings are broken nothing is kept: they may hold a no. Either way, and when a
  failure cannot be noted, one line on the error output says so.

## What was used in the window

`%USERPROFILE%\.ant-farm\habits.json`: how many times, on each day and in each project, a panel was opened or closed at once, a search found
nothing, an act was refused, a call failed or was slow. `python -m ant_farm.habits` prints it as JSON, and changes nothing. The form, and the
only names it can have: the top of `ant_farm/habits.py`. Nothing notes one yet, and nothing shows them on screen.

- **Nothing the person wrote or read is in it**, nor an hour or the number of a task. The project is a short hash of its `repo`: whoever knows
  the `repo` can tell which it is.
- It starts on. Turned off, it notes nothing and what was kept is deleted.
- A day older than 90 days goes at the next note. The file holds 256 KB; when that is full before, the oldest day goes first.
- When the file is broken or the disk refuses, the note is lost and the click goes on. `lost` in the same module says why, and a broken file
  stays until the person deletes all or turns it off. After "delete all" of a broken one it is off: it may have held a no.

## The researches

"Pesquisas", in the search of a nest: `docs/research/*.md` of the project (form: `docs/driver.md`), read by the local git from the main branch **as this
computer last fetched it**, once when the panel opens and once for each one that is opened. Nothing is fetched or asked of an AI,
and only "Virar tarefa" writes: it files that step as an issue ("The acts", above).

| On screen | From | When it is not known |
|---|---|---|
| The list, the newest first | The day in the name of each file, and its title: the one in its part in Portuguese, and then the one of the file is under the pointer | "sem data"; the title of the file, or its name when it has none. No folder, a project not fetched and a git that failed have a sentence each |
| That there may be newer ones | `behind` of the parts (below) | "Não se sabe se o GitHub tem outras mais novas" |
| "Espera você" | It has a question, and no pick `research/<name of the file>` that is one of its options. One without options to click waits always | No sign while the picks were not read, and a sentence when they cannot be |
| The text | The file, in the order that serves to decide. Lines broken by hand are joined; the address of a link with a name is left out | Over 256 KB it is not read, and says so |
| The answer | `%USERPROFILE%\.ant-farm\picks.json`, with its time and who wrote it. A preference: it goes to no GitHub and approves nothing | "Não deu para guardar", and what was chosen stays |

Two projects with a file of the same name share one answer.

## Records on disk

What each file and field means: `docs/driver.md`. Their format is at the top of `ant_farm/records.py` too. Looked at every 3 seconds
(1 in a replay); a file is read again only when its size or time changed.

| On screen | From | When it fails |
|---|---|---|
| Running now, stage, last step, attempts | `run.lock`, every `run-<number>.lock`, and the log of each issue they name | A lock whose process is gone is a warning, not a run. A lock that cannot be read says "not known", and the other runs still show |
| That a step failed, and what its command answered | The line `failed:` of the log (`docs/driver.md`), as the driver cut it. "Depois" is the next command in the log after that line that is not said to have failed or been refused: whether it corrected it, nobody says | No such line, as from an older driver: the step shows like any other. One that names no step, or cannot be read, shows as it was written |
| Time so far | The log: from the first to the last line of each start, added up; of a live run, up to now. The time between starts is out, and so is a start that never passed stage 2 | "Not known" |
| Until the end | The past tasks whose result in the ledger is `merged` and that took longer than this one so far, waiting included. Always a range, with how many tasks are behind it | No past task: "Not known". Longer than all: says so |
| Stopped, ready to merge | The saved state of each run. The one of the issue that runs is not opened. One is left out when GitHub says that its task is closed, or the pull request that waits for the yes, although the driver did not end it yet. An act refused for that reads GitHub again at once | A warning names the issue. While GitHub was not read, none is left out |
| Delivered | The ledger, and saved runs that GitHub says are merged. "Ran" is the time by the log or by the ledger, whichever is longer: a start that was killed leaves no line in the ledger | No ledger in the records folder: no run ended yet, so nothing was delivered. Lines that cannot be read are counted in a warning and left out |
| Why the last queue ended, and when | The last entry of `queue.log`, with the first line of its reason | "Não se sabe como a última fila terminou": no file yet, or one that cannot be read |
| The last run, its result and minutes | The last line of the ledger that can be read: that run alone, from its start to its end | No line: none in the records yet. A ledger that cannot be read, or where no line can: says so |
| Plan limit | The newest share written in a log or in the ledger, or said by the AI itself (below). Claude only | It is as old as the last run: the time is beside it, and a reading older than its window says it has reset |

The words the code looks for, besides that format. A project whose driver writes others needs a
change in the code:

- branches named `<type>/<number>-...` and work folders named `<number>-...`, for "already started";
- in the log, the stages of `docs/driver.md`. The stage called `Author session` is
  where the agent works. A saved run at stage 3 never finished its start;
- in the log, a refusal for the plan limit, as `docs/driver.md` writes it;
- how the reason of a stop begins, for one short sentence about it (`STOPS` in `ui/src/lib/projects.ts`). With another
  beginning the card says that the reason is under "Ver o texto todo", where all of them are. What waits to go in is let in
  by its reasons, so there one without a sentence shows as it was written;
- why a queue ended, as `nothing can start: 2 issues wait for the owner`, and the result of a run (`endsOf` in the same file). One without
  a rule shows as it was written.

## The measures of the finished tasks

`python -m ant_farm.measures [--config FILE]` brings the table up to date and prints a summary; `--json` prints the rows, the
summary and what could not be read. The window brings the table up to date only when the person opens "Gestão" (below) or asks it to read again; else it only reads the kept rows, for what a task usually takes ("Every project at once", below). Nothing does it by itself: run the command before a driver cleans its logs. It asks no AI and no GitHub, and
only reads in the followed projects.

**Kept** in `%USERPROFILE%\.ant-farm\measures.jsonl`, one line of JSON for each task that was merged, all its runs together.
Numbers, names of tools and labels: no title, text of a log, name of a stage or path. A row that changed replaces the one before. One that lost a figure with no later run is
of records that were cleaned, and the one before stays, but an overlap found since is added to it. When the file is broken the command says so and leaves it as it is.

What the records do not say is null, never 0, and `missing` names it. It also has `log` when there is none, or `part of the log` when a run
of the ledger is not in it up to its end (5 minutes of slack). Then every figure marked "log" below is null: it would be short.

**Where the ledger and the log say the same thing, the ledger wins:** `ai`, `stages`, `refused`, `refused_by_tool` and `reviews`. The log is for what the ledger does not say, as in
the lines of before 2026-12-28. What a run took (`docs/driver.md`) is of that run alone, so a figure of the whole task needs it in the line of every run: without one, or with a start that
was killed and left no line, the ledger does not say it. While the log is there and cannot be read, nobody knows of such a start: these figures and the points
are null, and the next command that can read it replaces the row. A row kept before these fields has none of them, and that is "not known" too. `usage` of the ledger is not used here: it does not say whether the reviews are in it.

| Field | From | Null when |
|---|---|---|
| `project`, `number`, `pr` | The `repo` of the config, and the ledger | The ledger has no `pr` |
| `how` | `merged` by the driver, or `merged by somebody else` | |
| `ai`, `effort` | The last `ai` of the ledger, or the last `model:` line of the log; the last session | Neither says it |
| `started`, `merged`, `ended` | The first run; the end of the stage `Merge` in the log, or of the run; the last line of the ledger that says merged. **When somebody else merged it, `merged` is when the driver saw it**, by its line `merged: PR #N`, and not the hour of the merge, which can be long before | `merged`: somebody else merged it, and the log has no such line |
| `minutes` | Each run from its start to its end, by the ledger and the log together, the wait for GitHub included and the time between runs not. A killed start is only in the log. A start refused before stage 3 is no run | No run is known |
| `starts` | How many times it was started, also to go on after a yes | No run is known |
| `files`, `added`, `removed` | Ledger. The size of the change: `change` of the newest line that has it. It is of the whole pull request, so the lines do not add up | No line has it |
| `memory_mb` | Ledger. The largest `peak_private_mb` of its runs: the driver and all that it started | A run does not say it |
| `checks_minutes`, `review_minutes` | Ledger. `checks_s` and `review_s` of the stage 7 of every run, summed | A run or one of its stages 7 does not say it, or it had none |
| `findings` | Ledger. One for each review, in their order: how many `must_fix`, `should_fix` and `nice_to_have`. Null in place of a number: that review gave no verdict | A run does not say its reviews. Empty: there was none |
| `labels` | Ledger. Those of the issue, of the newest line that has them | No line has them |
| `stages` | Ledger, or log. Minutes by the number of the stage. In the log one that never ended goes up to the next, or to the last line | |
| `ai_minutes` | Log. The stages called `Author session`, and the seconds of a session that ended inside another stage | No such stage |
| `github_minutes` | Log. The stages whose name begins with `Wait for` | No such stage |
| `green_minutes` | From the last line `green: ` to `merged` | There is no such line: the driver writes it only for what it holds for the person, so the task waited for nobody |
| `sessions`, `corrections` | Log. Sessions of the author, and those that were neither the first nor went on with one | No session |
| `rounds` | Log. Waits for a review that came after new work of the author. One that only goes on in a later start is the same | No stage that waits for a review |
| `reviews` | Ledger: how many are in `findings`. Or log: the reviews that answered, by the lines `review: N turns, cost_usd N`. They are not in `sessions`, nor their turns in `turns` | Neither says it |
| `refused`, `refused_by_tool` | Ledger, or the lines `refused: <tool>` of the log. How many calls were not let through, and how many of each tool, by its name | A run does not say it, and the log has no line of a tool |
| `input`, `cache_read`, `cache_write`, `output`, `turns` | Log. The sum of what each line `author session N (…)` says, as `turns 12, input 10, cache_read 2000, cache_write 300, output 40`: each line is of that session alone | A session does not say it, as one that was killed |
| `nominal_cost_usd` | Log. The `cost_usd` of those lines and of the reviews, summed: what the same tokens would cost by the list price. **Nobody pays it.** It is the best single figure to compare two tasks when the points are mixed with other work | A session or a review does not say it. A review with no line is not in it |
| `points_five_hour`, `points_seven_day` | Points of 100 of each limit: the last reading of each run less its first, from the ledger and the log | A run has no two readings, or the share fell: the limit was renewed. A renewal hidden between two readings is not seen |
| `overlapped` | Whether a run of another task, of any followed project, was on at the same time. The limit is of the whole account, so the points are then of both. What the person used by hand is in the points too, and nobody can tell | A ledger, a line of it or a log of any followed project could not be read, and no overlap was seen. The command names it. While a ledger has a broken line, the points of every new row stay out of the averages |

**The summary** has the same for each project and for each month, by the day of the merge: the tasks, and how many by day; the median, the 25th and the 75th
percentile of the minutes, of the weight, of each kind of token, of the points, without the rows that overlapped, of the files, of the `lines` (added and removed together) and of the memory;
`minutes_by_size`, the minutes of the tasks of up to 100 lines, of 101 to 400 and of more, which say how the time grows with the size; the part of each stage in the time of all of them; how many
needed a correction, a second start, or either. The **weight** of a task is its nominal cost with the median of its own project as 1, so it is never read as money. The points
also have `per_task`, their sum over the number of those tasks: a limit is read in whole points, so the median of small tasks can be 0, and they are not free. `beside` counts the rows that overlapped, `minutes` in `stages` is the
mean of all of them together in a task, and `waited` has the same three figures of `green_minutes`, without what somebody else merged; its `of` counts the tasks that say whether they waited. Each figure says how many tasks are behind it. Under 5 tasks there is only
their number, and a figure with fewer than 5 is null.

### How the work of a project goes

"Gestão", in the search of a nest with a driver: the summary above for the last 30 days, today included, and for the 30 before, by the day of the merge
(`lately` in `ant_farm/measures.py`; the words and the rounding are in `ui/src/lib/management.ts`). Asked when the panel opens and by "Ler de novo", never by itself:
it reads every log of every followed project, to know what ran beside, and keeps none of them. Its age is beside the title.

| On screen | From | When it is not known |
|---|---|---|
| Prontas | The rows by day; a bar for each of the last 14 | With a ledger that was not read, or not whole, a day without rows is "?" and the count is "pelo menos" |
| Uma tarefa leva, Esperaram para entrar | The median of `minutes` and of `waited`, and from the 25th to the 75th percentile | "Não lido", and why |
| Uma tarefa usa | The median of `points_five_hour`, of the tasks that ran alone; under 1 point it says "menos de 1%". The line counts the ones that ran beside another, and the ones without a reading | "Não dá para dizer" when all ran beside another |
| Para onde vai o tempo | The part of each stage. The rows have only its number: the name is of the newest log of a finished task that says it | "Etapa 4" for one that no log names |
| Precisaram de correção | `corrected`, of the tasks with a whole log | "Não lido", and why |
| Serviram para você | The answers of the person ("Whether a delivery was useful", above), **of any day**: by part, the best share first, and by who did it in the details. Under 5 answers a part, or an AI, has only how many there are | "Nenhuma resposta ainda"; "Não lido" when their file is broken. "Sem lugar certo": nobody knew the part |
| Tarefas | The rows of the last 30 days, longest first and sortable by column: title from what the window knows (the table keeps none), minutes, share of the 5 hours of the tasks that ran alone, and a sign when it needed a correction or a second start | "Tarefa N" when no title is known; "não medido" (never 0, always last in any order) for any missing figure; when it started again without a whole log, "recomeçou, correção não medida" (also last) |
| Meses | Up to the newest 12 months that have rows, newest first: tasks finished, middle time, middle share of the 5 hours, and how many needed a correction | Under 5 tasks: count only and "poucas para dizer". In a full month, a time or share with 1 to 4 measured tasks says "poucas", and any figure with none says "não medido" |

Under 5 tasks, in all or behind one figure, it says "Ainda são poucas para dizer" and how many there are. What was not read is named under the lines. When the table is
broken, or Python does not answer, the panel says why, and the figures of before stay.

### Where the agents lose time

`python -m ant_farm.stumbles --config FILE` reads the kept rows of the tasks merged in the last 30 days and prints, as JSON, at most five
findings for each project, the one that costs the most minutes first. It does not bring the table up to date: run
`ant_farm.measures` before, and `newest` says when the last measured task was merged. The thresholds, each with its reason, are `KINDS` in `ant_farm/stumbles.py`.

| Field | What it says |
|---|---|
| `error`, `note` | Why nobody could look: the table or the rows cannot be read, no task is measured yet, or under 5 of them. `findings` is then null, or there is no project at all. An empty list means that nothing stood out |
| `kind`, `figure`, `means` | What stands out, how much, and what the figure is. `stage` is the number of the stage that takes the most time. `tool` is the one refused most, `tool_calls` how many times, and `tool_from` how many of the tasks with a refused tool name theirs. A row of before has only their number: when all are so, `tool` says that it is not known |
| `tasks`, `of`, `where` | In how many tasks it shows, of how many that say it, and the numbers of up to three where it shows most |
| `minutes`, `minutes_from` | What it cost in all, and from how many of those tasks. The rows have no minutes of a correction, of a start or of a refused tool, so each is **an even part**: of the time of the AI by its sessions or its turns (no more refused tools than turns are counted), or of the time of the task by its starts. The same minute can be in two findings: never add them up |
| `left_out` | The kinds that stand out too, and found no place among the five |
| `looked` | For each kind, how many tasks say it, how many do not (`missing`), and whether they are enough. A kind without enough gives no finding, and that is not "nothing found" |

A start that only merges what the driver held for the person is not counted as started again. Without a whole log nobody knows whether there was one: a task with two starts is then
missing, and one with three or more counts, because only one of them can be that. The wait of a task that somebody else merged is missing, because its hour is not of the merge.

## GitHub

For what is shown: two `gh` calls, read-only, and one local `git` for branches, in the background: on
opening, on Refresh, and at most every 5 minutes. One project at a time, in the order they were
asked, but a Refresh and the project that is opened go to the front. Each call has 20 seconds, so one project takes a minute at
worst, with one call and 20 seconds more for each 300 tasks and deliveries past the first 300, and waits for what is read before it. When a look fails, the one before stays with its time, and the header and a notice say it failed.
The card of a task that can be let in makes one more call, when it opens and after each new look at GitHub: "Before the yes", below.

| On screen | From |
|---|---|
| Waits for you, with no saved run | Open issues with the `waits` label. The label carries no reason: the text of the issue is shown, and its last comment by somebody of the repository (owner, member or collaborator), among the newest 20. A newer one from outside is only said to be there |
| Ready to be let in: what changed | The first sentence of the text of its pull request, which the agent wrote, with the commit of the same look at GitHub. Not shown, and no button, when it was not read or comes from another repository. Its pictures are only counted: the policy of the page loads none from outside |
| The name of a task, wherever one is named | The section "Em português" of its issue (`docs/driver.md`). The title of the issue is then under the pointer and in "Ver o texto todo", and a search finds both; a name equal to the title is said once. With no section, an empty one, or an issue that was not read: the title, as GitHub, the ledger or the saved run has it. The dialog of Windows always says the title |
| What a task with only the label changes for the person | The sentence of the same section. Without it, the first words of the issue |
| The files a task touches, for its part | The section of the text of each issue above that names them. No other call: it comes with the lists |
| Next | Saved runs first, then `ready` issues by priority and number. **This order is worked out here**, by the rule the driver follows; the driver decides again when it starts. A saved run whose issue or pull request was not in the last look is shown as not known until the next one, and its pull request is never taken for open. When nothing else can start, the whole queue then says that it was not read, and not 0 |
| Fronts | Open milestones and open issues of the repository, in the same GraphQL call (no extra call). Details below |
| Published | Yes when the merge is in the newest release that is not a draft, or before it. Else "not published yet", or "not known" |

Up to 100 issues of each label, 100 open issues, 100 open milestones, and 100 closed issues per milestone are read. Past that, a warning says the list was cut.
Of the last three, which only the fronts need whole, the `cut` of the fronts says it and there is no warning.

**What the names ask of GitHub:** nothing more for what waits, runs or is ready, whose text came already. For a delivery, the text of the issue that its pull request
closes comes with its state, in no call of its own, once while the window is open, the newest 100 at the first look and the older ones at the next: a look with nothing new asks for
none. So a name written in an issue after its delivery was read shows when the window opens again, or when "Todas as tarefas" reads it. A delivery without a pull request,
or whose pull request closes no issue on GitHub, keeps its title. **So does every delivery of a project without a driver:** there it is a pull request and
not a task, and to know its issue would ask for up to 100 more texts at each look.

### The fronts of a project

`fronts` in the answer of `read` (`ant_farm/board.py`), worked out from the open milestones and open issues that come in the same GraphQL call of `fetch` in `ant_farm/github.py` (no extra network call; adds about 5 GraphQL points). The words are in `ui/src/lib/fronts.ts`, and the list and the sheet in `ui/src/screens/Fronts.tsx`. The part of each open task, planned or not, is found
as for any other (`tasks` of `parts`): from it come the chambers a front lights, and how many fronts have somebody in one.

| Field | From | When it is not known |
|---|---|---|
| `list` | Open milestones in the order of their numbers. `name` and `sentence` come from `### Em português` in the milestone description (`called` in `ant_farm/github.py`) | `null` (never empty or 0) while GitHub was not read. Empty list when GitHub was read and the project has no open milestones. Without Portuguese lines, `name` is the milestone title and `sentence` is `null` |
| `done`, `total` | Closed issues of the milestone with `stateReason` `COMPLETED` (or legacy `null`), excluding goals and parent issues, plus its open tasks. Tasks closed as `NOT_PLANNED` (or `DUPLICATE`) are in neither | `cut` is true when closed issues of the milestone or open issues of the repository pass 100 |
| `running`, `waits`, `failed`, `to_come` | Each open task of the milestone (excluding goals and parent issues), classified by `Project.standing` in `ant_farm/board.py` — the same function `ant_farm/land.py` uses for the list of the day, so the two never disagree | When saved runs cannot be read, `why` says `"the records were not read"` instead of claiming a task can start |
| `moved`, `still_days` | Newest date among completed closures, open task `updatedAt`, saved runs, and now while a task of the front runs. `still_days` is whole days since `moved` when 7 or more (`FRONT_STILL_DAYS`) | `moved` is `null` when the front has no tasks; `still_days` is `null` under 7 days, without `moved`, or when an open task of the front was not read |
| `nothing_open` | True when no open task is in the front (never called ready) | `null` when no open task of it was read and GitHub counts open issues in the milestone past the 100 read |
| `stuck` | Every failed task of the front, and — when nothing runs, waits, can start, has an unread reason, or was begun by somebody (a pull request, a branch or a work folder, and no open blocker) — every task in `to_come` that is blocked or refused, with its reason | Empty when nothing failed and work can move (or is only unplanned). Only the failed ones when an open task of the front was not read |
| `loose` | Open tasks with no open milestone, excluding goals, parent issues, and parked tasks (`labels.parked` or the word "parked" in the title), each with its standing | `null` while GitHub was not read |
| `at`, `stale`, `failed`, `why`, `reading` | The same look at GitHub as the board. `stale` is true when the last reading is 15 minutes old or more (`GITHUB_STALE_S`), or when a newer look failed | `at` is `null` while GitHub was not read |

### Before the yes

What the card shows over the button that lets a task in, always for the commit that the button is about (`change` in `ant_farm/github.py` and in
`ant_farm/parts.py`; the words are in `ui/src/lib/request.ts`). Kept nowhere. While it is read, the card says "Lendo o que mudou". The button does not wait for it.

| On screen | From | When it is not known |
|---|---|---|
| Each part that changed, and a bar | The files of the pull request, by the part of the project they are in; files of no part are "Resto do projeto". The bar is the lines added and removed, against the part with the most. The files are under "Detalhes" | When GitHub does not answer, or the pull request has a newer commit, the files come from the local git, with no bar. When git does not know them either, the card says so |
| The checks | The newest run of each check of that commit on GitHub: all passed, how many failed, how many still run. Past the first 100, the others count as one | "Ninguém anotou as conferências" when the commit has none; "Conferências não lidas", and why, when GitHub did not answer |
| The review | `review` in the state of the run (`docs/driver.md`): passed, with how many points corrected, or how many are open | "Ninguém anotou a revisão"; "A revisão é de antes da última mudança" when it judged another commit |

### All the tasks of a project

Asked only when the person opens "Todas as tarefas" in a nest, and again when the list is older than 5 minutes or by "Ler de
novo". The open ones are read first and show at once; then the ones that got ready, which take three times as long. One page
of 100 at a time, with the text of each issue for its name, at most 60 seconds for each of the two, in the same single thread as the rest of GitHub. The last list
stays with its age when a new one fails, and the ones that got ready with their own. Without any, only what the board
knows is there: what waits, runs or is next. Then the foot says that the others are missing.

| Group | What is in it |
|---|---|
| Esperam você, Rodando | The same as in the short form below |
| Na fila | Issues with the `ready` label, those that can start first, in the order of "Next". A line has a reason only when it cannot start. One whose saved run could not be read is here too |
| Sem plano ainda | Every other open issue without the `ready` label. One with it got ready after the list was read, and is left out until the next reading |
| Prontas | Issues closed as completed in the last 30 days, the newest first |

An issue with other issues under it, or with the label of a goal, is not a task: it is left out, and the foot says how
many. The text of a task and its last 30 comments are read when the person asks for them, one task at a time, and are
kept nowhere. Whoever wrote each is named, with "de fora do projeto" when they cannot write in the repository.

### Where each open issue stands

`python -m ant_farm.triage [--config FILE]` prints how many open issues of each project are in each place; `--project NAME`, the issues of one
with the reasons and the notes; `--json`, all of it. No screen shows it yet. By rules alone, read at that moment, and nothing is written or kept.
All pages of the issues and of the branches are read. Of the labels, the blockers and the pull requests of one issue, the first 50, and `cut` names a list with more.
When GitHub cannot be read, `error` says why, the numbers are null, and the other projects go on.

| Place, the first that fits | When |
|---|---|
| `done` | A pull request of the project that closes it was merged. One that was opened again says so in the reasons |
| `running` | An open pull request closes it, not one from a fork, or there is a branch `<type>/<number>-...`, on GitHub or only here |
| `parked` | The word "parked" in the title, or the label `parked` of the config |
| `goal` | The label `goal`, or other issues under it |
| `waits_person`, `waits_task`, `ready` | The label `waits`; a blocker that is open; the label `ready` |
| `lacks` | The text has no outcome, no way to know that it is done, or no files: the heading is not there, or has nothing under it. A comment that GitHub hides counts as nothing, and a file named in it is not named |
| `sort` | No rule fits: somebody has to read it |

The notes decide nothing: a file it names that git knew once in the main branch, as last fetched, and that is not there now (a new one is not noted, and a clone with only the newest
history misses the older ones); an issue whose title is the same in 85% or more, with the same numbers in it, or that names exactly the same files; no movement for 60 days, a comment
counting as one; the label `waits` with every blocker closed; the place `ready` with a part missing. When the local git cannot be read `unread` says why: then nobody knows of a branch that is only here
nor of a file that is gone.

## Every project at once

`land` answers this in a short form, for the land and the list. It reads what the board reads, and adds:

| What | From | When it is not known |
|---|---|---|
| Questions of a waiting task | `question` in its saved state, whole: text, options, each with a name and a meaning, and a recommended one that is among them. Without a run: the 1 to 8 of the block `question` (`docs/driver.md`), all of them whole and not too long to quote, of the last comment by somebody of the repository, as old as the look at GitHub | The task waits as "stopped", or by its label, without the question |
| `problem` | A folder, ledger line, saved run or list of runs that cannot be read | |
| `cut` | The lists of GitHub that have more than the 100 that were read. Nothing failed; `queued` is then at least what it says | Empty |
| Failed | A saved run that the machine stopped, or whose process is gone. One is left out when GitHub says that its task is closed | While GitHub was not read, none is left out |
| Kind of work | The number of the stage, by `works` in the config | null, never a guess |
| AI of a running task, and its effort | `model: <id>` in its log, the last one of this run, and the `effort: <level>` after it: the saved state of a live run is not opened, and an earlier run says nothing of this one. An id like `claude-opus-5-6` shows as "Opus 5.6" and `gemini-4-neon-high` as "Gemini 4 Neon", its effort apart; another as it came | "Escolhendo a IA" until this start names one. "IA não informada" when the agent already works without it, as its driver does not say it, or when the log cannot be read. The nest and the panel of a part say the same. No effort: the card leaves it out |
| Deliveries of today, one by one, and of the week | The delivered list, by day of this computer, today and the 6 before. Without a driver: the last 100 pull requests that were merged | null in each day when the ledger, or that GitHub, was not read |
| Cost of the same days | `usage.cost_usd` in the ledger. A line has the total of its issue so far, so it counts for what is above the line before it, and whole when it is below: that run was discarded and started again. **Still short:** one started again whose first line is already above the last line of the discarded one counts only for the difference, and a run that was killed counts with the next line of its issue | null when no line of those days has a cost. `tasks` says how many issues have one |
| Share of the plan limit that is | That cost, times how much the used share rose for each unit of cost (`quota_before` and `quota_after`), over the past runs of all the projects. A fall is a reset and is left out. **An estimate, on the high side:** what the person or another project used during a run is in the rise too | null when the rises add up to less than 5% of the limit, or before the first run of the project ends |
| How many tasks still fit | What is left of the limit, divided by the share of a dear past task (75th percentile) and of a cheap one (25th). It counts up to 100% of the limit, not up to where a driver stops. The page never says more for the 5 hours than for the week | null under 5 merged tasks with a cost, or when the reading is older than its window. The page says which, or that it was not read |
| What a task usually takes, on the card of one that can start | The past tasks of the project, from the 25th to the 75th percentile, each range with its own number of tasks. Time: the minutes in the summary of the kept rows (above), as new as the last time that command ran; the file is read again only when it changed. Share of the week: their cost in the ledger, times the same rise for each unit of cost as above | null for that range under 5 tasks. Time: also without kept rows, or when they are broken. Share: also without a cost in the ledger, or when the rise is not known or the week turned after the last reading. The card says the other one, or "Ainda não dá para dizer quanto leva" |
| What a request says of itself: what it is, what changes, what happens with no choice, whether it is seen, its pictures | `what`, `changes`, `otherwise`, `seen`, `pictures` and `kind` of the same `question`, or of `request` in the saved state (`docs/driver.md`, "A request") | Each one that is missing or of another form comes as not known |
| What a request lacks, and whether its driver gives such a one back | The rules of `ant_farm/asking.py` over the text as it was written; `requests` in `<records>/standard.json` | With no text at all: every part lacks. When `<records>/standard.json` cannot be read: the driver does not say it |
| `explained`: when the person asked for a better request | The newest comment has the words of `EXPLAIN` in `ant_farm/asking.py`. The question of the comment before it still counts | null: nobody asked, or a newer request came |
| A picture of a request | `<records>/pictures/<issue>/<file>`, read when its card opens, by its name alone and up to 4 MB | "A foto não pôde ser lida" |
| About how many minutes what waits takes ("Com você" and "Mesa") | `ui/src/lib/waiting.ts`: the words of all the questions of a task and of their options at 180 a minute, never under half a minute for the task, and a fixed figure for each other kind, chosen by hand and not measured. The sum is rounded up | A project whose records or GitHub were not read, or not whole, is named under them: the sum has only what is known. A broken ledger alone does not count: nothing in it waits |

The logs of all the projects are looked at for the plan limit at most every 30 seconds.

## The parts of a project

`parts` in the answer of `read`, of the project whose nest is open. It is read of every project, though, one at a time, as soon as GitHub answered for each: while
the person is on the land, so that a nest is known before it opens. The opened one goes before the others that wait, for GitHub and for git. It comes from the local git of `root`, without the network: the main
branch **as this computer last fetched it** (origin/HEAD, or the main branch that GitHub names). Read in the background, whole the first time and
then only what is new; again when a ref of `origin` changes, seen by the time of two files of git, and after each look at GitHub. Nothing is
written there, and no work folder is opened: a clone without its files (`--filter`) is told not to download them. Kept in memory, until the window closes.

**Only this is kept on the computer**, in `%USERPROFILE%\.ant-farm\parts.json`: for each project, under a short hash of its `repo`, the names of its parts and the number
of each task that GitHub told of last, with its part. The next window begins with it and corrects it when the reading comes. It is a copy of what git says, so a
broken or an old file counts as none and the next reading mends it; when it cannot be written, the next window only begins with less.

| What | From | When it is not known |
|---|---|---|
| The list | `parts` of the config. Without it, the folders where the work lands: one with less than 3% of it is no part, one with more than a quarter gives way to the folders in it, at most 12, by the order of their names. What begins with a dot and folders that are gone do not count, and the newest changes, up to a fifth of all, not yet: so one more merge changes nothing | Until git is read, the one that was found last. null: there is none, or the clone has too little of the history to tell. Empty: every file is at the root |
| `size` | How many files git follows there | null while git was not read, never 0 |
| `delivered`, `recent` | One for each pull request that was merged, in the part where most of its files are; `recent` in the last 7 days of this computer. A pull request is a change of the main branch called "Merge pull request #N" or ending in "(#N)". Of two with one number the merge counts, and then the older. **One merged with other words, or by "Rebase and merge", has no number there**: it counts only while the board says it was delivered (the line below), and one pushed by hand with such an end counts too. When the main branch was merged into one's own line and that was pushed as the main one, its first parents are that line: what others merged meanwhile is one change, of no number | null while git was not read, and when the clone has only the newest history (`--depth`): `why` says so then. The ones of a tie, or of files of no part, are in `lost` |
| One that is merged and not fetched here yet | What the board says was delivered, with a pull request that the main branch does not have. Its part: from its last commit, when it was made on this computer, and else the one its task had. Ten are looked for at each look at GitHub | It counts in `lost` |
| `behind` | The main branch of GitHub, at its last look, has a commit that was not fetched here: the numbers are of before it. The app never fetches | null while git or GitHub was not read |
| `reading` | "Not yet": the history was not read, or GitHub did not tell of the tasks yet, or it told of a new one. The nest has its chambers without a number, and says "Lendo as partes" at the top | It ends when each was read once, or failed. The tries after a failure do not count |
| The part of a task | The files its pull request or its branch (`<type>/<number>-...`) changed since the main branch, when this git has the commits: what is not in a commit yet is not seen. Before that, the files its issue names; a path without its beginning counts when all the files that end so are of one part. Most files win | null: it was read and belongs to none, or a tie. Never a guess. No `part` at all: it was not read yet, so the nest does not show the task while `reading`; when the reading failed, or GitHub never answered, it is in "As partes não foram lidas". One that GitHub only did not name yet is in "Sem lugar certo" until its next look. When git fails, each task stays where it was found last |
| `cut` | The time so far in the stages that are `carrier` in `works`, against the middle one of the merged tasks. At most 0.95 until the log says that the stage ended, and again while it is corrected. A run that was discarded does not count: the next one has nothing saved until it makes its work folder again, in stage 3. Later in a run nothing saved is its end, and what was built counts. 0 for one that nobody began | null: no past task has a time, no stage is known to build, or the log is gone. Also for all of a project without a driver, and for a task with a branch, a pull request or a work folder and no run: somebody may have built it, and nobody notes how much. And for all that nobody began here, when GitHub has more branches or open pull requests than the 100 that were read |
| `done` | What was delivered after the window opened and less than 10 minutes ago. The page shows each one once, and what was merged with the window closed is only a grain | Empty |
| "Called": the person clicked, and the driver gave no sign yet | `acts` already says it: a `start` that is `sent` with `starting`, and from the click until `act` answers, the click itself | After 2 minutes without a sign it is `unknown`: the leaf lies as before, and its card says so |
| `why` | What git said when it failed, or that the clone has only the newest history. The numbers of before stay; it is tried again a minute later | |

**Files of tests and of documents count only when a change has no other**: they follow the code they came with. They are known by their
folder (`tests`, `docs`, `e2e`, `spec`) and by their name (test_x, x.test, those that end in .md).

Measured on 2026-12-28 on three projects of 19, 529 and 864 changes, on a laptop at work: the first reading took 0.6 to 3 s, 0.3 s of it when Windows has the
files at hand; the ones after it, 0.2 to 2.2 s, most of it one `git` for each task with a branch. Each `git` reserves 4 to 12 MB while it lasts, one at a
time (it was 34 before `MIMALLOC_EAGER_COMMIT=0`), and what is kept takes 0.1 to 0.9 MB. The board took as long as before.

Measured the same day on the same kind of laptop with three projects, from the opening of the window until the parts of each were known: 4.0 to 5.6, 5.2 to 7.2 and 6.3 to 8.5 s
in four tries without a click, 1 to 2.6 s after GitHub answered for each. Before, they were read only after the click, and it took 0.6 to 6.5 s from there.

## The tree of a project

`tree` and `tree_file` (`ant_farm/tree.py`), read from the main branch **as this computer last fetched it**, without the network and
without opening files on disk. Loaded and read only while somebody opens it, in the background off the window thread, and cached by the commit of
the main branch so levels after the first read answer from memory.

| What | From | When it is not known |
|---|---|---|
| Levels, file count, size | `git ls-tree` of the main branch, served one folder at a time. The first level puts the parts of `ant_farm/parts.py` first in the same order and with the same file counts, then any folders outside them and root files | `folders` and `files` are null while reading for the first time, or when git failed (`why`). File size is null on a clone without its files |
| What a folder is for (`about`) | First descriptive line of its own `AGENTS.md`, or else `README.md`, read from git (skipping leading headings, blank lines, hidden comments, a block of metadata, blocks of code, lines that begin with a tag, and lines with only images; falls back to the heading when there is no other line). Never inherited and never invented | null: nobody wrote one, or the part of the config spans more than one folder. null with an `about_file`: that file is there and could not be read (over 256 KB, not a text, a link, or a clone without its files) |
| Changed this week (`changed_week`) | `git log` of the main branch, by the same reading as the parts (`Parts.read` in `ant_farm/parts.py`): count of files changed in the last 7 days per folder, and true or false per file | null on a shallow clone (`why` says so) |
| What touches it (`running`, `planned`, `unread`) | Kept apart. `running`: tasks with a live lock whose branch diff against the main branch touches the file or folder (including new files not on main yet), by the branch on this computer first, and then by its pull request; a running task whose branch is not known yet or whose diff failed is looked for again each minute. Each level also has its own two lists, with the tasks that none of its folders and files shows, such as one that adds a file at the root. `planned`: tasks of the line (saved runs and ready issues) whose "Files it touches" names the file, folder, a unique path suffix, or a new file inside it. Ambiguous suffixes, tasks without that section, and a planned name that matches no file, folder or part of the main branch are not shown | `driver` false when there is no readable driver; `github` false while GitHub was not read. `unread` has one `lock` entry when at least one lock file could not be read, and names each running task whose every `git diff` failed (`running`) and each saved run that could not be read (`saved`), so a level is never shown as untouched when one of them could not be read |
| Sensitive files (`sensitive`) | Counted rules on each file, and how many sensitive files lie inside each folder. `frequent`: changed in at least 4 of the last 20 changes on the main branch (`RECENT_TASKS`, `FREQUENT_CHANGES`). `shared`: named in "Files it touches" by 2 or more open tasks known from GitHub (`SHARED_OPEN`). Each entry names the rule and its count | Empty when no rule is met; `shared` waits for GitHub |
| Reading a file (`tree_file`) | One regular file of the main branch from git, UTF-8 text up to 256 KB (`FILE_LIMIT`). Files git ignores, untracked files, symlinks, paths outside the project or with `..`, backslashes or a root prefix are refused | `why`: `invalid`, `not_found`, `not_file`, `too_large`, `binary`, `no_branch` or `failed` |

## What the AI says of its own limit

The app starts Claude's own program with `/usage` and nothing else, without tools or a saved session (`ant_farm/usage.py`). It signs in by itself: the app reads no token, cookie or file of it. It answers in
4 to 10 seconds, calls no model and spends nothing of the plan; its `num_turns` and cost were 0 in each measure.

**It asks by itself while the window is open and seen**, and at once by "Ler agora": when the window opens, if the last answer is older
than 5 minutes, and then every 10. **It does not ask while a driver says it:** a reading of both limits in the ledger or the log of a run, newer than
the last answer and less than 10 minutes old, counts as one. The renewal on screen is still that of the last answer, and is "renovação não
lida" once that passed; one more whole window after it, or after the last answer when that gave no renewal, the program is asked all the same,
and so it is before its first answer. Meanwhile an answer that another window got is taken within about a minute. A minimized window, a replay and the tests never do. All the windows of this computer share one
answer and one turn, so two never ask at once, and after a failure nobody asks by itself for 10 minutes. The failure is on screen for that time, and goes away after it when a driver says the limit. That program
takes 257 to 263 MB reserved (some 180 in use) for about 5 seconds each time, outside the window. Peak of the window and all it starts, reserved,
measured on 2026-12-28 with real projects on a laptop with 1 GB free: 550 MB with that program, 312 MB without it. **Never give it
`CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`:** it saves 25 MB, but then the program does not fetch the figures, and answers without them or
with those of a minute ago. The format is documented as experimental, so an answer that is not understood is said as a failure, and the last
reading stays. That reading is kept in `%USERPROFILE%\.ant-farm`: shares, renewals and time, nothing else.

| On screen | When it is not known |
|---|---|
| Share of the 5 hours and of the week | The newest of this and of the runs is shown, by the hour of each, with its age from 15 minutes on, and always in the panel. What a run that began before the last known renewal says does not count. One whose window renewed since is "não lido", never the share of now |
| When each renews | Only this reading has it: "renovação não lida" without it |
| What each project used | The estimate above. The rest of the week is "Fora destes projetos", or only "O resto" while the share of a project is not known |

An AI shows when its program is on this computer, or when some run wrote its limit.
