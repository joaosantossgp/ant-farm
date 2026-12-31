/**
 * The only way from the page to Python. Everything goes through `callBridge`, where a simulated state can later answer
 * in place of Python. `Bridge` says what `Api` in ant_farm/__main__.py takes and gives.
 */
import type { Broke } from "./failures";
import type { Look } from "./look";

/** How the person likes the page: only what was chosen is there. Both maps are by the `repo` of a project, and a change
 * names only the projects that change. `stars`: false takes away the star a project has without a choice. `soils`: a key of
 * SOILS in `ui/src/scene/soils.ts`. `failures`: false keeps none of the app's own failures. `desk`: true opens what waits for the person on the "Mesa", and not in its place. */
export type Settings = Partial<Look & { stars: Record<string, boolean>; soils: Record<string, string>; failures: boolean; desk: boolean }>;

/** `said` and `thought`: a sentence of the agent. `refused`: why the command of the step before it was not let through.
 * `failed`: what its command answered, "" when nothing, drawn as text; a step whose `id` is above `line` came after it. null: nobody said that it failed. */
export type Step = { id: string; at: string; kind: "note" | "tool" | "refused" | "said" | "thought"; tool: string | null; text: string; failed: { answer: string; line: number } | null };
/** `number` is null for the lines before the first stage of a start. `until` is null while it runs, or when it stopped. */
export type Stage = { id: string; number: number | null; name: string; at: string; until: string | null; steps: Step[] };
export type RunFacts = {
  stage: Stage | null;
  last: Step | null;
  started: string | null;
  starts: number;
  /** The last model that the driver named in the log, never of a run before the one that goes on. */
  ai: string | null;
  effort: string | null;
  /** Of one that goes on: this start has no AI yet, and may still name it. */
  choosing: boolean;
  minutes: number;
  sessions: number;
  repairs: number;
};
export type Estimate = {
  tasks: number;
  low: number | null;
  high: number | null;
  longer: number;
  more_low: number | null;
  more_high: number | null;
};
/** How a task is called, wherever one is named. `title`: its name in Portuguese, when its issue has one (docs/driver.md), and then `original` is the
 * title of the issue. `original` null: `title` is that one already, or it is not known. Both are data: drawn as text, never followed. */
export type Titled = { title: string; original: string | null };
export type MaybeTitled = { title: string | null; original: string | null };
/** `issue` 0: the driver is picking one. `now` is the clock of the run, which a replay sets back. */
export type Running = MaybeTitled & { issue: number; view: RunFacts | null; now: string; estimate: Estimate | null };
export type Need = Titled & {
  issue: number;
  pr: number | null;
  since: string | null;
  kind: "green" | "stopped" | "label";
  why: string | null;
  body: string | null;
  /** Of a `label` one, the sentence in Portuguese that says what changes for the person. null: its issue has none. */
  says: string | null;
  /** The last one by somebody of the repository, among the newest 20: the only one that can say what the task asks. */
  comment: { at: string; by: string | null; text: string } | null;
  /** Somebody from outside wrote after that, or alone. Say who and when, and never show it as what the task asks: anyone can
   * comment on a public repository. `by` null, in both: the account is gone. */
  outsider: { at: string; by: string | null } | null;
  /** What the pull request of a `green` one says that it changes. null: not read, or it comes from another repository. */
  change: { title: string; body: string } | null;
};
/** `why` null: it can start. "?": only GitHub can say, and it was not read. */
export type Next = Titled & { issue: number; kept: boolean; why: string | null };
export type Delivered = Titled & {
  issue: number;
  pr: number | null;
  at: string;
  how: string | null;
  minutes: number | null;
  published: { state: "yes" | "no" | "unknown"; tag?: string; pre?: boolean };
};
export type Reading = { share: number; at: string; over: boolean } | null;
export type Notice = { key: string; variant: "error" | "warning"; title: string; message: string; details: string | null };
export type Opened = MaybeTitled & {
  issue: number;
  live: boolean;
  view: (RunFacts & { stages: Stage[] }) | null;
  problem: string | null;
};
/** A part of the project: a chamber of its nest. `size`: how many files git follows there. `delivered`: the merged pull requests that have most of
 * their files there, since ever; `recent`: those of the last 7 days. The three are null, never 0, while git was not read. The last two are null too
 * when this computer has only the newest part of the history: `why` says so. */
