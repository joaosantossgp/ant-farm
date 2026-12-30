import type { Act, Board, Land, MaybeTitled } from "./bridge";
import { formatNext, formatTime } from "./format.ts";
import { shortWhyOf, titleOf } from "./projects.ts";

/** What the page says of an act, in Portuguese. `tone`: "bad" only for what the person has to know that did not happen. */
export type Told = { tone: "soft" | "bad"; text: string; /** It stands in the line of the computer, or nearly so. */ line?: boolean };
type Code<State extends Act["state"]> = NonNullable<Extract<Act, { state: State }>["why"]>;

/** "de" and the title of a task of any project, by what the land knows of it. */
function ofTask(lands: Land[], project: number, issue: number, here: number): string {
  const land = lands.find(({ index }) => index === project), of = land && [...land.running, ...land.waits, ...land.failed, land.next].find((task) => task?.issue === issue);
  const title = of?.title ? `de ${titleOf(of)}` : `da tarefa ${issue}`;
  return project === here || !land ? title : `${title}, de ${land.name}`;
}

function sentOf(why: Code<"sent">, kind: Act["kind"], lands: Land[], here: number): Told {
  if (why.code === "waits_limit") return { tone: "soft", line: true, text: why.until ? `Começa às ${formatTime(why.until)}, quando o limite renovar` : "Começa quando o limite renovar" };
  if (why.code === "waits_driver") return why.because ? { tone: "bad", text: `Resposta guardada, ainda não foi. ${REFUSED[why.because]}` } : { tone: "soft", text: "Resposta guardada, vai quando o executor abrir de novo; se você tentar agora, espera a vez por até um dia" };
  if (why.code !== "in_line") return {
    held: { tone: "soft" as const, text: "Resposta dada, vai em instantes" },
    starting: { tone: "soft" as const, text: "Abrindo o executor" }, waits_receipt: { tone: "soft" as const, text: kind === "stop" ? "Pedido enviado, o agente ainda não parou" : "Resposta enviada, o agente ainda não leu" },
    sending: { tone: "soft" as const, text: kind === "file" ? "Criando a tarefa no GitHub" : "Enviando a resposta ao GitHub" },
    waits_github: { tone: "soft" as const, text: "Chegou a vez, falta o GitHub responder", line: true },
    shares_file: { tone: "soft" as const, text: "Na vez, mexe em um arquivo de outra tarefa que está rodando. Começa quando ela terminar, ou se você parar a outra", line: true },
    no_place: { tone: "soft" as const, text: "Na vez, o executor já está com todos os lugares ocupados. Começa quando uma tarefa terminar, ou se você parar uma", line: true },
    low_memory: { tone: "soft" as const, text: "Na vez, falta memória livre no computador. Feche o que não está usando: o app tenta de novo a cada 5 minutos", line: true },
  }[why.code];
  const { front, ahead } = why, more = ahead ? `, e mais ${ahead} na frente` : "";
  const behind = !front ? (ahead ? "" : "começa em instantes") : front.project === null ? "atrás de uma tarefa de outro projeto" : front.issue === null ? "sem saber quem roda agora"
    : front.issue === 0 ? "atrás de uma tarefa que está sendo escolhida" : `atrás ${ofTask(lands, front.project, front.issue, here)}`;
  return { tone: "soft", line: true, text: `Na vez, ${behind || `${ahead} na frente`}${behind ? more : ""}` };
}

