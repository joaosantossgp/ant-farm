import type { Change, Land, Picture, Question, Review } from "./bridge";
import { sentBack, silentOf, stopOf, WAITS } from "./projects.ts";
import { minutesFor } from "./waiting.ts";

/** One thing that waits for the person, said for who never saw the task: the same parts for every kind, by rules and with no AI. */
type Wait = Land["waits"][number];
export type Kind = "question" | "look" | "research" | "final" | "green" | "stopped" | "label";
/** What a click does. `option`: the place of an option of the question. */
export type Does = "let_in" | "change" | "go_on" | "answer" | "option";
export type Choice = { does: Does; name: string; then: string; picture: string | null; recommended: boolean };
export type Ask = {
  kind: Kind;
  title: string;
  /** The question in its own words, when they are not fit to be the title: nobody answers what they cannot read. */
  asks: string | null;
  what: string | null; /** Why it needs the person. null: it is a question, and says so. */ reason: string | null; changes: string | null; otherwise: string;
  choices: Choice[];
  /** Of the recommended choice. null: nobody said it. */
  why: string | null;
  /** Why it recommends to leave it for later, which is no choice of the card. null: it does not. */
  later: string | null;
  /** What the agent did not explain, in words that go after "não explicou". Empty: it is ready to decide. */
  gaps: string[];
  /** It went back to its agent for that, so there is nothing to do. */
  returned: boolean;
  /** What happens when the person asks for a better one. null: they cannot, or need not. */
  explain: string | null;
  pictures: Picture[];
  time: string;
};

export const KINDS: Record<Kind, { name: string; icon: "thought" | "check" | "alert" | "bell" | "search" | "grid" }> = {
  question: { name: "Um agente pergunta", icon: "thought" }, look: { name: "Escolha de visual", icon: "grid" }, research: { name: "Uma pesquisa pergunta", icon: "search" }, final: { name: "Não tem volta", icon: "alert" },
  green: { name: "Pronta para entrar", icon: "check" }, stopped: { name: "Parou no meio", icon: "alert" }, label: { name: "Marcada para você", icon: "bell" },
};
const STAYS = { question: "Esta tarefa fica parada. As outras seguem.", green: "Fica pronta e guardada. Nada quebra.", stopped: "Fica parada e guardada. As outras seguem.", label: "Ela não anda enquanto espera você. Nada quebra." };

/** What an agent gets when the person asks for a better request. In English, for the agent. `ant_farm/acts.py` has the same words: a task without
 * a run goes on waiting after them. */
export const EXPLAIN = "The person could not tell what this asks, and decided nothing. Ask again, and change nothing else: in plain Portuguese, for somebody who never saw the task, say what it is, what changes for them, what happens if they do not choose, at least two options with the consequence of each, which one you recommend and why, with a picture when it is about something seen. The form is \"A request\" in docs/driver.md of Ant Farm.";

const HELD: [RegExp, string][] = [
  [/^it changes a screen/, "Ela muda uma tela, e só você diz se ficou bom."],
  [/^it changes the rules or the checks/, "Ela mexe nas regras do projeto, e essas só mudam com o seu sim."],
  [/^it changes more than documents and tests/, "Ela muda como o programa funciona. Sem você, só entram textos e testes."],
];
function reasonOf({ kind, why, questions, lacks }: Wait): string | null {
  if (questions.length) return null;
  if (kind === "label") return lacks.includes("text") ? "Alguém marcou esta tarefa para você, e a pergunta veio de um jeito que não dá para mostrar aqui." : "Alguém marcou esta tarefa para você, sem escrever a pergunta.";
  if (kind === "green") {
    const parts = (why ?? "").split("; ").map((one) => HELD.find(([form]) => form.test(one))?.[1] ?? (stopOf(one) && `${stopOf(one)}.`)).filter(Boolean);
    return parts.join(" ") || "Este projeto só deixa entrar com o seu sim.";
  }
  const known = stopOf(why ?? "");
  if (/^at stage \d+: the author is blocked/.test(why ?? "")) return "Falta algo que o agente não pode fazer ou decidir sozinho.";
  return known ? `${known}. Ninguém tenta de novo sem você.` : "O agente parou, e o motivo não está em palavras simples.";
}

const GAPS = { text: "a pergunta de um jeito claro", what: "o que é isto", changes: "o que muda para você", options: "o que cada opção faz", recommended: "o que recomenda", why: "o porquê da recomendação", pictures: "como fica, com uma foto" };
/** With "nem" between them, as the sentence denies them all. */
export const gapsOf = (gaps: string[]) => gaps.join(gaps.length > 2 ? ", " : ", nem ").replace(/, (?!.*, )(?!nem )/, ", nem ");

