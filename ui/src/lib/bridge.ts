/**
 * The only way from the page to Python. Everything goes through `callBridge`, where a simulated state can later answer
 * in place of Python. `Bridge` says what `Api` in ant_farm/__main__.py takes and gives.
 */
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
  github: { at: string | null; failed: string | null; reading: boolean };
  opened: Opened | null;
  replay: { issue: number; speed: number; done: boolean } | null;
};
/** The config or the records folder cannot be read: there is no board. */
export type NoBoard = { stamp: string; error: string; projects: string[] };

type Bridge = {
  read(asked: { project: number; opened: number | null; stamp: string | null }): Board | NoBoard | { stamp: string };
  refresh(asked: { project: number }): null;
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