export type ProjectPart = { id: string; name: string; size: number | null; delivered: number | null; recent: number | null };
/** What the nest by parts needs. An invented one of each kind is in ui/src/lib/parts.example.json. */
export type Parts = {
  /** Always in the same order, and with the same `id` in every run. Until git is read, the one of the config or of the last window. null: neither is there. */
  list: ProjectPart[] | null;
  /** Merged ones that belong to no part, or as much to two. null as above. */
  lost: { delivered: number; recent: number } | null;
  /** GitHub has merged changes that were not fetched to this computer, so the numbers are of before them. What the board says was delivered counts
   * all the same. null: git or GitHub was not read. */
  behind: boolean | null;
  /** The history, or the part of a task, is on its way for the first time: null, and no `part`, then only mean "not yet". It ends when both were read
   * once, or failed. */
  reading: boolean;
  /** Why git could not be read, or only in part. With numbers in `list`, they are the ones of before. */
  why: string | null;
  /** By the number of the task, for all that `Board` names and for `waits`, `running` and `failed` of `Land`. One that is not there is
   * newer than this answer. `part`: the `id` of the one it touches most, null for none or two as much, and left out while it was not read. While the first
   * reading lasts it may be the one that the last window found. `cut`: how much of the building is done, 0 to 1. It is
   * 0 before the building and 1 only when it ended. null: nobody knows. The project has no driver, or the task has a branch, a pull request or a work
   * folder and no run (somebody may have built it by hand), or its log is gone, or it builds and no past task says how long that takes. */
  tasks: Record<string, { part?: string | null; cut: number | null }>;
  /** Let in just now, while this window was open. Each stays here for some minutes, so that no look misses it: show it once, by its number.
   * `delivered` and `recent` of its part count it already. */
  done: number[];
};
export type FrontTask = Titled & { issue: number };
export type FrontFailed = FrontTask & { why: string };
export type FrontNext = FrontTask & { ready: boolean; why: string | null };
export type FrontStuck = { kind: "failed" | "blocked"; issue: number; why: string };
/** One open milestone of GitHub as a front, in the order of its number. `name`, `original` and `sentence` are data: drawn as text. */
export type Front = {
  number: number;
  /** Name in Portuguese from `### Em português` in the milestone description, or the milestone title when missing. */
  name: string;
  /** Milestone title when `name` is in Portuguese and differs from it; null otherwise. */
  original: string | null;
  /** One sentence in Portuguese saying what the person gets. null: missing from the milestone description. */
  sentence: string | null;
  /** Tasks closed as completed (excluding not planned and goals). */
  done: number;
  /** Tasks in all (`done` plus open tasks in this front). */
  total: number;
  running: FrontTask[];
  waits: FrontTask[];
  failed: FrontFailed[];
  to_come: FrontNext[];
  /** When something in this front last moved (completed closures, open task updates, saved runs, or now while running). null: no task. */
  moved: string | null;
  /** True when the front has no open tasks (never called ready). null: none was read, and GitHub counts open ones here past the 100 read. */
  nothing_open: boolean | null;
  /** Whole days since `moved` when 7 or more. null: fewer, or an open task of this front was not read. */
  still_days: number | null;
  /** Non-empty when a task failed, or when every open task was read, none runs, waits, can start or was begun by somebody, and what is to come is blocked or refused. */
  stuck: FrontStuck[];
  /** True when the milestone's closed issues or the repository's open issues were cut past the first 100. */
  cut: boolean;
};
/** An open task with no open milestone, excluding parked tasks and goals, classified by the same standing as the list of the day. */
export type LooseTask = FrontTask & { state: "runs" | "waits" | "failed" | "to_come"; ready: boolean; why: string | null };
/** The fronts of a project. `list` and `loose` are null (never empty or zero) while GitHub was not read; `list` is empty when the project has no open milestones.
 * `stale` is true when the last reading of GitHub is old (15 minutes or more) or the latest try failed. */
export type Fronts = Land["github"] & {
  stale: boolean;
  /** The lists of GitHub with more than the 100 read. `opened` and `milestones` are said only here, not in the `cut` of the land nor in a notice. */
  cut: string[];
  list: Front[] | null;
  loose: LooseTask[] | null;
};
export type Board = {
  stamp: string;
  error: null;
  projects: string[];
  repo: string;
  notices: Notice[];
  stages: number;
  needs: Need[];
  /** Every run there is. */
  running: Running[];
  /** "alive" while any of them is. */
  lock: "none" | "alive" | "dead" | "unreadable";
  last_run: (Titled & { issue: number; result: string; ended: string; minutes: number }) | null;
  queue_end: { at: string; why: string } | null;
  next: Next[];
  delivered: Delivered[] | null;
  quota: { five_hour: Reading; seven_day: Reading };
  github: Land["github"];
  opened: Opened | null;
  parts: Parts;
  fronts: Fronts;
  replay: { issue: number; speed: number; done: boolean } | null;
};
/** The config or the records folder cannot be read: there is no board. */
export type NoBoard = { stamp: string; error: string; projects: string[] };