const REFUSED: { [Name in Exclude<Code<"refused">["code"], "cannot_start" | "too_long" | "not_green" | "other_act">]: string } = {
  no_driver: "Este projeto não tem executor aqui", other_version: "O executor deste projeto é de outra versão", replay: "Isto é uma repetição, nada começa daqui", github: "O GitHub não respondeu, nada foi feito", disk: "Não deu para gravar neste computador",
  not_open: "A tarefa já foi fechada, sem entrega", too_old: "Ficou um dia na vez e saiu dela", running: "Já está rodando", not_running: "Já não está rodando", opening: "O executor ainda está abrindo, tente em um instante",
  held: "Está pronta e espera o seu “pode entrar”", asks: "O agente fez uma pergunta, responda primeiro", run_unreadable: "O que ficou guardado dela não pôde ser lido", waits_for_you: "Ela espera você, responda primeiro", not_ready: "Ainda não está marcada como pronta para começar",
  not_in_queue: "Já não está na fila", settings_broken: "A ordem não pôde ser guardada", from_fork: "Veio de fora do projeto, não entra por aqui", changed: "Entrou algo novo neste trabalho depois que você abriu, e nada foi feito. Olhe de novo e escolha", no_text: "Falta escrever a resposta",
  not_waiting: "Ela já não espera resposta", not_held: "Ela já não espera o seu sim", pr_closed: "A entrega dela já foi fechada", said_no: "Você cancelou, nada entrou", asking: "A pergunta do Windows já está aberta", driver_refused: "O executor não aceitou",
  driver_died: "O executor fechou antes de dizer o que fez", over: "A tarefa acabou antes", merged: "Já entrou", other_session: "Outra conversa já está em andamento", no_session: "A conversa com o agente já acabou", not_sent: "A resposta não chegou ao GitHub", taken_back: "Você tirou da vez",
  limit_far: "O limite demora mais de um dia para renovar. Peça de novo depois disso", no_git: "A pesquisa não pôde ser lida, nada foi feito",
};
/** Of a step of a research, what the words above would say wrong. */
const NOT_FILED: Partial<typeof REFUSED> = { changed: "Este passo mudou na pesquisa. Abra a pesquisa de novo", not_sent: "A tarefa não chegou ao GitHub" };
const KINDS: Record<Act["kind"], string> = { first: "A ordem", start: "O começo", stop: "A parada", answer: "Uma resposta", let_in: "O “pode entrar”", file: "A criação" };
const CHECKS = { pending: "As verificações ainda não terminaram", failed: "As verificações falharam", none: "Ninguém verificou esta entrega" };

function refusedOf(why: Code<"refused">, kind: Act["kind"]): Told {
  const text = why.code === "cannot_start" ? `Não pode começar: ${shortWhyOf(why.reason)}` : why.code === "too_long" ? `O texto passa de ${why.limit.toLocaleString("pt-BR")} letras` : why.code === "not_green" ? CHECKS[why.checks]
    : why.code === "other_act" ? `${KINDS[why.kind]} desta tarefa ainda está a caminho` : why.code === "merged" && kind === "let_in" ? "Já entrou, não precisa mais do seu sim" : why.code === "taken_back" && kind === "answer" ? "Resposta desfeita, nada foi enviado" : (kind === "file" && NOT_FILED[why.code]) || REFUSED[why.code];
  return { tone: ["said_no", "taken_back", "over", "merged", "limit_far"].includes(why.code) ? "soft" : "bad", text };
}

/** One act in one line. `here`: the project on the screen. */
export function actOf(act: Act, lands: Land[], here: number): Told {
  if (act.state === "sent") return sentOf(act.why, act.kind, lands, here);
  if (act.state === "refused") return refusedOf(act.why, act.kind);
  if (act.state === "unknown") return { tone: "bad", text: "Não deu para confirmar se chegou" };
  if (act.why) return { tone: "bad", text: "A resposta chegou, mas a marca de espera ficou na tarefa" };
  return { tone: "soft", text: { first: "É a próxima", start: "Começou", stop: "Parou, e o trabalho está guardado", answer: "Resposta entregue", let_in: "Entrando, o executor confere e termina", file: `Virou a tarefa ${act.issue}` }[act.kind] };
}

/** What a start would do while the limit is above what the driver accepted when it last refused one: `when` goes after the word of its button, `says` over it. */
export function limitedOf({ limited }: Land, now: Date): { when: string; says: string } | null {
  if (!limited) return null;
  const { until } = limited;
  if (until && Date.parse(until) - now.getTime() > 86_400_000) return { when: "", says: `O limite passou do que o executor aceitava na última recusa e só renova ${formatNext(until, now)}. Se isso não mudou, antes disso não começa` };
  return { when: until ? ` às ${formatTime(until)}` : " quando renovar", says: "O limite passou do que o executor aceitava na última recusa. Se isso não mudou, fica na vez e começa quando ele renovar" };
}

export const isOpen =({ state }: Act) => state === "sent" || state === "unknown";

/** What the last click on a task got. `listed`: it was in what Python keeps. `moment`: how the task was when a card first said the end of
 * it; null: no card did yet. `since`: of an answer, since when the task waited that it answers. */
