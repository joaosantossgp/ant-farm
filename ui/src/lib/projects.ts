import type { Board, Fit, Land, Lands, Listed, MaybeTitled, Work } from "./bridge";
import { formatTime } from "./format.ts";

/**
 * What a project says on the page, in Portuguese: its state, its words and its place in a list. Everything that can be
 * null or was not read has words of its own here, and never becomes a zero.
 */

/** "failed" is also what cannot be read: it needs a look, and must not seem calm. */
export type State = "waits" | "failed" | "runs" | "quiet";

/** Its driver gives a request that lacks a part back to its agent, so it is not the person's turn. Its card still opens and takes an answer. */
export const sentBack = ({ returns, lacks, conversation }: Land["waits"][number]) => returns && lacks.length > 0 && conversation !== null;

export function stateOf(land: Land): State {
  if (land.waits.some((wait) => !sentBack(wait))) return "waits";
  if (land.failed.length || land.problem !== null || land.driver === "unreadable" || land.driver === "dead") return "failed";
  return land.driver === "running" || land.running.length ? "runs" : "quiet";
}

/** The kinds of work: the ant that does each, and what she does here. */
export const WORKS: Record<Work, { ant: string; does: string; icon: "flask" | "wrench" | "shield" | "search" }> = {
  gardener: { ant: "Jardineira", does: "Testa", icon: "flask" },
  carrier: { ant: "Carregadeira", does: "Constrói", icon: "wrench" },
  soldier: { ant: "Soldada", does: "Revisa", icon: "shield" },
  scout: { ant: "Exploradora", does: "Pesquisa", icon: "search" },
};

/** `issue` 0: the driver is still picking one. */
export const titleOf = (task: { issue: number; title: string | null }) => task.title ?? (task.issue ? `Tarefa ${task.issue}` : "Escolhendo uma tarefa");
/** What is under the pointer: the title, whole, and the one of the issue, when that is another. */
export const underOf = (title: string, original?: string | null) => (original ? `${title}\n${original}` : title);
/** What a search looks at: it finds a task by both. */
export const wordsOf = ({ title, original }: { title: string; original?: string | null }) => (original ? `${title} ${original}` : title);
const EFFORTS = new Map([["low", "baixo"], ["medium", "médio"], ["high", "alto"], ["xhigh", "muito alto"], ["max", "máximo"]]);
export const effortOf = (effort: string) => `esforço ${EFFORTS.get(effort) ?? effort}`;
const HARD = new RegExp(`-(${[...EFFORTS.keys()].join("|")})$`); // some ids end in their effort
/** null: an id of a form that is not known here. */
function nameOf(id: string): string | null {
  const plain = id.replace(HARD, "");
  const found = plain.match(/^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/) ?? plain.match(/^(gemini)-(\d+)(?:[.-](\d{1,2}))?((?:-[a-z]+)*)$/);
  if (!found) return null;
  const [, family, major, minor, words = ""] = found;
  return [family, minor ? `${major}.${minor}` : major, ...words.split("-").filter(Boolean)].map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");
}
/** "Opus 5.6" for `claude-opus-5-6`, with or without the date that some ids end in, and "Gemini 4 Neon" for `gemini-4-neon-high`. An id of another form stays as it came. */
export const aiOf = (ai: string | null) => (ai === null ? "IA não informada" : nameOf(ai) ?? ai);
/** Who does a task that runs. */
export const whoOf = ({ ai, choosing }: { ai: string | null; choosing?: boolean }) => (choosing ? "Escolhendo a IA" : aiOf(ai));
/** How hard an AI thinks: as its driver says, or as its id ends. null: nobody said it. */
export function hardOf(ai: string | null, effort: string | null): string | null {
  const said = effort ?? (ai !== null && nameOf(ai) !== null ? ai.match(HARD)?.[1] : null);
  return said ? effortOf(said) : null;
}
export function minutesOf(minutes: number | null): string {
  if (minutes === null) return "tempo não lido";
  const whole = Math.round(minutes);
  return minutes < 1 ? "agora" : whole < 60 ? `${whole} min` : `${Math.floor(whole / 60)} h ${String(whole % 60).padStart(2, "0")}`;
}