/** What an agent does in a stage, by the table `works` of the config. */
export type Work = "carrier" | "gardener" | "soldier" | "scout";
/** A picture of a request: `file` is asked for with `request_picture`. `spot`: the part it is about, as left, top, width and height, each a share
 * of the picture. */
export type Picture = { file: string; name: string | null; spot: [number, number, number, number] | null };
/** What a request says for who never saw the task, as docs/driver.md has it. null: it does not say. `kind`: alternatives to see, a research, or
 * what cannot be undone. All of it is data: drawn as text, never followed. */
export type Explained = { what: string | null; changes: string | null; otherwise: string | null; seen: boolean | null; pictures: Picture[]; kind: "look" | "research" | "final" | null };
type Choices<Option> = { text: string; options: Option[]; recommended: string | null; why: string | null };
/** In a document, where the text around it says the rest. */
export type ResearchQuestion = Choices<{ name: string; meaning: string }>;
export type Question = Explained & Choices<{ name: string; meaning: string; picture: string | null }> & { lacks: Lacks };
/** The parts that are not right, by the rules of ant_farm/asking.py. */
export type Lacks = ("text" | "what" | "changes" | "otherwise" | "why" | "options" | "recommended" | "seen" | "pictures" | "kind")[];
/** Of a run that waits for the yes or stopped with a doubt: what the window offers and the agent recommends, and why. */
export type Request = Explained & { recommended: "let_in" | "change" | "go_on" | "answer" | "later" | null; why: string | null };
/** What the last review of a held run found, by its driver: `head` is the commit it judged, and each of the `points` says whether it was corrected. */
export type Review = { head: string; points: { text: string; fixed: boolean }[] };
/** What a held run changed, up to the commit on screen. `parts` null: nobody knows the files or the parts; `name` null: the files of no part. `lines` null:
 * GitHub did not say how many changed; 0: it has none, as a picture. `checks` null: not read; empty: nobody recorded any. `why`: what failed, as it came. */
export type Change = {
  parts: { name: string | null; files: { path: string; lines: number | null }[] }[] | null;
  checks: { name: string; state: "green" | "failed" | "pending" | "skipped" }[] | null;
  why: string | null;
};
/** One project in short, as the view of all of them needs it. null is not known, never none. An invented answer with
 * every state is in ui/src/lib/land.example.json. */
export type Land = {
  index: number;
  name: string;
  repo: string;
  about: string | null;
  /** "none": there is no driver here, only GitHub. "running": any run is alive. With nothing in `running`, it is picking a task. */
  driver: "running" | "idle" | "dead" | "unreadable" | "none";
  /** Whether the config says how to open the driver. If not, the window can only order tasks and answer where there is no run. */
  can_start: boolean;
  /** The last reading of the plan limit is above what its driver said it accepts, so a start would wait for the renewal. `until`: when that
   * is; null: nobody said it. null: it is not above, or the driver never said what it accepts. */
  limited: { until: string | null } | null;
  /** What cannot be read: the whole records folder, or only a part of it. Then the rest still holds. */
  problem: string | null;
  /** The lists of GitHub that have more than the 100 that were read. Nothing failed: `queued` is then at least what it says. */
  cut: string[];
  /** `ai`: the last one that the log of this run named, and its `effort`. `choosing`: it named none yet, and may still do it; with `ai` null and
   * `choosing` false its driver does not say it. */
  running: (MaybeTitled & { issue: number; stage: { number: number; name: string } | null; work: Work | null; ai: string | null; effort: string | null; choosing: boolean; minutes: number | null })[];
  waits: (MaybeTitled & {
    issue: number;
    /** `title` is the name in Portuguese that its issue has, also when the title of the issue is the same and `original` is null. */
    named: boolean;
    kind: "question" | "green" | "stopped" | "label";
    /** Goes back in an `answer`, as it came. */
    since: string | null;
    pr: number | null;
    /** The one of the saved run, or, with no run, the 1 to 8 written in the last comment by somebody of the repository, in their order. Empty: none. */
    questions: Question[];
    /** Of a saved run without a question. null: its driver wrote none, or there is no run. */
    request: Request | null;
    /** Of a `green` one. null: nobody noted it, as an older driver. */
    review: Review | null;
    /** What all of it lacks together: then it is not ready for the person. */
    lacks: Lacks;
    /** Its driver says that it gives such a one back to the agent. If not, nobody writes what lacks before the person asks for it. */
    returns: boolean;
    /** Why it stopped or is held, in the words of the driver. null: there is no saved run. */
    why: string | null;
    /** Goes back in an `answer`: which conversation of the saved run asks. null: there is no run, and an answer goes to GitHub. */
    conversation: string | null;
    /** Goes back in a `let_in`: the last commit of `pr` at the last look at GitHub. null: not read, so nothing can be let in. */
    commit: string | null;
    /** Goes back in an `answer`: the mark of the comment that asks. null: a saved run asks, or no comment does. */
    version: string | null;
    /** When the person asked for a better request, and nobody wrote one yet, of a task without a run. */
    explained: string | null;
  })[];
  /** Stopped by the machine: nobody has to answer. The driver takes it up again, so it is counted in `queued` too. */
  failed: (MaybeTitled & { issue: number; why: string })[];
  /** How many can start, and the first of them. `queued` null: GitHub or the records were not read, or not what says whether the only ones left can start. */
  queued: number | null;
  next: (Titled & { issue: number }) | null;
  last: (Titled & { issue: number; at: string }) | null;
  /** What came in today, by the clock of this computer, the newest first. null: not read. */
  today: (Titled & { issue: number; at: string })[] | null;
  /** Deliveries of the last 7 days of this computer, today last. */
  week: (number | null)[];
  /** Of the same 7 days. `week`: nominal cost. `week_share`: about how much of the plan limit of 7 days that is, 1 being
   * all of it, and never more than all used by the last reading. It is null when the window turned after that reading,
   * or was renewed inside the 7 days. `tasks`: how many tasks say their cost. */
  spent: { week: number | null; week_share: number | null; tasks: number };
  /** What a past task of this project took, and never a promise about the next. `week_share`: of the plan limit of 7 days, 1 being all
   * of it. null: under 5 tasks, or not measured. */
  usual: { minutes: Usual | null; week_share: Usual | null };
  /** `why`: what `gh` said when it failed, as it came. */
  github: { at: string | null; failed: string | null; why: string | null; reading: boolean };
};
/** The 25th and the 75th percentile, and how many past tasks they rest on. */
export type Usual = { low: number; high: number; tasks: number };
/** How many more tasks fit in what is left, if they are dear and if they are cheap. null: not enough is known, or the
 * reading is older than its window (`over`). `tasks`: how many past ones it rests on. `resets`: when the window renews, which
 * only the AI itself says; null: it did not say it of this window. */
