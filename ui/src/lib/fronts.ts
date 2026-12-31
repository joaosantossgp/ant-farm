import type { Front, Fronts, FrontTask, Land, Parts } from "./bridge";
import type { Day } from "./day";
import { agoOf, sentBack, stopsOf, titleOf, whyOf } from "./projects.ts";

/** What the fronts of a project say beside its nest, from what the board tells of them. What nobody read has words here, and is never an empty front. */

export type State = "done" | "runs" | "waits" | "back" | "failed" | "to_come";

type Wait = Land["waits"][number];
/** What waits in a front: the turn of the person, and what its driver gave back to the agent. One that the list of the day does not have yet is the turn of the person. */
export function waitsOf({ waits }: Front, land: Land): { turn: { task: FrontTask; wait: Wait | null }[]; back: { task: FrontTask; wait: Wait }[] } {
  const all = waits.map((task) => ({ task, wait: land.waits.find(({ issue }) => issue === task.issue) ?? null }));
  return { turn: all.filter(({ wait }) => !wait || !sentBack(wait)), back: all.flatMap(({ task, wait }) => (wait && sentBack(wait) ? [{ task, wait }] : [])) };
}

/** One for each task of the bar: `title` null for what came in, which nobody names here. */
export function blocksOf(front: Front, land: Land): { state: State; title: string | null }[] {
  const { turn, back } = waitsOf(front, land), of = (state: State, tasks: FrontTask[]) => tasks.map((task) => ({ state, title: titleOf(task) }));
  return [
    ...Array.from({ length: front.done }, () => ({ state: "done" as const, title: null })), ...of("runs", front.running),
    ...of("waits", turn.map(({ task }) => task)), ...of("back", back.map(({ task }) => task)), ...of("failed", front.failed), ...of("to_come", front.to_come),
  ];
}
/** "3 de 9", with a "?" when GitHub has more than what was read. */
export const countOf = ({ done, total, cut }: Front) => `${done} de ${total}${cut ? "?" : ""}`;

export const NOTHING_OPEN = "Nada aberto. Falta alguma coisa?";
export const NO_SENTENCE = "Ninguém escreveu o que você ganha com ela";

const inside = (words: string) => words[0].toLowerCase() + words.slice(1);
/** Whether a front is stuck and why, what failed first: a line each. `bad`: something failed or was not read. Empty: it moves. */
export function stuckOf({ stuck, still_days: days, nothing_open: closed }: Front): { bad: boolean; says: string }[] {
  const failed = stuck.filter(({ kind }) => kind === "failed"), blocked = stuck.filter(({ kind }) => kind === "blocked"), more = (all: unknown[]) => (all.length > 1 ? `, e mais ${all.length - 1}` : "");
  return [
    ...(failed.length ? [{ bad: true, says: `Parou: ${inside(stopsOf(failed[0].why))}${more(failed)}` }] : []),
    ...(blocked.length ? [{ bad: false, says: `${days ? `Nada anda há ${days} dias` : "Travada"}: ${inside(whyOf(blocked[0].why))}${more(blocked)}` }] : []),
    ...(days && !blocked.length ? [{ bad: false, says: `Nada anda há ${days} dias` }] : []),
    ...(closed === null ? [{ bad: true, says: "Não se sabe o que está aberto nela" }] : []),
  ];
}

type Places = Parts["tasks"];
/** The parts that the open tasks of a front touch, null for what belongs nowhere. null: none of them is known, so none is lit. */
export function touchedBy({ running, waits, failed, to_come }: Front, places: Places): ReadonlySet<string | null> | null {
  const found = new Set([...running, ...waits, ...failed, ...to_come].flatMap(({ issue }) => { const part = places[issue]?.part; return part === undefined ? [] : [part]; }));
  return found.size ? found : null;
}
/** How many fronts have somebody now in each part: who runs, waits or stopped there. What belongs nowhere is not one place, so it is not here. */
export function crowdOf(fronts: Front[], places: Places): ReadonlyMap<string, number> {
  const found = new Map<string, number>();
  for (const { running, waits, failed } of fronts)
    for (const part of new Set([...running, ...waits, ...failed].map(({ issue }) => places[issue]?.part))) if (part) found.set(part, (found.get(part) ?? 0) + 1);
  return found;
}

/** What of the day is in no front. One that a front has in another group stays here too, until both were read again: it is never in neither. */
export function outsideOf(day: Day, fronts: Front[]): Day {
  const held = (of: (front: Front) => FrontTask[]) => { const issues = new Set(fronts.flatMap(of).map(({ issue }) => issue)); return ({ issue }: { issue: number }) => !issues.has(issue); };
  const waits = held((front) => front.waits), failed = held((front) => front.failed), runs = held((front) => front.running);
  return { ...day, waits: day.waits.filter(({ wait }) => waits(wait)), failed: day.failed.filter(failed), runs: day.runs.filter(runs) };
}

/** Why the fronts are not there. `failed`: the board did not come. null: they were read, also when there are none. */
export function unreadFronts(fronts: Fronts | null, failed: boolean): { bad: boolean; says: string } | null {
  if (fronts?.list) return null;
  return (fronts ? fronts.failed !== null || !fronts.reading : failed) ? { bad: true, says: "As frentes não foram lidas" } : { bad: false, says: "Lendo as frentes" };
}
/** What the fronts on the screen lack: their age, and that GitHub has more than was read. */
export const oldFronts = ({ stale, at, cut }: Fronts, now: Date) => [
  ...(stale && at ? [`Frentes vistas ${agoOf(at, now)}`] : []), ...(cut.includes("milestones") || cut.includes("opened") ? ["Do GitHub, só os 100 primeiros"] : []),
];
