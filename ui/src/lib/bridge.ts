/**
 * The only way from the page to Python. Everything goes through `callBridge`, where a simulated state can later answer
 * in place of Python. `Bridge` says what `Api` in ant_farm/__main__.py takes and gives.
 */
import type { Look } from "./look";

/** How the person likes the page: only what was chosen is there. Both maps are by the `repo` of a project, and a change
 * names only the projects that change. `stars`: false takes away the star a project has without a choice. `soils`: a key of
 * SOILS in `ui/src/scene/soils.ts`. */
export type Settings = Partial<Look & { stars: Record<string, boolean>; soils: Record<string, string> }>;

export type Step = { id: string; at: string; kind: "note" | "tool" | "refused"; tool: string | null; text: string };
/** `number` is null for the lines before the first stage of a start. `until` is null while it runs, or when it stopped. */
export type Stage = { id: string; number: number | null; name: string; at: string; until: string | null; steps: Step[] };
export type RunFacts = {
  stage: Stage | null;
  last: Step | null;
  started: string | null;
  starts: number;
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
/** `issue` 0: the driver is picking one. `now` is the clock of the run, which a replay sets back. */
export type Running = { issue: number; title: string | null; view: RunFacts | null; now: string; estimate: Estimate | null };
export type Need = {
  issue: number;
  title: string;
  pr: number | null;
  since: string | null;
  kind: "green" | "stopped" | "label";
  why: string | null;
  body: string | null;
  comment: { at: string; text: string } | null;
};
/** `why` null: it can start. "?": only GitHub can say, and it was not read. */
export type Next = { issue: number; title: string; kept: boolean; why: string | null };
export type Delivered = {
  issue: number;
  title: string;
  pr: number | null;
  at: string;
  how: string | null;
  minutes: number | null;
  published: { state: "yes" | "no" | "unknown"; tag?: string; pre?: boolean };
};
export type Reading = { share: number; at: string; over: boolean } | null;
export type Notice = { key: string; variant: "error" | "warning"; title: string; message: string; details: string | null };
export type Opened = {
  issue: number;
  title: string | null;
  live: boolean;
  view: (RunFacts & { stages: Stage[] }) | null;
  problem: string | null;
};
export type Board = {
  stamp: string;
  error: null;
  projects: string[];
  repo: string;
  notices: Notice[];
  stages: number;
  needs: Need[];
  running: Running | null;
  lock: "none" | "alive" | "dead" | "unreadable";
  last_run: { issue: number; title: string; result: string; ended: string; minutes: number } | null;
  queue_end: { at: string; why: string } | null;
  next: Next[];
  delivered: Delivered[] | null;
  quota: { five_hour: Reading; seven_day: Reading };
  github: Land["github"];
  opened: Opened | null;
  replay: { issue: number; speed: number; done: boolean } | null;
};
/** The config or the records folder cannot be read: there is no board. */
export type NoBoard = { stamp: string; error: string; projects: string[] };

/** What an agent does in a stage, by the table `works` of the config. */
export type Work = "carrier" | "gardener" | "soldier" | "scout";
/** One project in short, as the view of all of them needs it. null is not known, never none. An invented answer with
 * every state is in ui/src/lib/land.example.json. */
export type Land = {
  index: number;
  name: string;
  repo: string;
  about: string | null;
  /** "none": there is no driver here, only GitHub. "running" with nothing in `running`: it is picking a task. */
  driver: "running" | "idle" | "dead" | "unreadable" | "none";
  /** What cannot be read: the whole records folder, or only a part of it. Then the rest still holds. */
  problem: string | null;
  /** The lists of GitHub that have more than the 100 that were read. Nothing failed: `queued` is then at least what it says. */
  cut: string[];
  /** `ai`: the last one an earlier run of this task named. */
  running: { issue: number; title: string | null; stage: { number: number; name: string } | null; work: Work | null; ai: string | null; minutes: number | null }[];
  waits: {
    issue: number;
    title: string | null;
    kind: "question" | "green" | "stopped" | "label";
    since: string | null;
    pr: number | null;
    question: { text: string; options: { name: string; meaning: string }[]; recommended: string | null; why: string | null } | null;
  }[];
  /** Stopped by the machine: nobody has to answer. The driver takes it up again, so it is counted in `queued` too. */
  failed: { issue: number; title: string | null; why: string }[];
  /** How many can start, and the first of them. `queued` null: GitHub or the records were not read. */
  queued: number | null;
  next: { issue: number; title: string } | null;
  last: { issue: number; title: string; at: string } | null;
  /** Deliveries of the last 7 days of this computer, today last. */
  week: (number | null)[];
  /** Of the same 7 days. `week`: nominal cost. `week_share`: about how much of the plan limit of 7 days that is, 1 being
   * all of it, and never more than all used by the last reading. It is null when the window turned after that reading,
   * or was renewed inside the 7 days. `tasks`: how many tasks say their cost. */
  spent: { week: number | null; week_share: number | null; tasks: number };
  /** `why`: what `gh` said when it failed, as it came. */
  github: { at: string | null; failed: string | null; why: string | null; reading: boolean };
};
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
export type Listed = { issue: number; title: string | null; group: "waits" | "runs" | "queue" | "unplanned" | "done"; at: string | null; why: string | null };
/** `at` null: GitHub did not give the whole list yet, and only what the board knows is in `tasks`. `goals`: how many parents of
 * other tasks were left out. `done`: whether what got ready was read too; it takes longer. */
export type AllTasks = { stamp: string; at: string | null; failed: string | null; why: string | null; reading: boolean; goals: number | null; done: boolean; tasks: Listed[] };
/** `more`: how many comments are older than these. */
export type TaskText = { body: string; more: number; comments: { by: string | null; at: string; text: string }[] };

export type Bridge = {
  read(asked: { project: number; opened: number | null; stamp: string | null }): Board | NoBoard | { stamp: string };
  land(asked: { stamp: string | null }): Lands | { stamp: string };
  refresh(asked: { project: number }): null;
  /** Reads GitHub again when the list is old, or at once with `now`. */
  tasks(asked: { project: number; stamp: string | null; now?: boolean }): AllTasks | { stamp: string };
  /** Asks GitHub now, and fails when it does not answer. */
  task_text(asked: { project: number; issue: number }): TaskText;
  /** Asks the AI how much of the plan is used. The answer comes in `land`. */
  refresh_limit(asked: Record<string, never>): null;
  /** Fails when the file is broken, and then the other fails too: it is never written over. */
  settings(asked: Record<string, never>): Settings;
  /** What is not in `asked` stays, in the two maps too. */
  save_settings(asked: Settings): null;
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

export async function callBridge<K extends keyof Bridge>(method: K, asked: Parameters<Bridge[K]>[0]): Promise<ReturnType<Bridge[K]>> {
  await ready;
  const call = window.pywebview?.api[method];
  if (!call) throw new Error(`The window has no "${method}".`);
  return call(asked);
}