export type Fit = { share: number; at: string; over: boolean; fits: [number, number] | null; tasks: number; resets: string | null };
/** `error`: the config cannot be read, and there are no projects. `usage`: asking the AI itself how much is used. `can` false:
 * its program is not on this computer. `failed`: why the last answer did not come. */
export type Lands = {
  stamp: string; error: string | null; projects: Land[]; limit: { five_hour: Fit | null; seven_day: Fit | null };
  usage: { can: boolean; reading: boolean; failed: string | null };
};

/** One of all the tasks of a project. `at`: since when it waits, when it got ready, or when it was written; null: not known.
 * `why`: what keeps one of the queue from starting, as in `Next`. `title` null: only its number is known. */
export type Listed = MaybeTitled & { issue: number; group: "waits" | "runs" | "queue" | "unplanned" | "done"; at: string | null; why: string | null };
/** `at` null: GitHub did not give the whole list yet, and only what the board knows is in `tasks`. `goals`: how many parents of
 * other tasks were left out. `done`: when what got ready was read, which takes longer and can fail alone. */
export type AllTasks = { stamp: string; at: string | null; failed: string | null; why: string | null; reading: boolean; goals: number | null; done: string | null; tasks: Listed[] };
/** `more`: how many comments are older than these. `outside`: written by somebody who cannot write in the repository. */
export type TaskText = { by: string | null; outside: boolean; body: string; more: number; comments: { by: string | null; at: string; outside: boolean; text: string }[] };

/** What the person does to one task. Only a click may send one, and never what a title or a comment says.
 * `first`: in front of the others, in the window's own order. `start`: also takes up again a run that stopped. `stop`: the run
 * that works now, or takes back a `start` or a `let_in` that is still in the line. `let_in`: Windows asks in a dialog of its
 * own, outside the page, so the answer comes only after the person chose there.
 * `conversation` and `since` of an answer: of the `waits` that was on screen when the person began to write, not of a later look.
 * Another `since`, or another `version`, means another question, for a saved run too, and is refused as `changed`.
 * `back`: calls an answer that is `held` back, by the `id` of its act. It is no act of its own either.
 * `again`: of an answer that is `waits_driver`, by the `id` of its act, so its text is not needed. It is no act of its own: what
 * comes back is that answer, as it is now.
 * `file`: a next step of the `research` of that name becomes an issue. It has no task yet, so its `issue` is 0. `mark`: of the step on the screen. */
