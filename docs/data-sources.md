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
| `works` | Optional. The kind of work of a stage, by its number: `carrier` builds, `gardener` tests, `soldier` reviews, `scout` researches. A stage that is not here has no kind on screen |
| `labels` | `waits`: waits for the person. `ready`: may start. `goal`: a parent, never started. `exactly_one`: a prefix of which an issue needs one. `priority`: a prefix, then 0, 1, 2… |

A project without a driver leaves out `records`, `worktrees` and `stages`, the three together. Only its
GitHub is shown then, and a notice says so.

## Records on disk

Their format is described at the top of `ant_farm/records.py`. Looked at every 3 seconds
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
- `stage <n> started: <name>` and `stage <n> done` in the log. The stage called `Author session` is
  where the agent works. A saved run at stage 3 never finished its start.

## GitHub

Two `gh` calls, read-only, and one local `git` for branches, in the background: on
opening, on Refresh, and at most every 5 minutes. When a look fails, the one before stays
with its time, and the header and a notice say it failed.

| On screen | From |
|---|---|
| Waits for you, with no saved run | Open issues with the `waits` label. The label carries no reason: the text of the issue is shown |
| Next | Saved runs first, then `ready` issues by priority and number. **This order is worked out here**, by the rule the driver follows; the driver decides again when it starts |
| Published | Yes when the merge is in the newest release that is not a draft, or before it. Else "not published yet", or "not known" |

Up to 100 issues of each label are read. Past that, a warning says the list was cut.
