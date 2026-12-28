import type { Land } from "./bridge";
import { sentBack, unreadOf } from "./projects.ts";
import { unknownOf, waitingOf, type Waiting } from "./waiting.ts";

/** What the list of the day holds, of all the projects or of the one the person is `inside`: what waits, what failed, what runs, what is next and
 * what came in today, in this order. What nobody read is apart, and never an empty list. */
type With<T> = T & { land: Land };
export type Day = {
  /** What went back to its agent is last: it is not the turn of the person. */
  waits: Waiting[];
  /** How many of them are. */
  asks: number;
  /** In a nest: what is the turn of the person in the other projects. */
  others: Waiting[];
  /** Everywhere: where more may wait than what is here, and where GitHub is still being read for the first time. */
  lost: Land[]; reading: Land[];
  failed: With<Land["failed"][number]>[];
  /** On the land: what of its records was not read, or that its driver died. In a nest its card says it. */
  broken: Land[];
  runs: With<Land["running"][number]>[];
  /** Nobody knows what runs in any of them. */
  blind: boolean;
  queued: number;
  /** The queue of some project was not read, so `queued` is at least that. */
  queueLost: boolean;
  /** The newest first. null: it was read nowhere. */
  today: With<NonNullable<Land["today"]>[number]>[] | null;
  /** More may have come in than what was read. */
  todayLost: boolean;
};

/** A driver that runs and has no task yet: an issue 0. */
const PICKING: Land["running"][number] = { issue: 0, title: null, original: null, stage: null, work: null, ai: null, minutes: null };
const by = <T>(lands: Land[], of: (land: Land) => T[]): With<T>[] => lands.flatMap((land) => of(land).map((one) => ({ ...one, land })));

export function dayOf(lands: Land[], inside: Land | null): Day {
  const own = inside ? [inside] : lands, turn = ({ wait }: Waiting) => !sentBack(wait), all = waitingOf(own), asks = all.filter(turn), unknown = unknownOf(lands);
  const first = ({ github, problem, driver }: Land) => github.reading && !github.at && !github.failed && problem === null && driver !== "unreadable";
  return {
    waits: [...asks, ...all.filter((one) => !turn(one))], asks: asks.length, others: inside ? waitingOf(lands.filter((land) => land !== inside)).filter(turn) : [],
    lost: unknown.filter((land) => !first(land)), reading: unknown.filter(first),
    failed: by(own, ({ failed }) => failed), broken: inside ? [] : own.filter((land) => unreadOf(land) !== null),
    runs: by(own, ({ running, driver }) => (running.length || driver !== "running" ? running : [PICKING])), blind: own.every(({ driver }) => driver === "unreadable"),
    queued: own.reduce((sum, { queued }) => sum + (queued ?? 0), 0), queueLost: own.some(({ queued }) => queued === null),
    today: own.every(({ today }) => today === null) ? null : by(own, ({ today }) => today ?? []).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
    todayLost: own.some(({ today, problem, github }) => today === null || problem !== null || !github.at || github.failed !== null),
  };
}

/** What is the turn of the person in all the projects, for a sign: `unknown` when somewhere it was not read, or not yet. */
export const callsOf = (lands: Land[]) => ({ waits: waitingOf(lands).filter(({ wait }) => !sentBack(wait)).length, unknown: unknownOf(lands).length > 0 });
export const callWords = (waits: number, unknown: boolean) =>
  waits ? `${waits} ${waits === 1 ? "espera" : "esperam"} você${unknown ? ", e pode haver mais" : ""}` : unknown ? "não se sabe o que espera você" : "nada espera você";
/** A count as a sign: "3?" when there may be more, "?" when none is known. */
export const signOf = (count: number, more: boolean) => (more ? `${count || ""}?` : count);

const NAMES = new Intl.ListFormat("pt-BR"), FEW = 3;
/** The projects by name, or only how many when they are too many for a line. */
export const namesOf = (lands: Land[]) => (lands.length > FEW ? `${lands.length} projetos` : NAMES.format(lands.map(({ name }) => name)));
/** Where more may wait than what is on the screen. null: nowhere. */
export const lostOf = (lost: Land[]) => (lost.length ? `Não se sabe tudo o que espera você em ${namesOf(lost)}` : null);