/** What waits, when nobody wrote it in Portuguese. The title in English is never the first thing one reads: it is under the pointer and in the details. */
export const WAITS = { question: "Um agente fez uma pergunta", green: "Um trabalho ficou pronto. Pode entrar no projeto?", stopped: "Uma tarefa parou no meio. E agora?", label: "Uma tarefa espera uma decisão sua" };
/** The name of what waits, in a list. */
export function waitOf(wait: Land["waits"][number]): string {
  const [question] = wait.questions;
  return (wait.named ? wait.title : null) ?? (question && !wait.lacks.includes("text") ? question.text : (question ?? wait.request)?.what) ?? WAITS[question ? "question" : wait.kind];
}
/** The project of what waits, and its number when nothing else tells it from another one. */
export const fromOf = (land: Land, wait: Land["waits"][number]) => land.name + (Object.values(WAITS).includes(waitOf(wait)) ? `, tarefa ${wait.issue}` : "");

/** What cannot be read of this project, or null. */
export function unreadOf(land: Land): string | null {
  if (land.driver === "unreadable") return "Os registros não foram lidos";
  const died = land.problem?.split("; ").every((one) => one.startsWith("A run ended ")); // beside one that is alive: all was read
  if (land.problem !== null && !died) return "Nem tudo foi lido";
  return died || (land.driver === "dead" && !land.failed.length) ? "O executor parou no meio" : null;
}

/** Why GitHub did not answer, from what `gh` says. What is not known here shows whole under the pointer. */
const SILENT: [RegExp, string][] = [
  [/auth login|HTTP 401|Bad credentials/i, "o login venceu"],
  [/error connecting|internet connection|no such host|dial tcp/i, "sem internet"],
  [/timed out/, "demorou demais"],
  [/rate limit/i, "pedidos demais por agora"],
  [/WinError 2\b/, "falta o programa gh"],
  [/Could not resolve to a Repository|HTTP 404/, "o projeto não foi achado com este login"],
];
/** The same reason for all of them, or none is said. */
export function silentOf(lands: { github: { why: string | null } }[]): string {
  const [why, ...others] = new Set(lands.map(({ github }) => SILENT.find(([form]) => form.test(github.why ?? ""))?.[1]));
  return `GitHub não respondeu${why && !others.length ? `: ${why}` : ""}`;
}

/** GitHub did not answer, and how old what is on screen is, or it has more than was read. null: it said all. */
export function staleOf(land: Land, now: Date): string | null {
  const { github, cut } = land;
  if (github.failed) return silentOf([land]) + (github.at ? `, visto ${agoOf(github.at, now)}` : "");
  if (github.at) return cut.length ? "Do GitHub, só os 100 primeiros" : null;
  return github.reading ? "Lendo o GitHub" : "GitHub ainda não lido";
}

/** The one line that says how the project is now. */
export function nowOf(land: Land): string {
  const wait = land.waits.find((one) => !sentBack(one)), { failed: [failure], running, driver, queued, last } = land;
  if (wait) return waitOf(wait);
  if (failure) return `${titleOf(failure)} falhou`;
  const unread = unreadOf(land);
  if (unread) return unread;
  if (running.length) return titleOf(running[0]) + (running.length > 1 ? ` e mais ${running.length - 1}` : "");
  if (driver === "running") return "Escolhendo uma tarefa";
  if (driver === "none") return "Sem agentes aqui";
  if (queued === null) return "Parado, fila não lida";
  return queued ? "Parado, com fila" : last ? "Tudo em dia" : "Nada plantado";
}

/** The title of the issue that `nowOf` names. */
export const originalOf = (land: Land) => (land.waits.find((one) => !sentBack(one)) ?? land.failed[0] ?? (unreadOf(land) ? undefined : land.running[0]))?.original;

