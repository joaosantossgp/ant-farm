# Data sources

The app follows the projects listed in `config.local.json` (invented example:
`config.example.json`) and keeps no copy of anything. Times on screen are of this computer.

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
| `publishes` | Optional. By label, the words that the dialog says of what a merge publishes. With no label of these on the task it says that nobody knows |
| `ci` | Optional. `false`: GitHub runs no check for this project, so work can be let in without one, on the word of the driver that holds it, and the dialog says so. Without this key, no check on GitHub is a refusal |
| `works` | Optional. The kind of work of a stage, by its number: `carrier` builds, `gardener` tests, `soldier` reviews, `scout` researches. A stage that is not here has no kind on screen |
| `labels` | `waits`: waits for the person. `ready`: may start. `goal`: a parent, never started. `exactly_one`: a prefix of which an issue needs one. `priority`: a prefix, then 0, 1, 2… |

A project without a driver leaves out `records`, `worktrees` and `stages`, the three together. Only its
GitHub is shown then, and a notice says so.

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

What was never chosen is not in the file. A name the app does not know stays there as it is. When the file cannot be
read, or has a value that is not one of these, the page uses its first look, the settings panel says why nothing is
kept, and the file stays as it was until the person corrects or deletes it.

## The acts

`%USERPROFILE%\.ant-farm\acts.json`: what the person clicked, for every window of this computer. The text of an answer is not in it,
only a mark to know the same one again. Ended ones stay a day, the others up to 7. What the last driver said while it was opened
is in `driver.log` beside it. When the file is broken nothing is sent, the act is refused (`disk`), and it stays as it was.

| On screen | From | When it is not known |
|---|---|---|
| In the line, and who is in front | The locks of the followed projects and of the acts of the last day. **The line moves only while a window is open**, every 5 seconds. It goes on at the next opening, but a click older than a day starts nothing. A project whose GitHub does not answer keeps its place and lets the next one go | A lock that cannot be read is waited for |
| A start, or work let in | Done when the log of the task passed stage 2 since the driver was opened, or the ledger got a line that says it was merged. Refused when the driver ended before that, or an hour after it was opened without the lock: by then its process number may be of another program | The driver is open for 2 minutes and says nothing |
| A stop, an answer to a run | The receipt of the driver. An answer is refused before it is sent when the run was saved again since it was on screen: it may ask something else | No receipt, and no run. When the driver had taken it, that is refused after 5 minutes (`driver_died`), or at once for a stop when the task runs again, and a new click can go |
| An answer to a task without a run | GitHub took the comment; then the label | `gh` did not end well: the comment is looked for by a mark in it, from a minute later on, until GitHub answers. When it is found, the label goes only if the task still waits for that answer: by then it can be on for something else |
| What the dialog says | GitHub, asked at that moment, and again right before the driver is opened: another commit, or labels that say something else of what is published, and it is refused | Refused |

## Records on disk

What each file and field means: `docs/driver.md`. Their format is at the top of `ant_farm/records.py` too. Looked at every 3 seconds
(1 in a replay); a file is read again only when its size or time changed.

| On screen | From | When it fails |
|---|---|---|
| Running now, stage, last step, attempts | `run.lock` and the log of that issue | A lock whose process is gone is a warning, not a run. A lock that cannot be read says "not known" |
| Time so far | The log: from the first to the last line of each start, added up; of a live run, up to now. The time between starts is out, and so is a start that never passed stage 2 | "Not known" |
| Until the end | The past tasks whose result in the ledger is `merged` and that took longer than this one so far, waiting included. Always a range, with how many tasks are behind it | No past task: "Not known". Longer than all: says so |
| Stopped, ready to merge | The saved state of each run. The one of the issue that runs is not opened | A warning names the issue |
| Delivered | The ledger, and saved runs that GitHub says are merged. "Ran" is the time by the log or by the ledger, whichever is longer: a start that was killed leaves no line in the ledger | Lines that cannot be read are counted in a warning and left out |
| Plan limit | The newest share written in a log or in the ledger. Claude only | It is as old as the last run: the time is beside it, and a reading older than its window says it has reset |

The words the code looks for, besides that format. A project whose driver writes others needs a
change in the code:

- branches named `<type>/<number>-...` and work folders named `<number>-...`, for "already started";
- in the log, the stages of `docs/driver.md`. The stage called `Author session` is
  where the agent works. A saved run at stage 3 never finished its start.

## GitHub

For what is shown: two `gh` calls, read-only, and one local `git` for branches, in the background: on
opening, on Refresh, and at most every 5 minutes. One project at a time, in the order they were
asked, but a Refresh goes to the front. Each call has 20 seconds, so one project takes a minute at
worst. When a look fails, the one before stays with its time, and the header and a notice say it failed.

| On screen | From |
|---|---|
| Waits for you, with no saved run | Open issues with the `waits` label. The label carries no reason: the text of the issue is shown, and its last comment by somebody of the repository (owner, member or collaborator), among the newest 20. A newer one from outside is only said to be there |
| Next | Saved runs first, then `ready` issues by priority and number. **This order is worked out here**, by the rule the driver follows; the driver decides again when it starts |
| Published | Yes when the merge is in the newest release that is not a draft, or before it. Else "not published yet", or "not known" |

Up to 100 issues of each label are read. Past that, a warning says the list was cut.

## Every project at once

`land` answers this in a short form, for the land and the list. It reads what the board reads, and adds:

| What | From | When it is not known |
|---|---|---|
| Question of a waiting task | `question` in its saved state, whole: text, options, each with a name and a meaning, and a recommended one that is among them | The task waits as "stopped", without the question |
| `problem` | A folder, ledger line, saved run or list of runs that cannot be read | |
| `cut` | The lists of GitHub that have more than the 100 that were read. Nothing failed; `queued` is then at least what it says | Empty |
| Failed | A saved run that the machine stopped, or whose process is gone | |
| Kind of work | The number of the stage, by `works` in the config | null, never a guess |
| AI of a running task | `ai` in the ledger line of an earlier run of it: the saved state of a live run is not opened | null |
| Deliveries of the week | The delivered list, by day of this computer, today and the 6 before. Without a driver: the last 100 pull requests that were merged | null in each day when the ledger, or that GitHub, was not read |
| Cost of the same days | `usage.cost_usd` in the ledger. A line has the total of its issue so far, so it counts for what is above the line before it, and whole when it is below: that run was discarded and started again. **Still short:** one started again whose first line is already above the last line of the discarded one counts only for the difference, and a run that was killed counts with the next line of its issue | null when no line of those days has a cost. `tasks` says how many issues have one |
| Share of the plan limit that is | That cost, times how much the used share rose for each unit of cost (`quota_before` and `quota_after`), over the past runs of all the projects. A fall is a reset and is left out. **An estimate, on the high side:** what the person or another project used during a run is in the rise too | null when the rises add up to less than 5% of the limit |
| How many tasks still fit | What is left of the limit, divided by the share of a dear past task (75th percentile) and of a cheap one (25th). It counts up to 100% of the limit, not up to where a driver stops | null under 5 merged tasks with a cost, or when the reading is older than its window |

The logs of all the projects are looked at for the plan limit at most every 30 seconds.
