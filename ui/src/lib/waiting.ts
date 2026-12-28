import type { Land } from "./bridge";
import { versionOf } from "./interview.ts";
import { minutesOf } from "./projects.ts";

type Wait = Land["waits"][number];
/** One thing that waits for the person, and about how many minutes it takes. */
export type Waiting = { land: Land; wait: Wait; minutes: number };

/** One of all the projects, as it waits now: one that asks again, or something else, is another. */
export const keyOf = ({ land, wait }: Pick<Waiting, "land" | "wait">) => `${land.repo} ${wait.issue} ${versionOf(wait)}`;

/** What explains itself first. In that, what can be settled with a click, then what is ready and waits for a yes, what stopped, and the rest. */
const rankOf = ({ kind, questions, lacks }: Wait) => (lacks.length ? 4 : 0) + (questions.length && questions.every(({ options }) => options.length) ? 0 : kind === "green" ? 1 : kind === "stopped" ? 2 : 3);

const WORDS_A_MINUTE = 180, LEAST = 0.5;
/** Of what has no question to count the words of. shortcut: chosen by hand, until how long an answer takes is measured. */
const FIXED: Record<Wait["kind"], number> = { question: 2, green: 2, stopped: 3, label: 2 };
export function minutesFor({ kind, questions }: Wait): number {
  if (!questions.length) return FIXED[kind];
  const text = questions.flatMap(({ text, options }) => [text, ...options.flatMap(({ name, meaning }) => [name, meaning])]).join(" ");
  return Math.max(LEAST, (text.match(/\S+/g)?.length ?? 0) / WORDS_A_MINUTE);
}

/** Nobody knows since when: after the ones that say it. */
const sinceOf = ({ since }: Wait) => (since === null ? Number.MAX_VALUE : Date.parse(since));
/** Everything that waits, of all the projects: by its kind, and in each the one that waits longest first. */
export function waitingOf(lands: Land[]): Waiting[] {
  return lands.flatMap((land) => land.waits.map((wait) => ({ land, wait, minutes: minutesFor(wait) })))
    .sort((a, b) => rankOf(a.wait) - rankOf(b.wait) || sinceOf(a.wait) - sinceOf(b.wait));
}

/** "cerca de 4 min" for all of them, rounded up. "" when nothing waits. */
export function aboutOf(all: Waiting[]): string {
  const sum = all.reduce((total, { minutes }) => total + minutes, 0);
  return sum ? `cerca de ${minutesOf(Math.ceil(sum - 1e-9))}` : ""; // a sum of fractions can pass a whole number by a hair
}

/** The projects where more may wait than what is known: the records or GitHub were not read, are old, or were read only in part.
 * The ledger (`_read` in ant_farm/land.py) holds only runs that ended, and a run that died with nothing saved asks nothing: neither waits. */
export const unknownOf = (lands: Land[]) => lands.filter(({ problem, driver, github, cut }) => problem?.split("; ").some((one) => !/^(The ledger|A run ended) /.test(one)) || driver === "unreadable" || !github.at || github.failed !== null || cut.includes("waiting"));