/** `name`: how the task is called in Portuguese, when that is known. `place`: which of several questions. `can`: what the window can do for it now. */
export function requestOf(wait: Wait, { name = null, says = null, place = 0, can }: { name?: string | null; says?: string | null; place?: number; can: { start: boolean; letIn: boolean; answer: boolean } }): Ask {
  const question: Question | undefined = wait.questions[place], from = question ?? wait.request, base = question ? "question" : wait.kind;
  const own = sentBack(wait) ? wait.lacks : question?.lacks ?? wait.lacks, lacks = new Set<string>(own);
  if (says) lacks.delete("what");
  if (lacks.has("recommended")) lacks.delete("why"); // one gap for both
  const gaps = Object.entries(GAPS).filter(([part]) => lacks.has(part)).map(([, words]) => words), ready = !own.length;
  const foreign = question && lacks.has("text"), advised = ready || question ? from?.recommended ?? null : null;
  const mine = (does: Exclude<Does, "option">, name: string, then: string): Choice => ({ does, name, then, picture: null, recommended: advised === does });
  const choices: Choice[] = question ? question.options.map(({ name, meaning, picture }) => ({ does: "option", name, then: meaning, picture, recommended: name === advised })) : [
    ...(wait.kind === "green" ? [
      ...(can.letIn ? [mine("let_in", "Pode entrar", "Entra agora, com um OK no Windows.")] : []),
      ...(can.start ? [mine("change", "Pedir mudança", "Você escreve, e o agente refaz.")] : []),
    ] : [
      ...(can.start && wait.kind === "stopped" ? [mine("go_on", "Tentar de novo", "O agente continua de onde parou. Se faltar a mesma coisa, ele para outra vez.")] : []),
      ...(can.answer ? [mine("answer", "Responder", wait.conversation === null ? "Você escreve, e a tarefa deixa de esperar você." : "Você escreve o que falta, e o agente continua.")] : []),
    ]),
  ];
  const title = question && !foreign ? question.text : name ?? WAITS[question ? "question" : wait.kind];
  return {
    kind: question ? question.kind ?? "question" : wait.kind, title, asks: foreign ? question.text : null,
    what: from?.what ?? says, reason: reasonOf(wait), changes: from?.changes ?? null, otherwise: from?.otherwise ?? STAYS[base],
    choices, why: advised === null ? null : from?.why ?? null, later: advised === "later" && !question ? from?.why ?? "" : null, gaps: ready ? [] : gaps.length ? gaps : ["tudo o que você precisa saber"],
    returned: sentBack(wait), explain: ready || sentBack(wait) || !can.answer ? null : wait.conversation === null ? "O pedido fica escrito na tarefa, e ela continua nesta lista." : "O agente escreve em português o que falta, e pergunta de novo.",
    pictures: from?.pictures ?? [], time: ready ? timeOf(minutesFor(wait)) : "menos de 1 min",
  };
}
const timeOf = (minutes: number) => (minutes < 1 ? "menos de 1 min" : `cerca de ${Math.ceil(minutes)} min`);
/** Whether the person has what they need to decide it. */
export const isReady = ({ lacks }: Pick<Wait, "lacks">) => !lacks.length;

/** One line of the proof. Only "good" is ticked. "soft": nobody noted it; "bad": it failed, or could not be read. */
export type Tick = { tone: "good" | "soft" | "hot" | "need" | "bad"; icon: "check" | "minus" | "history" | "alert"; says: string };
export const counted = (count: number, one: string) => `${count.toLocaleString("pt-BR")} ${one}${count === 1 ? "" : "s"}`;

/** The parts that a held run changed, the largest change first. `share`: of the largest one; null: GitHub did not say how many lines. */
export function partsOf({ parts }: Change) {
  const sized = (parts ?? []).map(({ name, files }) => ({ name: name ?? "Resto do projeto", files, lines: files.some(({ lines }) => lines === null) ? null : files.reduce((sum, { lines }) => sum + lines!, 0) }));
  const most = Math.max(1, ...sized.map(({ lines }) => lines ?? 0));
  return parts && sized.sort((a, b) => (b.lines ?? 0) - (a.lines ?? 0) || b.files.length - a.files.length)
    .map(({ name, files, lines }) => ({ name, files, size: lines ? counted(lines, "linha") : counted(files.length, "arquivo"), share: lines === null ? null : lines / most }));
}

export function checksOf({ checks, why }: Change): Tick {
  if (!checks) return { tone: "bad", icon: "alert", says: `Conferências não lidas: ${silentOf([{ github: { why } }]).split(": ").at(-1)}` };
  const count = (state: string) => checks.filter((one) => one.state === state).length, failed = count("failed"), pending = count("pending"), ran = failed + pending + count("green");
  const some = (few: number, one: string, more: string) => (ran === 1 ? `A conferência ${one}` : `${few} de ${ran} conferências ${few === 1 ? one : more}`);
  if (failed) return { tone: "bad", icon: "alert", says: some(failed, "falhou", "falharam") + (pending ? `, ${pending} ainda ${pending === 1 ? "roda" : "rodam"}` : "") };
  if (pending) return { tone: "hot", icon: "history", says: some(pending, "ainda roda", "ainda rodam") };
  if (!ran) return { tone: "soft", icon: "minus", says: checks.length ? "As conferências foram puladas" : "Ninguém anotou as conferências" };
  return { tone: "good", icon: "check", says: ran === 1 ? "A conferência passou" : `As ${ran} conferências passaram` };
}

/** `commit`: the one that the yes lets in. A review of an earlier one did not see all of it. */
export function reviewOf(review: Review | null, commit: string | null): Tick {
  if (!review) return { tone: "soft", icon: "minus", says: "Ninguém anotou a revisão" };
  if (review.head !== commit) return { tone: "need", icon: "alert", says: "A revisão é de antes da última mudança" };
  const open = review.points.filter(({ fixed }) => !fixed).length, fixed = review.points.length;
  if (open) return { tone: "need", icon: "alert", says: `A revisão deixou ${counted(open, "ponto")} em aberto` };
  return { tone: "good", icon: "check", says: `A revisão passou${fixed ? `, com ${counted(fixed, "ponto")} ${fixed === 1 ? "corrigido" : "corrigidos"}` : ""}` };
}
