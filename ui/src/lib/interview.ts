import type { Land } from "./bridge";

/** The steps of an answer: which question is on the card, what is still open, and what is sent. */
type Wait = Land["waits"][number];
type Of = Pick<Wait, "conversation" | "since" | "version" | "questions">;
/** To one question. `taken`: the option is there by "Decidir o resto", and the person did not choose it. */
export type Said = { picked: string | null; text: string; taken: boolean };
/** What the person said and did not send, by the place of each question; a task that waits without one has one place. `at`: the place on the card,
 * and of which questions. `of`: what waited on the screen when they began. */
export type Draft = { said: Said[]; at: { place: number; on: string } | null; of: Of | null };
export const EMPTY: Draft = { said: [], at: null, of: null };

const BLANK: Said = { picked: null, text: "", taken: false };
/** What waits, and which version of it: with another one, it is another request. */
export const versionOf = ({ conversation, since, version, questions }: Of) => JSON.stringify([conversation, since, version, questions]);
const isBlank = ({ picked, text }: Said) => !picked && !text.trim();

/** Which question is on the card. Others that came in their place begin at the first. */
export const placeOf = ({ at }: Draft, wait: Wait) => (at?.on === versionOf(wait) ? at.place : 0);
/** What was said to each of the questions that wait now. An option that a question does not have was picked for another one,
 * and one that was taken holds only while it is the recommended one. */
export const saidOf = ({ said }: Draft, { questions }: Wait): Said[] => Array.from({ length: questions.length || 1 }, (_, place) => {
  const one = said[place] ?? BLANK, asked = questions[place];
  return asked?.options.some(({ name }) => name === one.picked) && (!one.taken || one.picked === asked.recommended) ? one : { ...BLANK, text: one.text };
});
/** It was said to what waited before, so only a click that says so sends it. The questions count too: in a comment they can change while the label, and
 * so `since`, stays. */
export const isOlder = (draft: Draft, wait: Wait) => draft.of !== null && versionOf(draft.of) !== versionOf(wait) && !saidOf(draft, wait).every(isBlank);

function withSaid(draft: Draft, wait: Wait, said: Said[]): Draft {
  return { ...draft, said, of: said.every(isBlank) ? null : draft.of && !saidOf(draft, wait).every(isBlank) ? draft.of : wait };
}
const change = (draft: Draft, wait: Wait, part: Partial<Said>) => withSaid(draft, wait, saidOf(draft, wait).map((one, place) => (place === placeOf(draft, wait) ? { ...one, ...part } : one)));
/** Another question of the same ones on the card: `by` places on, or back. */
export const move = (draft: Draft, wait: Wait, by: number): Draft => ({ ...draft, at: { place: Math.max(0, Math.min(placeOf(draft, wait) + by, wait.questions.length - 1)), on: versionOf(wait) } });
export const write = (draft: Draft, wait: Wait, text: string) => change(draft, wait, { text });
/** A click on an option goes to the next question. On the one the person chose already, it takes the choice back, and stays. */
export function pick(draft: Draft, wait: Wait, name: string): Draft {
  const { picked, taken } = saidOf(draft, wait)[placeOf(draft, wait)];
  return name === picked && !taken ? change(draft, wait, { picked: null }) : move(change(draft, wait, { picked: name, taken: false }), wait, 1);
}
/** With the recommendation in each question that is open, and the last one on the card. null: there is no rest, or one of them has no recommendation.
 * What cannot be undone is never decided so: it stays open, and is the one on the card. */
export function decideRest(draft: Draft, wait: Wait): Draft | null {
  const { questions } = wait, said = saidOf(draft, wait), isRest = (one: Said, place: number) => isBlank(one) && questions[place].kind !== "final";
  if (questions.length < 2 || !said.some(isRest) || said.some((one, place) => isRest(one, place) && !questions[place].recommended)) return null;
  const decided = said.map((one, place) => (isRest(one, place) ? { ...one, picked: questions[place].recommended, taken: true } : one)), open = decided.findIndex(isBlank);
  return move({ ...withSaid(draft, wait, decided), at: null }, wait, open < 0 ? questions.length : open);
}

/** Whether the question on the card has its answer: only then the next one comes. */
export const isAnswered = (draft: Draft, wait: Wait) => !isBlank(saidOf(draft, wait)[placeOf(draft, wait)]);
const quoted = (text: string) => text.trim().replace(/^/gm, "> ");
/** What is sent, or null while a question is open. A comment on GitHub has each question, quoted: who reads it later sees to what the person said
 * yes, and what they did not choose. The agent of a saved run knows what it asked. */
export function textOf(draft: Draft, wait: Wait): string | null {
  const said = saidOf(draft, wait), { questions } = wait;
  if (said.some(isBlank)) return null;
  const words = said.map(({ picked, text }) => [picked, text.trim()].filter(Boolean).join("\n\n"));
  if (wait.conversation !== null || !questions.length) return words.join("\n\n");
  if (questions.length === 1) return `${quoted(questions[0].text)}\n\n${words[0]}`;
  const taken = said.flatMap((one, place) => (one.taken ? [place + 1] : []));
  const parts = questions.map(({ text }, place) => `${quoted(`Question ${place + 1} of ${questions.length}\n\n${text.trim()}`)}\n\n${words[place]}`);
  return [...parts, ...(taken.length ? [`---\n\nTaken from the recommendation, and not chosen by the person: the option of question ${taken.join(", ")}.`] : [])].join("\n\n");
}