export type Mine = { act: Act; listed: boolean; moment: string | null; since?: string | null };
/** The same, as it is now. null: it has nothing more to say, for the task moved on since it ended (`now`: its state, then the rest), or
 * Python keeps it no longer. `waits`: since when the task waits now. */
export function follow(mine: Mine, acts: Act[], now: string, waits?: string | null): Mine | null {
  const { act: before, listed, moment } = mine;
  const found = acts.find(({ id }) => id === before.id), act = found && (isOpen(before) || !isOpen(found)) ? found : before; // a list read before the end came
  if (isOpen(act)) return listed && !found ? null : { ...mine, act, listed: listed || Boolean(found), moment: null };
  if (act.kind === "answer" && act.state === "done" && !act.why && waits !== undefined && waits !== mine.since) return null; // it would stand over a new question
  // What was refused because the task changed has to be said just when the new one shows. Of an answer, its text says it: see `Deeds.tsx`.
  const stays = act.state === "refused" && act.why.code === "changed" && act.kind !== "answer", of = (words: string) => (stays ? words.split(" ")[0] : words);
  return moment !== null && of(moment) !== of(now) ? null : { ...mine, act, listed: listed || Boolean(found), moment: now };
}

/** The act of a task that its card tells: what is on its way, then what the last click got (`mine`), then the newest one, when it did not
 * happen. One that ended well tells itself: the task is somewhere else by then. `over`: the one that has nothing more to say. */
export function lastOfTask(acts: Act[], project: number, issue: number, mine: Act | null, over: string | null = null): Act | null {
  const known = acts.filter((act) => act.project === project && act.issue === issue && act.kind !== "file" && act.id !== mine?.id), [newest] = known; // the research tells a "file"
  if (mine && isOpen(mine)) return mine;
  return known.find((act) => isOpen(act) && act.id !== over) ?? mine ?? (newest && newest.id !== over && (newest.state === "refused" ? newest.why.code !== "taken_back" && newest.why.code !== "said_no" : newest.why) ? newest : null);
}

/** Whether the task of a refused start went on all the same, by another way: it runs, or was delivered since the click. */
export function wentOn({ issue, at }: Act, land: Land, board: Board | null): boolean {
  return land.running.some((task) => task.issue === issue) || [land.last, ...(board?.delivered ?? [])].some((task) => task?.issue === issue && Date.parse(task.at) > Date.parse(at));
}

/** What the nest of a project says of the starts that were refused while nobody looked, the newest first. */
export function unsaidOf(acts: Act[], land: Land, board: Board | null): (Told & { id: string; issue: number })[] {
  const named = [...land.running, ...land.waits, ...land.failed, land.next, land.last, ...(board?.next ?? []), ...(board?.delivered ?? [])];
  return acts.filter((act) => act.unsaid && act.project === land.index && !wentOn(act, land, board)).map((act) => {
    const { issue, id } = act, { tone, text } = actOf(act, [land], land.index);
    return { id, issue, tone, text: `Não começou: “${titleOf({ issue, title: named.find((task) => task?.issue === issue && task.title)?.title ?? null })}”. ${text}` };
  });
}

/** The first sentence of what a pull request says that it changes, and how many pictures it has: only GitHub shows them. */
export function changeOf({ title, body }: { title: string; body: string }, lead: string): { says: string; pictures: number } {
  return { says: lead.match(/^.+?[.!?](?=\s|$)/s)?.[0] ?? (lead || title), pictures: body.match(/!\[[^\]\n]{0,300}\]\([^)]|<img\s/gi)?.length ?? 0 };
}

/** A click that acts. The second one of a double click would fall on what came in its place. */
export const oneClick = (act: () => void) => ({ detail }: { detail: number }) => { if (detail < 2) act(); };

export type Asked = MaybeTitled & { land: string; issue: number };
/** Which of the tasks that wait is on the card of a nest: the first, and then the same one for as long as it waits, whatever comes before
 * it. `wait` null with an `asked`: it waits no longer. Only a click brings another, or a button would change under the pointer. */
export function askedOf<Wait extends MaybeTitled & { issue: number }>(asked: Asked | null, land: string, waits: Wait[]): { asked: Asked | null; wait: Wait | null } {
  const same = asked?.land === land, wait = (same ? waits.find(({ issue }) => issue === asked.issue) : waits[0]) ?? null;
  return { asked: wait ? { land, issue: wait.issue, title: wait.title, original: wait.original } : same ? asked : null, wait };
}