export type Deed =
  | { kind: "first" | "start" | "stop" }
  | { kind: "answer"; text: string; conversation: string | null; since: string | null; version: string | null }
  | { kind: "let_in"; pr: number; commit: string }
  | { kind: "file"; research: string; mark: string }
  | { kind: "again" | "back"; act: string };
type Kind = Exclude<Deed["kind"], "again" | "back">;
/** `sent`: still on its way. */
type OnItsWay =
  /** An answer in its first ten seconds, or until the window closes: `back` undoes it. */
  | { code: "held" }
  /** Its project or the computer takes no more runs at once. `front`: one that runs; null: it has a place, and goes in a moment. `project` null: one that this
   * window does not follow. `issue` null: a lock that cannot be read; 0: the driver is picking one. `ahead`: how many of the line go before. */
  | { code: "in_line"; front: { project: number | null; issue: number | null } | null; ahead: number }
  /** The driver refused a start only for the plan limit. It is opened again at `until`, when the limit renews; null: nobody said when,
   * and it is tried every half hour. */
  | { code: "waits_limit"; until: string | null }
  /** `starting`: the driver was opened and did not say yet that it has the task. `waits_receipt`: it did not say yet that it
   * took the command.
   * `sending`: on its way to GitHub. `waits_github`: it is its turn, and the GitHub of its project does not answer; it keeps its place
   * in the line and is tried again every 5 seconds, and those of other projects go before. */
  | { code: "starting" | "waits_receipt" | "sending" | "waits_github" }
  /** The driver had no room for one more run: the task touches a file of one that runs, every place is taken, or little memory is free. It is
   * opened again when a task that ran then in its project ends, or half an hour later; for the memory, 5 minutes later; for a shared file
   * or a place, when no task runs there any more, a minute later. */
  | { code: "shares_file" | "no_place" | "low_memory" }
  /** No start took the answer: it is kept for the next one, and `again`, or the same answer again, tries now. `because`: what keeps it
   * there, or kept the last try from being done; null: nothing that is known. */
  | { code: "waits_driver"; because: "no_driver" | "other_version" | "running" | "run_unreadable" | "changed" | "not_waiting" | null };
/** `refused`: nothing was done, but for `driver_died`, and the same act may be tried again. */
type Refusal =
  /** `other_version`: its driver follows another version of docs/driver.md, so it is asked for nothing. */
  | { code: "no_driver" | "other_version" | "replay" | "github" | "disk" | "not_open" | "too_old" }
  /** The local git could not read the research of a step. */
  | { code: "no_git" }
  /** About the run: it works now; it is green, so `let_in` is the way; it asks, so `answer` is; its saved state cannot be read.
   * `opening`: a stop, while the driver opens for a start, an answer or a yes: it cannot hear one yet, so try again in a moment. */
  | { code: "running" | "not_running" | "opening" | "held" | "asks" | "run_unreadable" }
  /** `waits_for_you`: the label is on it, so answer first. `not_ready`: neither marked as ready nor started before. */
  | { code: "waits_for_you" | "not_ready" | "not_in_queue" | "settings_broken" }
  /** `reason`: as `why` in `Next`. */
  | { code: "cannot_start"; reason: string }
  /** `changed`: the conversation, the question, the pull request or its commit is not the one that was on screen; or, while it waited in
   * the line, the run stopped again, or the labels say something else of what is published; or the step is not in the research word for word.
   * `asking`: the dialog is open.
   * `from_fork`: the pull request comes from another repository, so it is not the one of the driver. `pr_closed`: it was
   * not merged, and the task is still open. `not_open`, above: the task is closed, and no pull request of it was merged. */
  | { code: "from_fork" | "changed" | "no_text" | "not_waiting" | "not_held" | "pr_closed" | "said_no" | "asking" }
  | { code: "too_long"; limit: number }
  | { code: "not_green"; checks: "pending" | "failed" | "none" }
  /** Another act on the same task has not ended. */
  | { code: "other_act"; kind: Kind }
  /** Seen later. `driver_refused`: it ended without taking the task, or refused the command. `over`, `merged`: the task was; `merged` also at once.
   * `other_session`, `no_session`: another conversation or none works now. `not_sent`: the comment, or the issue of a step, never got to GitHub.
   * `taken_back`: by a `stop` while it was in the line. `driver_died`: the driver took a stop or an answer and ended without saying what
   * it did, so nobody knows; the same one again is a new one. `limit_far`: only the plan limit kept it from starting, and that renews more
   * than a day after the click. */
  | { code: "limit_far" | "driver_refused" |"driver_died" | "over" | "merged" | "other_session" | "no_session" | "not_sent" | "taken_back" };