/** What an issue or a comment says, line by line, without the marks of GitHub. `head`: a heading, which alone says nothing. */
export function linesOf(markdown: string): { text: string; head: boolean }[] {
  // Here and in `leadOf` a text can be anything: no form may try the same letters in many ways, or a long line stops the page.
  const end = markdown.lastIndexOf("-->") + 3; // after it no comment closes
  return (markdown.slice(0, end).replace(/<!--.*?-->/gs, "") + markdown.slice(end)).replace(/\r/g, "").split("\n").filter((line) => !/^\s*(```|~~~|([-*_]\s*){3,}$)/.test(line)).map((line) => ({
    head: /^\s*(#{1,6}\s|(\*\*|__)[^*_]+(\*\*|__):?\s*$)/.test(line),
    text: line.replace(/^\s*(#{1,6}|>)\s+/, "").replace(/^(\s*)[-*+]\s+(\[[ xX]\]\s+)?/, "$1• ").replace(/!?\[([^[\]]*)\]\([^)[]*\)/g, "$1").replace(/\*\*|__|`/g, "").trimEnd(),
  }));
}
/** Its first paragraph that says something: not a heading, nor only the number of another task. With none, its first line that is not empty. "" when it says nothing at all. */
export function leadOf(markdown: string): string {
  const found: string[] = [];
  let first = "";
  for (const { text, head } of linesOf(markdown)) {
    const words = text.replace(/^\s*• /, "").trim(), empty = head || !/\p{L}/u.test(words) || /^([\p{L} ]{0,20}:?\s*)?((?:[\w/-][\w./-]*)?#\d+(?!\d)[\s,.;]*)+$/u.test(words) || /^(none|nenhum|nenhuma|n\/a)\.?$/i.test(words) || /^(https?:\S+|[\p{L} ]{1,30}:)$/u.test(words);
    first ||= words;
    if (!empty) found.push(words); else if (found.length) break;
  }
  return found.join(" ") || first;
}

/** `run_view` in ant_farm/records.py writes this line, and counts as a repair every kind but these two. */
function sessionOf(_: string, number: string, kind: string, facts: string): string {
  const said = facts.replace(/\b1 turns/, "1 rodada").replace("turns", "rodadas").replace(/(\w+) effort/, (_, effort) => effortOf(effort));
  return `A tentativa ${number} do agente${kind === "first" ? "" : kind === "continue" ? ", que continuou a anterior," : ", para corrigir,"} terminou${said && `: ${said}`}`;
}

/** What Python writes in English about a task that cannot start or that stopped, and about what it could not read, in
 * ant_farm/board.py and ant_farm/land.py, and what the driver itself writes in the log of a run and at the end of a queue. */
const REASONS: [RegExp, string | ((...found: string[]) => string)][] = [
  [/^Session (\d+) ended \((.+?)\): (.*)$/, sessionOf],
  [/^green: PR #(\d+) is ready and waits for the owner$/, "A entrega $1 está pronta e espera você"],
  [/^green: PR #(\d+) is ready and waits for the owner: (.+)$/s, (_, pr, why) => `A entrega ${pr} está pronta e espera você. ${stopsOf(why, true)}`],
  [/^stopped at stage (\d+): (.+)$/s, (_, stage, why) => `Parou na etapa ${stage}${stopOf(why) ? `. ${stopOf(why)}` : `: ${why}`}`],
  [/^stopped: (.+)$/s, (_, why) => stopOf(why) || `Parou: ${why}`],
  [/^nothing can start$/, "Nada podia começar"],
  [/^nothing can start: 1 issue waits? for the owner$/, "Nada podia começar, 1 tarefa esperava você"],
  [/^nothing can start: (\d+) issues wait for the owner$/, "Nada podia começar, $1 tarefas esperavam você"],
  [/^nothing can start: (.+)$/s, "Nada podia começar: $1"],
  [/^refused: (\d+)% of the 5-hour Claude quota is used.*$/, "Não começou: $1% do limite de 5 horas já foi usado"],
  [/^refused: (\d+)% of the 7-day Claude quota is used.*$/, "Não começou: $1% do limite da semana já foi usado"],
  [/^waits for you$/, "Espera você"],
  [/^blocked by #(\d+)$/, "Espera a tarefa $1"],
  [/^blocked by (#.+)$/, "Espera as tarefas $1"],
  [/^its start never finished: discard it first$/, "O começo dela não terminou: descarte primeiro"],
  [/^its work folder is gone: discard it first$/, "A pasta de trabalho dela sumiu: descarte primeiro"],
  [/^its pull request is merged$/, "A entrega dela já entrou"],
  [/^its pull request is closed$/, "A entrega dela foi fechada"],
  [/^it is closed$/, "Já está fechada"],
  [/^it is a goal, not a task$/, "É um objetivo, não uma tarefa"],
  [/^needs one (\S+) label, has (\d+)$/, "Precisa de uma etiqueta $1 e tem $2"],
  [/^pull request #(\d+) already closes it$/, "A entrega $1 já resolve isto"],
  [/^already started by someone: branch (.+)$/s, "Alguém já começou, na versão $1"],
  [/^already started by someone: work folder (.+)$/s, "Alguém já começou, na pasta $1"],
  [/^at stage (\d+): no reason was saved$/, "Na etapa $1, sem motivo guardado"],
  [/^at stage (\d+): (.+)$/s, "Na etapa $1: $2"],
  [/^its process is gone$/, "O executor parou no meio dela"],
  [/^The records folder does not exist$/, "A pasta dos registros não existe"],
  [/^The ledger has lines that cannot be read: line (.+)$/, "O histórico tem linhas que não dá para ler: $1"],
  [/^The ledger could not be read: (.+)$/s, "O histórico não foi lido: $1"],
  [/^The saved runs cannot be listed: (.+)$/s, "As tarefas guardadas não foram listadas: $1"],
  [/^A saved run cannot be read, and may wait for you: (.+)$/, "Uma tarefa guardada não foi lida, e pode esperar você: $1"],
  [/^A run ended without cleaning up\. Process \d+ of issue #0 is gone, .+$/, "O executor parou enquanto escolhia uma tarefa e não está mais aberto"],
  [/^A run ended without cleaning up\. Process \d+ of issue #(\d+) is gone, .+$/, "O executor parou na tarefa $1 e não está mais aberto"],
  [/^The lock of the driver cannot be read\. .+$/, "Não dá para saber se o executor está trabalhando"],
  [/^A lock of the driver cannot be read\. .+$/, "Não dá para saber se mais uma tarefa está rodando"],
  [/^\?$/, "O GitHub não foi lido, e só ele diz"],
  [/^the records were not read$/, "Os registros não foram lidos, e só eles dizem"],
];
/** What cannot be taken apart stays as it came. */
export function whyOf(why: string): string {
  const [form, words] = REASONS.find(([form]) => form.test(why)) ?? [/^$/, ""];
  return why.replace(form, words as string); // or the function: the types want one of the two
}

/** Why a run stopped or was held, in one short sentence, by how the words of the driver begin. The words themselves are of the agent or
 * the driver, and show with the whole text. "" when none of them is known. */
const STOPS: [RegExp, string][] = [
  [/^no reason was saved/, "O motivo não foi guardado"],
  [/^the author is blocked/, "O agente parou e precisa de algo"],
  [/^stopped by the owner/, "Parou porque você pediu"],
  [/^review limit reached/, "A revisão chegou ao limite"],
  [/^still a (must|should)_fix after/, "A revisão ainda vê problemas depois de duas tentativas"],
  [/^the review (gave no verdict|job is not)/, "A revisão não respondeu"],
  [/^(still red after|the local check failed|a check still fails)/, "As verificações falharam"],
  [/^the wait for CI/, "As verificações demoraram demais"],
  [/^author session cap reached/, "O agente já tentou o máximo de vezes"],
  [/^the author session reached its time cap/, "O tempo da tentativa acabou"],
  [/^(the author changed nothing|the branch has no commit)/, "O agente terminou sem mudar nada"],
  [/^the author left uncommitted/, "O agente deixou o trabalho pela metade"],
  [/^(conflict|the author session (did not finish the merge|left conflict))/, "Bateu com outra mudança do projeto"],
  [/^changes the gates/, "Muda as regras do projeto: só você deixa entrar"],
  [/^(the session ended with no answer|invalid answer)/, "O agente parou sem dizer por quê"],
  [/quota is used/, "O executor chegou ao teto de uso dele"], // under what the plan gives, and the next one is the plan itself
  [/hit your .*limit|\b(usage|session|weekly|5-hour) limit/i, "O limite da IA acabou por agora"],
  [/^the branch is behind main again/, "O projeto mudou de novo enquanto ela esperava"],
  [/^a text for GitHub (still )?holds a private name/, "Um texto para o GitHub tem um nome privado"],
  [/^another run is active/, "Outra tarefa estava rodando"],
  [/^gh is not logged in/, "O GitHub pede que você entre de novo"],
  [/^no runner with/, "A máquina que verifica está desligada"],
  [/could not be installed/, "Faltou instalar algo neste computador"],
  [/^PR #\d+ is merged/, "A entrega dela já entrou"],
  [/^PR #\d+ is closed/, "A entrega dela foi fechada"],
  [/^its process is gone/, "O executor parou no meio dela"],
  [/^it changes a screen/, "Muda uma tela"],
  [/publishes: the merge/, "Publica uma versão"],
  [/^it has no ships:/, "Não diz se publica uma versão"],
  [/^it changes the rules or the checks of the project/, "Muda as regras ou as verificações do projeto"],
  [/^it changes more than documents and tests/, "Muda mais que textos e testes"],
  [/^it deletes /, "Apaga um arquivo"],
  [/^what it changes is not known/, "Não se sabe o que ela muda"],
  [/^\d+ should_fix finding/, "A revisão ainda tem pontos abertos"],
];
export function stopOf(why: string): string {
  const words = why.replace(/^at stage \d+: /, "").trim();
  return STOPS.find(([form]) => form.test(words))?.[1] ?? "";
}
export const UNKNOWN_STOP = "O motivo está no texto todo";
/** The same, and never empty. One that is `held` for the person can have more than one reason, and there what is not known stays as it came:
 * the person lets the work in by it. */
export function stopsOf(why: string, held = false): string {
  return held ? why.split("; ").map((part) => stopOf(part) || part).join(". ") : stopOf(why) || UNKNOWN_STOP;
}

/** How something ended, to go on inside a sentence. What no rule knows stays as it came. */
function endOf(why: string): string {
  const said = whyOf(why), words = said === why ? stopOf(why) : said;
  return words ? words[0].toLowerCase() + words.slice(1) : why;
}
/** How the last queue of the driver ended, and the last run: a sentence each. None in a project without a driver. */
export function endsOf(land: Land, { queue_end: queue, last_run: last, delivered, notices }: Board, now: Date): string[] {
  if (land.driver === "none") return [];
  // Not in REASONS: in the log of a run a line that begins with "merged" can be about something else.
  const result = last && (last.result === "merged" ? "foi entregue" : /^merged\b/.test(last.result) ? "foi entregue, mas não pelo executor" : endOf(last.result));
  return [
    queue ? `A última fila terminou ${agoOf(queue.at, now)}${queue.why ? `: ${endOf(queue.why)}` : ", sem dizer por quê"}` : "Não se sabe como a última fila terminou",
    last ? `A última tarefa, “${titleOf({ issue: last.issue, title: last.title || null })}”, rodou ${last.minutes < 1 ? "menos de 1 min" : minutesOf(last.minutes)}${result ? `: ${result}` : ", sem dizer como terminou"}`
      : delivered && !notices.some(({ title }) => title === "The ledger has lines that cannot be read") ? "Nenhuma tarefa terminada no histórico ainda" : "Não se sabe o que rodou por último: não deu para ler o histórico",
  ];
}

/** The stages, by the words the drivers of today use for them. */
const STAGES = new Map([
  ["Check the machine", "Olhando o computador"],
  ["Check the issue", "Lendo a tarefa"],
  ["Create the worktree and the branch", "Preparando a pasta"],
  ["Author session", "Construindo"],
  ["Merge main in and run the local check", "Conferindo no computador"],
  ["Push and open the pull request", "Enviando ao GitHub"],
  ["Wait for CI and the review", "Esperando a revisão"],
  ["Wait for the checks and the review", "Esperando a revisão"],
  ["Act on the result", "Tratando o que voltou"],
  ["Merge", "Juntando ao projeto"],
  ["Clean up and record", "Arrumando e anotando"],
]);
/** One that is not known stays as it came. */
export const stageOf = (name: string) => STAGES.get(name) ?? name.replace(/^Start (\d+)$/, "Início $1");

/** What keeps a task from starting, in the few words that fit in a line of the list. */
const SHORT: [RegExp, string][] = [
  [/^waits for you$/, "espera você"],
  [/^blocked by #\d+$/, "depende de outra"],
  [/^blocked by /, "depende de outras"],
  [/discard it first$/, "precisa ser descartada"],
  [/^its pull request is merged$|already closes it$/, "já tem entrega"],
  [/^its pull request is closed$/, "a entrega foi fechada"],
  [/^needs one /, "falta uma etiqueta"],
  [/^already started by someone/, "alguém já começou"],
  [/^\?$/, "falta ler o GitHub"],
  [/^the records were not read$/, "registros não lidos"],
];
export const shortWhyOf = (why: string) => SHORT.find(([form]) => form.test(why))?.[1] ?? whyOf(why);

/** The groups of all the tasks, in the order of who needs what. */
export const GROUPS: { id: Listed["group"]; name: string; one: string; many: string }[] = [
  { id: "waits", name: "Esperam você", one: "espera você", many: "esperam você" },
  { id: "runs", name: "Rodando", one: "rodando", many: "rodando" },
  { id: "queue", name: "Na fila", one: "na fila", many: "na fila" },
  { id: "unplanned", name: "Sem plano ainda", one: "sem plano", many: "sem plano" },
  { id: "done", name: "Prontas nos últimos 30 dias", one: "pronta", many: "prontas" },
];

/** What of the records was not read, or how the driver ended: one line each. GitHub has its own line in the header. */
export function unreadWhy(land: Land, board: Board | null): string {
  const lines = land.problem?.split("; ") ?? board?.notices.filter(({ title }) => !/GitHub|no driver/.test(title)).map(({ title, message }) => `${title}. ${message}`) ?? [];
  return lines.map(whyOf).join("\n");
}

/** What a task of a nest is now. "gone": in none of the lists any more, and nobody here knows how it ended. `listed`: what the
 * list of all the tasks said of it, which may be older. */
export function stateOfTask(land: Land, board: Board | null, issue: number, listed?: Listed): "waits" | "failed" | "runs" | "queued" | "unplanned" | "done" | "gone" {
  const has = (...list: ({ issue: number } | null | undefined)[]) => list.some((task) => task?.issue === issue);
  if (has(...land.waits)) return "waits";
  if (has(...land.failed)) return "failed";
  if (has(...(board?.running ?? [])) || (!board?.replay && has(...land.running))) return "runs";
  if (has(land.next, ...(board?.next ?? []))) return "queued";
  if (has(land.last, ...(board?.delivered ?? []))) return "done";
  return !listed ? "gone" : listed.group === "queue" ? "queued" : listed.group;
}

/** How many run, or null when the records were not read. */
export const runningOf = (land: Land) => (land.driver === "unreadable" ? null : land.running.length);
export const nextOf = (land: Land) => land.next?.title ?? (land.queued === null ? "não lida" : land.queued ? "sem nome" : "nada");
/** Neither the ledger nor, in a project without a driver, its GitHub said when something got ready. */
const unreadLedger = (land: Land) => land.week.every((day) => day === null);
export const lastOf = (land: Land, now: Date) => (land.last ? agoOf(land.last.at, now) : unreadLedger(land) ? "não lido" : "nada ainda");
export function weekOf(land: Land): string {
  if (unreadLedger(land)) return "dias não lidos";
  const total = land.week.reduce<number>((sum, day) => sum + (day ?? 0), 0);
  return (total ? `${total} na semana` : "nada na semana") + (land.week.includes(null) ? ", faltam dias" : "");
}
export const WINDOWS = [["five_hour", "5 h"], ["seven_day", "semana"]] as const;
/** The window of the limit that is nearer its end, by what is known of now: one that renewed after its reading is not. */
export function nearestOf(limit: Lands["limit"]): (typeof WINDOWS)[number][0] | null {
  const known = WINDOWS.map(([window]) => window).filter((window) => limit[window] && !limit[window].over);
  return known.sort((a, b) => limit[b]!.share - limit[a]!.share)[0] ?? null;
}
/** A share of the limit, in short. */
export const percentOf = (share: number) => (share > 0 && share < 0.01 ? "menos de 1%" : `${Math.round(share * 100)}%`);
function roomIn(name: string, until: string, fit: Fit | null, fits = fit?.fits): { says: string; known: boolean } {
  if (!fit) return { says: `O limite ${name} não foi lido`, known: false };
  if (fit.over) return { says: `O limite ${name} virou depois da última leitura`, known: false };
  if (!fits) return { says: `${until} não dá para dizer quantas tarefas cabem: as passadas ainda não bastam`, known: false };
  const [few, many] = fits, tasks = `${many} ${many === 1 ? "tarefa" : "tarefas"}`, verb = many === 1 ? "cabe" : "cabem";
  return { says: `${until} ${many === 0 ? "não cabe mais nenhuma tarefa" : few === many ? `${verb} cerca de ${tasks}` : few === 0 ? `${verb} até ${tasks}` : `cabem de ${few} a ${tasks}`}`, known: true };
}
/** How many more tasks fit in the 5 hours, never more than in the week, and in the week: a line each. `basis`: what both rest on,
 * null when neither is known. */
export function roomOf({ five_hour: short, seven_day: week }: Lands["limit"]): { lines: { says: string; known: boolean }[]; basis: string | null } {
  const most = week?.fits, fits = short?.fits && most ? short.fits.map((count, at) => Math.min(count, most[at])) as [number, number] : short?.fits;
  const lines = [roomIn("de 5 horas", short?.resets ? `Até ${formatTime(short.resets)}` : "Até o limite renovar", short, fits), roomIn("da semana", "Nesta semana", week)];
  const tasks = (short?.fits ? short : week?.fits ? week : null)?.tasks;
  return { lines, basis: tasks === undefined ? null : `pela conta de ${tasks} ${tasks === 1 ? "passada" : "passadas"}, de todos os projetos` };
}
/** About how much of the limit of the week this project used, short. null: not enough is known. */
export function shareOf({ spent: { week_share: share } }: Land): string | null {
  if (share === null) return null;
  return share > 0 && share < 0.01 ? "<1%" : `${Math.round(share * 100)}%`;
}
/** The same in words, and what it rests on. */
export function shareWords(land: Land): string {
  const share = shareOf(land);
  return share === null ? "Uso do limite ainda não medido" : share === "<1%" ? "menos de 1% do limite" : share === "0%" ? "0% do limite" : `cerca de ${share} do limite`;
}
export function shareBasis(land: Land): string {
  const { tasks, week_share } = land.spent;
  if (week_share === null) return "Ainda não dá para saber quanto do limite da semana foi usado";
  return `${shareWords(land)} da semana, pela conta de ${tasks} ${tasks === 1 ? "tarefa" : "tarefas"}`;
}

/** What a task of this project usually takes, by the past ones. */
export function usualOf({ usual: { minutes, week_share: share } }: Land): string {
  const parts: { says: string; tasks: number }[] = [];
  if (minutes) {
    const [low, high] = [minutes.low, minutes.high].map((value) => Math.max(1, Math.round(value)));
    parts.push({ says: `levar ${low === high ? `cerca de ${minutesOf(high)}` : `de ${high < 60 ? low : minutesOf(low)} a ${minutesOf(high)}`}`, tasks: minutes.tasks });
  }
  if (share) {
    const low = percentOf(share.low), high = percentOf(share.high);
    parts.push({ says: `usar ${share.high < 0.01 ? high : share.low < 0.01 ? `até cerca de ${high}` : `cerca de ${low === high ? high : `${low} a ${high}`}`} da semana`, tasks: share.tasks });
  }
  const [first, second] = parts;
  if (!first) return "Ainda não dá para dizer quanto leva";
  if (second && second.tasks !== first.tasks) return `Costuma ${first.says}, pela conta de ${first.tasks} passadas, e ${second.says}, pela conta de ${second.tasks}.`;
  return `Costuma ${parts.map(({ says }) => says).join(" e ")}, pela conta de ${first.tasks} passadas.`;
}

export function agoOf(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000), days = Math.floor(minutes / 1440);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `há ${minutes} min`;
  if (days < 1) return `há ${Math.floor(minutes / 60)} h`;
  if (days < 2) return "ontem";
  if (days < 14) return `há ${days} dias`;
  return days < 60 ? `há ${Math.floor(days / 7)} semanas` : `há ${Math.floor(days / 30)} meses`;
}

const RANK: Record<State, number> = { waits: 0, failed: 1, runs: 2, quiet: 3 };
const text = (a: string, b: string) => a.localeCompare(b, "pt-BR");
/** Newest first; what is not known goes last. */
const newest = (a: Land, b: Land) => (b.last ? Date.parse(b.last.at) : 0) - (a.last ? Date.parse(a.last.at) : 0);
const most = (a: number | null, b: number | null) => (b ?? -1) - (a ?? -1);
/** Who needs the person, what failed, what runs, the rest. */
export const urgent = (a: Land, b: Land) => RANK[stateOf(a)] - RANK[stateOf(b)] || b.running.length - a.running.length || newest(a, b) || a.index - b.index;

/** The columns of the list. Each sorts by what matters most first. */
export const ORDERS = {
  name: (a: Land, b: Land) => text(a.name, b.name),
  now: urgent,
  running: (a: Land, b: Land) => most(runningOf(a), runningOf(b)),
  queued: (a: Land, b: Land) => most(a.queued, b.queued),
  next: (a: Land, b: Land) => Number(!a.next) - Number(!b.next) || text(nextOf(a), nextOf(b)),
  last: newest,
  share: (a: Land, b: Land) => most(a.spent.week_share, b.spent.week_share),
};
export type Order = keyof typeof ORDERS;

export const FILTERS = {
  waits: (land: Land) => stateOf(land) === "waits",
  failed: (land: Land) => stateOf(land) === "failed",
  runs: (land: Land) => land.running.length > 0 || stateOf(land) === "runs", // one that waits can run too
  quiet: (land: Land) => stateOf(land) === "quiet",
};
export type Filter = keyof typeof FILTERS;

const plain = (words: string) => words.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** How well `words` answer what was typed: 2 begins with it, 1 holds it, 0 no. Accents do not count. */
function match(words: string, typed: string): number {
  const all = plain(words), asked = plain(typed.trim());
  if (!asked || all.startsWith(asked)) return 2;
  return all.split(" ").some((word) => word.startsWith(asked)) || asked.split(" ").every((word) => all.includes(word)) ? 1 : 0;
}

/** The tasks of a project that have a name on the page. */
export type Task = { land: Land; issue: number; title: string; original: string | null; state: "waits" | "failed" | "runs" | "queued" | "done"; work: Work | null };
export function tasksOf(land: Land): Task[] {
  const of = (task: MaybeTitled & { issue: number }, state: Task["state"], work: Work | null = null): Task => ({ land, issue: task.issue, title: titleOf(task), original: task.original, state, work });
  const all = [
    ...land.waits.map((task) => of(task, "waits")),
    ...land.failed.map((task) => of(task, "failed")),
    ...land.running.filter((task) => task.issue).map((task) => of(task, "runs", task.work)),
    ...(land.next ? [of(land.next, "queued")] : []),
    ...(land.last ? [of(land.last, "done")] : []),
  ];
  return all.filter((task, place) => all.findIndex((other) => other.issue === task.issue) === place); // one that failed is the next too
}

/** The projects of the list, in order. The typed words look in the name, in what happens and in the tasks. */
export function arrange(lands: Land[], { typed = "", filter = null, order = "now", back = false }: { typed?: string; filter?: Filter | null; order?: Order; back?: boolean }): Land[] {
  const found = lands.filter((land) => (!filter || FILTERS[filter](land))
    && [land.name, nowOf(land), ...tasksOf(land).map(wordsOf)].some((words) => match(words, typed)));
  found.sort((a, b) => ORDERS[order](a, b) || urgent(a, b));
  return back ? found.reverse() : found;
}

/** The best answers first, `limit` at most. */
export function best<T>(items: T[], words: (item: T) => string, typed: string, limit: number): T[] {
  return items.map((item) => ({ item, score: match(words(item), typed) })).filter(({ score }) => score)
    .sort((a, b) => b.score - a.score).slice(0, limit).map(({ item }) => item);
}
