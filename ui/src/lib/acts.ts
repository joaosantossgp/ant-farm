import type { Act, Deed, Land } from "./bridge";
import { shortWhyOf, titleOf } from "./projects.ts";

/** What the page says of an act, in Portuguese. `tone`: "bad" only for what the person has to know that did not happen. */
export type Told = { tone: "soft" | "bad"; text: string; /** It stands in the line of the computer, or nearly so. */ line?: boolean };
type Code<State extends Act["state"]> = NonNullable<Extract<Act, { state: State }>["why"]>;

/** The title of a task of any project, by what the land knows of it. */
function named(lands: Land[], project: number, issue: number, here: number): string {
  const land = lands.find(({ index }) => index === project), of = land && [...land.running, ...land.waits, ...land.failed, land.next].find((task) => task?.issue === issue);
  const title = of ? titleOf(of) : `a tarefa ${issue}`;
  return project === here || !land ? title : `${title}, de ${land.name}`;
}

function sentOf(why: Code<"sent">, kind: Deed["kind"], lands: Land[], here: number): Told {
  if (why.code !== "in_line") return {
    starting: { tone: "soft" as const, text: "Abrindo o executor" }, waits_receipt: { tone: "soft" as const, text: kind === "stop" ? "Pedido enviado, o agente ainda não parou" : "Resposta entregue, o agente ainda não leu" },
    waits_driver: { tone: "soft" as const, text: "Resposta guardada, vai quando o executor abrir de novo" }, sending: { tone: "soft" as const, text: "Enviando a resposta ao GitHub" },
    waits_github: { tone: "soft" as const, text: "Chegou a vez, falta o GitHub responder", line: true },
  }[why.code];
  const { front, ahead } = why, more = ahead ? `, e mais ${ahead} na frente` : "";
  const behind = !front ? (ahead ? "" : "começa em instantes") : front.project === null ? "atrás de uma tarefa de outro projeto" : front.issue === null ? "atrás de outra tarefa"
    : front.issue === 0 ? "atrás de uma tarefa que está sendo escolhida" : `atrás de ${named(lands, front.project, front.issue, here)}`;
  return { tone: "soft", line: true, text: `Na vez, ${behind || `${ahead} na frente`}${behind ? more : ""}` };
}

const REFUSED: { [Name in Exclude<Code<"refused">["code"], "cannot_start" | "too_long" | "not_green" | "other_act">]: string } = {
  no_driver: "Este projeto não tem executor aqui", other_version: "O executor deste projeto é de outra versão", replay: "Isto é uma repetição, nada começa daqui", github: "O GitHub não respondeu, nada foi feito", disk: "Não deu para gravar neste computador",
  not_open: "A tarefa já foi fechada", too_old: "Ficou um dia na vez e saiu dela", running: "Já está rodando", not_running: "Já não está rodando", opening: "O executor ainda está abrindo, tente em um instante",
  held: "Está pronta e espera o seu “pode entrar”", asks: "O agente fez uma pergunta, responda primeiro", run_unreadable: "O que ficou guardado dela não pôde ser lido", waits_for_you: "Ela espera você, responda primeiro", not_ready: "Ainda não está marcada como pronta para começar",
  not_in_queue: "Já não está na fila", settings_broken: "A ordem não pôde ser guardada", from_fork: "Veio de fora do projeto, não entra por aqui", changed: "Mudou desde que você viu. Confira de novo", no_text: "Falta escrever a resposta",
  not_waiting: "Ela já não espera resposta", not_held: "Ela já não espera o seu sim", pr_closed: "A entrega dela já foi fechada", said_no: "Você cancelou, nada entrou", asking: "A pergunta do Windows já está aberta", driver_refused: "O executor não aceitou",
  driver_died: "O executor fechou antes de dizer o que fez", over: "A tarefa acabou antes", merged: "Já entrou", other_session: "Outra conversa já está em andamento", no_session: "A conversa com o agente já acabou", not_sent: "A resposta não chegou ao GitHub", taken_back: "Você tirou da vez",
};
const KINDS: Record<Deed["kind"], string> = { first: "A ordem", start: "O começo", stop: "A parada", answer: "Uma resposta", let_in: "O “pode entrar”" };
const CHECKS = { pending: "As verificações ainda não terminaram", failed: "As verificações falharam", none: "Ninguém verificou esta entrega" };

function refusedOf(why: Code<"refused">): Told {
  const text = why.code === "cannot_start" ? `Não pode começar: ${shortWhyOf(why.reason)}` : why.code === "too_long" ? `O texto passa de ${why.limit.toLocaleString("pt-BR")} letras` : why.code === "not_green" ? CHECKS[why.checks]
    : why.code === "other_act" ? `${KINDS[why.kind]} desta tarefa ainda está a caminho` : REFUSED[why.code];
  return { tone: ["said_no", "taken_back", "over", "merged"].includes(why.code) ? "soft" : "bad", text };
}

/** One act in one line. `here`: the project on the screen. */
export function actOf(act: Act, lands: Land[], here: number): Told {
  if (act.state === "sent") return sentOf(act.why, act.kind, lands, here);
  if (act.state === "refused") return refusedOf(act.why);
  if (act.state === "unknown") return { tone: "bad", text: "Não deu para confirmar se chegou" };
  if (act.why) return { tone: "bad", text: "A resposta chegou, mas a marca de espera ficou na tarefa" };
  return { tone: "soft", text: { first: "É a próxima", start: "Começou", stop: "Parou, e o trabalho está guardado", answer: "Resposta entregue", let_in: "Entrando, o executor confere e termina" }[act.kind] };
}

export const isOpen = ({ state }: Act) => state === "sent" || state === "unknown";

/** The act of a task that its card tells: what the last click got (`mine`), as it is now, or the newest one that is on its way or did not
 * happen. One that ended well tells itself: the task is somewhere else by then. */
export function lastOfTask(acts: Act[], project: number, issue: number, mine: Act | null): Act | null {
  const known = acts.filter((act) => act.project === project && act.issue === issue);
  if (mine) return known.find(({ id }) => id === mine.id) ?? mine;
  const [newest] = known;
  return known.find(isOpen) ?? (newest && (newest.state === "refused" ? newest.why.code !== "taken_back" && newest.why.code !== "said_no" : newest.why) ? newest : null);
}

/** The first sentence of what a pull request says that it changes, and how many pictures it has: only GitHub shows them. */
export function changeOf({ title, body }: { title: string; body: string }, lead: string): { says: string; pictures: number } {
  return { says: lead.match(/^.+?[.!?](?=\s|$)/s)?.[0] ?? (lead || title), pictures: body.match(/!\[[^\]]*\]\([^)]|<img\s/gi)?.length ?? 0 };
}