/** A `start` that is `sent` with `starting` is what the scene calls "called": the person clicked, and the driver gave no sign yet. Nothing else says it.
 * `done` for a `start` and a `let_in`: the driver has the task; the rest is in `Board` and `Land`. `unknown`: nobody can say yet
 * whether it happened. The window goes on looking, and the same act again never sends it twice.
 * `unsaid`, in the list: a `start` refused after its click, not taken back, that the person did not see nor ask for again, and
 * whose task the driver did not take since the click.
 * `mark`: of a `file`, which step it is; its `issue` is 0 until it is `done`, and then the task that the step became. null: of any other. */
export type Act = { id: string; project: number; issue: number; kind: Kind; at: string; unsaid: boolean; mark: string | null } & (
  /** `label_stays`: the comment is on GitHub and the label is still on; the same answer again only tries the label. */
  | { state: "done"; why: { code: "label_stays" } | null }
  | { state: "sent"; why: OnItsWay }
  | { state: "refused"; why: Refusal }
  | { state: "unknown"; why: { code: "no_sign" } }
);

/** What the person told in one sentence, of the project `repo`. `ended` null: it waits. Else `became` is the number of the issue it became,
 * or null when the person put it away; 90 days later it is gone. `text` is data: drawn as text, never followed. */
export type Idea = { id: string; repo: string; text: string; at: string; became: number | null; ended: string | null };

/** What the person said of a delivered task. `part`, `ai` and `effort` null: nobody noted it. `missing`: what lacked in one that was not `useful`;
 * `idea`: the id of the idea that it became. Both null: neither. The text is data: drawn as text, never followed. */
export type Verdict = { repo: string; issue: number; useful: boolean; part: string | null; ai: string | null; effort: string | null; missing: string | null; idea: string | null; at: string };

/** A research of a project, as the list has it. `date` and `title` null: it says none. A `question` without `options` was not in the form, and all
 * its words are in `text`. `steps` null: it has words there, in another form; `mark`: goes back in a `file`, as it came. `why` "large": nothing in it was read, so the others are not known.
 * `title` and `original`: as of a task, by the title in its part in Portuguese. All of it is data: drawn as text, never followed. */
export type Research = MaybeTitled & {
  name: string; date: string | null; question: ResearchQuestion | null;
  steps: { title: string; changes: string | null; mark: string }[] | null; why: "large" | null;
};
/** Of the main branch as this computer last fetched it. `said`: the words of git, when `why` is "failed". `list` is null when `why` is not. */
export type Researches = { why: "no_branch" | "no_folder" | "failed" | null; said: string | null; list: Research[] | null };
/** `part`: what it says in Portuguese besides the question and the next steps; `next`: these, as written; `rest`: all outside that part. "": nothing there. */
export type OneResearch = { why: "no_branch" | "no_folder" | "no_such" | "large" | "failed" | null; said: string | null; research: (Research & { part: string; next: string; rest: string }) | null };
/** By the name of what was asked. A preference, never an approval. `by` "agent": an agent wrote down what the person said. */
export type Picks = Record<string, { variant: string; comment: string; picked_at: string; by: "owner" | "agent"; branch: string | null }>;

/** Of `tasks` finished ones: the middle one, and the 25th and the 75th percentile. null under 5 tasks. */
export type Spread = { tasks: number; p25: number | null; median: number | null; p75: number | null };
/** The finished tasks of some days. `days`: how many in each day that had any, as "2030-01-08". Under 5 tasks (`enough` false) nothing else is there. */
export type Measured = { tasks: number; days: Record<string, number> } & ({ enough: false } | {
  enough: true;
  minutes: Spread; input: Spread; cache_read: Spread; cache_write: Spread; output: Spread;
  /** In points of 100, only of the tasks that ran alone. They come as whole points, so a middle of 0 is not free: `per_task` is the mean. */
  points_five_hour: Spread & { per_task: number | null };
  /** How many ran beside another task. */
  beside: number;
  /** By the number of the stage: its part of all the time, 1 being all. `minutes`: what a task took in all of them, in the mean. Both null under 5. */
  stages: { tasks: number; parts: Record<string, number> | null; minutes: number | null };
  corrected: { tasks: number; of: number };
  started_again: { tasks: number; of: number };
  /** Minutes from ready to in, of the ones that waited for the person, among the `of` that say whether they did. */
  waited: Spread & { of: number };
});
/** One finished task of the last 30 days, for "Gestão". `points_five_hour` is null too when another task ran beside it, or when that is not known. */
export type MeasuredTask = MaybeTitled & {
  issue: number;
  minutes: number | null;
  points_five_hour: number | null;
  corrected: boolean | null;
  started_again: boolean | null;
};
/** `last`: the last 30 days, up to `at`; `before`: the 30 before them. `stages`: the name of each, by its number, as the driver wrote it. `problems`: what
 * of the records of this project was not read, in the words of ant_farm/measures.py. `others`: the projects with one, so nobody knows what ran beside.
 * `useful`: how many `of` the answers of the person say so, of any day, by part and by who did it. null: they cannot be read.
 * `tasks`: the finished tasks of the last 30 days, with the titles the window knows (the table keeps none).
 * `months`: by month ("2030-01"), up to the newest 12 that have rows. */
