import type { Step } from "./bridge";

/** A line of the list of steps: a step, or the commands between two sentences as one. */
export type Row = { id: string; step: Step } | { id: string; folded: Step[] };

/** What the agent itself says, and not what it does. */
export const isSentence = ({ kind }: Step) => kind === "said" || kind === "thought";

/** Whether the command at `at` was not let through: the refusal comes after its line and names its tool, and another command can lie between them. */
const wasRefused = (steps: Step[], at: number) => steps.slice(at + 1).find(({ tool }) => tool === steps[at]!.tool)?.kind === "refused";

/** The first command after `step` failed that was let through and is not said to have failed too. Two can run at once, so one that began before that is none. */
export const afterOf = (step: Step, steps: Step[]) => steps.find(({ id, kind, failed }, at) => step.failed && kind === "tool" && !failed && Number(id) > step.failed.line && !wasRefused(steps, at));

/** The steps of a stage as lines. `fold`: the agent speaks in this run, so its commands stay under the sentence before them, but one that
 * failed, which stays in sight. The id of folded ones is the first of them, which stays when more come. */
export function rowsOf(steps: Step[], fold: boolean): Row[] {
  const rows: Row[] = [];
  for (const step of steps) {
    const last = rows.at(-1);
    if (!fold || step.failed || !(step.kind === "tool" || step.kind === "refused")) rows.push({ id: step.id, step });
    else if (last && "folded" in last) last.folded.push(step);
    else rows.push({ id: step.id, folded: [step] });
  }
  return rows;
}

/** "12 comandos" and "1 negado", which is "" when all went through. A refusal has a line of its own after the one of its
 * command, so it is no command more. */
export function countOf(folded: Step[]): [string, string] {
  const refused = folded.filter(({ kind }) => kind === "refused").length, commands = Math.max(folded.length - refused, refused);
  return [`${commands} ${commands === 1 ? "comando" : "comandos"}`, refused ? `${refused} ${refused === 1 ? "negado" : "negados"}` : ""];
}