export type Management = {
  at: string; last: Measured; before: Measured; stages: Record<string, string>; problems: string[]; others: string[];
  useful: { parts: (Tally & Pick<Verdict, "part">)[]; makers: (Tally & Pick<Verdict, "ai" | "effort">)[] } | null;
  tasks: MeasuredTask[];
  months: Record<string, Measured>;
};
export type Tally = { useful: number; of: number };

/** Why a file is counted as sensitive: changed in at least 4 of the last 20 tasks on the main branch (`frequent`), or named in
 * "Files it touches" by 2 or more open tasks (`shared`). */
export type SensitiveRule =
  | { rule: "frequent"; count: number; of: number }
  | { rule: "shared"; count: number };

/** One folder (or first-level part of the nest) in the tree of the main branch. `about`: first line of its own AGENTS.md or README.md;
 * null when nobody wrote one, or for a config part spanning more than one folder. With `about` null, `about_file` is one that is there and
 * could not be read, and null when there is nothing to read. `changed_week`: files changed in the last 7 days; null
 * on a shallow clone. `running`: running tasks whose branch diff touches here; `planned`: tasks of the line whose "Files it touches" names
 * something here. `sensitive`: how many sensitive files are inside. */
export type TreeFolder = {
  name: string;
  path: string;
  part: string | null;
  files: number;
  size: number | null;
  changed_week: number | null;
  about: string | null;
  about_file: string | null;
  running: number[];
  planned: number[];
  sensitive: number;
};

/** One file in the tree of the main branch. `size`: bytes in git; null when the clone lacks its content. `changed_week`: changed in the
 * last 7 days; null on a shallow clone. `running` and `planned` stay told apart. `sensitive`: each rule it met. */
export type TreeFile = {
  name: string;
  path: string;
  size: number | null;
  changed_week: boolean | null;
  running: number[];
  planned: number[];
  sensitive: SensitiveRule[];
};

/** What could not be read, so nobody knows whether it touches a level: one `lock` entry (`issue` null) when at least one
 * lock file cannot be read, each running task whose branch diff failed (`running`), and each saved run whose state cannot be read (`saved`). */
export type TreeUnread =
  | { kind: "lock"; issue: null }
  | { kind: "running" | "saved"; issue: number };

/** One level of a project's tree, read from the main branch in the background only while looked at. `folders` and `files` are null while
 * `reading` is true for the first time, or when git failed or the path was refused (`why`). `github` and `driver` say whether `planned`/`shared`
 * and `running` could be read. `running` and `planned`: every task that touches this level or something in it, null with `folders`. One that is in
 * none of its `folders` and `files` touches what the main branch does not have yet, or a folder that holds parts. A planned name that matches no
 * file, folder or part of the main branch is not shown. `unread`: tasks that could not be read, null with `folders`; when non-empty, empty
 * `running` or `planned` does not mean nothing touches this level. `about` and `about_file`: as in `TreeFolder`. */
export type TreeLevel = {
  stamp: string;
  path: string;
  part: string | null;
  name: string;
  about: string | null;
  about_file: string | null;
  folders: TreeFolder[] | null;
  files: TreeFile[] | null;
  running: number[] | null;
  planned: number[] | null;
  unread: TreeUnread[] | null;
  reading: boolean;
  why: string | null;
  behind: boolean | null;
  github: boolean;
  driver: boolean;
};

/** One text file of the main branch, read from git up to `limit` bytes. Nothing outside the project, nothing git ignores, and no climbing path. */
export type TreeFileText = {
  path: string;
  size: number | null;
  limit: number;
  text: string | null;
  why: "invalid" | "not_found" | "not_file" | "too_large" | "binary" | "no_branch" | "failed" | null;
  said: string | null;
};

export type Bridge = {
  /** Fails only for what a page of ours never asks. */
  act(asked: { project: number; issue: number } & Deed): Act;
  /** Every act that is on its way, ended in the last day or is `unsaid` (up to 7 days), and the last 100 steps that were filed, the newest first, also those of another window. Ask again while one
   * is `sent` or `unknown`: `act` answers with its first state. No `first` in it, and no refusal that came at once.
   * An invented answer is in ui/src/lib/acts.example.json. */
  acts(asked: Record<string, never>): Act[];
  /** The person saw it on the card of its task: it is `unsaid` no more, in any window. */
  saw_act(asked: { id: string }): null;
  read(asked: { project: number; opened: number | null; stamp: string | null }): Board | NoBoard | { stamp: string };
  land(asked: { stamp: string | null }): Lands | { stamp: string };
  refresh(asked: { project: number }): null;
  /** Reads GitHub again when the list is old, or at once with `now`. */
  tasks(asked: { project: number; stamp: string | null; now?: boolean }): AllTasks | { stamp: string };
  /** Asks GitHub now, and fails when it does not answer. */
  task_text(asked: { project: number; issue: number }): TaskText;
  request_picture(asked: { project: number; issue: number; name: string }): { picture: string | null };
  /** Asks GitHub now, of a `green` one: `pr` and `commit` as they are in its `waits`, the same that go back in a `let_in`. */
  change(asked: { project: number; pr: number; commit: string }): Change;
  /** The newest first. Asked only when the person opens them, as the next one. */
  researches(asked: { project: number }): Researches;
  /** `name`: of one of that list. */
  research(asked: { project: number; name: string }): OneResearch;
  /** One level of a project's tree (`path` "" is the first level, which agrees with `Parts`). A folder inside a part is asked with
   * its `part`. Read in the background only while looked at. */
  tree(asked: { project: number; path?: string; part?: string | null; stamp?: string | null }): TreeLevel | { stamp: string };
  /** One text file of the main branch, up to its size limit. */
  tree_file(asked: { project: number; path: string }): TreeFileText;
  /** Fails when the file is broken, and then the next one fails too: it is never written over. */
  dev_picks(asked: Record<string, never>): Picks;
  /** The person clicked. In place of the pick of before; `variant` null takes it back. All the picks. */
  dev_pick(asked: { prototype: string; variant: string | null; comment?: string }): Picks;
  /** Reads every log again, so only when the person opens the panel or asks. Fails when the kept table is broken: it is never written over. */
  management(asked: { project: number }): Management;
  /** Asks the AI how much of the plan is used. The answer comes in `land`. */
  refresh_limit(asked: Record<string, never>): null;
  /** Fails when the file is broken, and then the other fails too: it is never written over. */
  settings(asked: Record<string, never>): Settings;
  /** What is not in `asked` stays, in the two maps too. */
  save_settings(asked: Settings): null;
  /** Only `ui/src/main.tsx` tells one. */
  note_failure(asked: Broke): null;
  /** All of them, also when their file is broken. Fails when it could not be deleted. */
  delete_failures(asked: Record<string, never>): null;
  /** Kept on this computer only. Fails when `text` is empty or has more than 2,000 characters, or when it could not be kept. */
  tell_idea(asked: { project: number; text: string }): Idea;
  /** The newest first. Fails when the file is broken, and then the other two fail too: it is never written over. */
  ideas(asked: { project: number }): Idea[];
  /** Fails when it does not wait any more. */
  put_away_idea(asked: { id: string }): null;
  /** null: the person said nothing of it. Fails when the file is broken, and then the next one fails too: it is never written over. */
  verdict(asked: { project: number; issue: number }): Verdict | null;
  /** In the place of the answer of before; `useful` null takes it back. Kept on this computer only. Fails when the task was not delivered, when `missing`
   * has more than 300 characters, or when it could not be kept. */
  judge(asked: { project: number; issue: number; useful: boolean | null; missing?: string | null; idea?: string | null }): Verdict | null;
  open_link(asked: { url: string }): null;
  replay_runs(asked: { project: number }): number[];
  replay_start(asked: { project: number; issue: number; speed: number }): null;
  replay_stop(asked: Record<string, never>): null;
};

declare global {
  interface Window {
    pywebview?: { api: { [K in keyof Bridge]?: (asked: Parameters<Bridge[K]>[0]) => Promise<ReturnType<Bridge[K]>> } };
  }
}

const ready = new Promise<void>((resolve) => {
  if (window.pywebview?.api?.read) resolve();
  else window.addEventListener("pywebviewready", () => resolve(), { once: true });
});

/** The errors that Python raised: it noted them itself, or expected them. */
export const fromPython = new WeakSet<object>();

export async function callBridge<K extends keyof Bridge>(method: K, asked: Parameters<Bridge[K]>[0]): Promise<ReturnType<Bridge[K]>> {
  await ready;
  const call = window.pywebview?.api[method];
  if (!call) throw new Error(`The window has no "${method}".`);
  return call(asked).catch((error: unknown) => { if (error instanceof Object) fromPython.add(error); throw error; });
}
