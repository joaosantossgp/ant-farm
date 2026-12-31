import type { Management, Measured, MeasuredTask, Spread, Tally } from "./bridge";
import { MONTHS } from "./format.ts";
import { aiOf, effortOf, minutesOf, percentOf, stageOf, titleOf } from "./projects.ts";

/** What "Gestão" says of a project, in Portuguese: seven lines, each with its details. A program works all of it out, and gives no advice. */

/** A day of the bars, as "08/01". `count` null: it was not read, and is no zero. */
export type Day = { day: string; count: number | null };
/** A piece of the bar of the stages. `share`: of all the time, 1 being all. */
export type Part = { name: string; share: number; says: string };
/** `says` "": its `parts` say it. `known` false: there is no figure, and `says` and `note` tell why. */
export type Line = { name: string; says: string; note: string; known: boolean; details: string[]; days?: Day[]; parts?: Part[] };

type Full = Extract<Measured, { enough: true }>;
type Said = Pick<Line, "says" | "note" | "known" | "parts">;

const FEW = 5, BARS = 14, LONGEST = 3;
const MISSING = "não medido";
const GONE = "o registro foi apagado, ou está pela metade";
const NAMES = new Intl.ListFormat("pt-BR"), SHORT = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumSignificantDigits: 2 });

const countOf = (tasks: number) => (tasks === 0 ? "nenhuma tarefa" : tasks === 1 ? "1 tarefa" : `${tasks} tarefas`);
const lower = (words: string) => words.slice(0, 1).toLowerCase() + words.slice(1);
const about = (words: string) => (words.startsWith("menos de") ? words : `cerca de ${words}`);
/** The longer it is, the less exact. */
function timeOf(minutes: number): string {
  const hours = minutes / 60;
  return minutes < 1 ? "menos de 1 min" : hours < 10 ? minutesOf(minutes) : hours < 48 ? `${Math.round(hours)} h` : `${Math.round(hours / 24)} dias`;
}
/** The limit is read in whole points, so 0 is little, and not nothing. */
const pointsOf = (points: number) => (points < 1 ? "menos de 1%" : `${Math.round(points)}%`);

/** The usual range: half of the tasks are in it. */
function rangeOf({ p25, p75 }: Spread, say: (value: number) => string): string {
  const low = say(p25!), high = say(p75!), both = low.endsWith(" min") && high.endsWith(" min");
  return `${low === high ? high : low.startsWith("menos de") ? `até ${high}` : `entre ${both ? low.slice(0, -4) : low} e ${high}`}, na metade delas`;
}

const no = (says: string, note = ""): Said => ({ says, note, known: false });
const few = (tasks: number, note = "") => no(`Ainda são poucas para dizer: ${countOf(tasks)}`, note);
/** `of`: how many tasks have the figure, and `why` the others do not. null: they are enough. */
const lacks = (group: Full, of: number, why: string) => (of === 0 ? no("Não lido", why) : of < FEW ? few(of, `${group.tasks - of} de fora: ${why}`) : null);

function took(group: Full): Said {
  const { minutes } = group;
  return lacks(group, minutes.tasks, "os registros não dizem quando rodaram") ?? { says: about(timeOf(minutes.median!)), note: rangeOf(minutes, timeOf), known: true };
}

/** `unsure`: some record was not read, so nobody knows what ran beside. */
function used({ tasks, beside, points_five_hour: points }: Full, unsure: boolean): Said {
  const rest = tasks - beside - points.tasks;
  const out = [
    beside ? `${beside} ${beside === 1 ? "ficou de fora: rodou" : "ficaram de fora: rodaram"} junto com outra` : "",
    rest ? `${rest} sem medida: ${unsure ? "não se sabe o que rodou junto" : "o limite renovou no meio, ou não foi lido"}` : "",
  ].filter(Boolean);
  if (points.tasks === 0) return no(rest ? "Não lido" : "Não dá para dizer", out.join("; "));
  if (points.tasks < FEW) return few(points.tasks, out.join("; "));
  return { says: `${about(pointsOf(points.median!))} das 5 horas`, note: [rangeOf(points, pointsOf), `pela conta de ${countOf(points.tasks)}`, ...out].join("; "), known: true };
}

const nameOf = (number: string, names: Management["stages"]) => (names[number] ? stageOf(names[number]) : `Etapa ${number}`);
function spent(group: Full, names: Management["stages"]): Said {
  const { stages } = group, lack = lacks(group, stages.tasks, GONE);
  if (lack || !stages.parts) return lack ?? no("Não lido", GONE);
  const all = Object.entries(stages.parts).map(([number, share]) => ({ name: nameOf(number, names), share })).sort((a, b) => b.share - a.share);
  const rest = all.slice(LONGEST).reduce((sum, { share }) => sum + share, 0);
  const parts = [...all.slice(0, LONGEST), { name: "O resto", share: rest }].filter(({ share }) => share > 0).map((part) => ({ ...part, says: about(percentOf(part.share)) }));
  return { says: "", note: "", known: true, parts };
}

function corrected(group: Full): Said {
  const { tasks, of } = group.corrected, out = group.tasks - of;
  return lacks(group, of, GONE) ?? { says: `${tasks} de ${of}`, note: out ? `${out} de fora: ${GONE}` : "", known: true };
}

function waited(group: Full): Said {
  const { waited: wait } = group, of = `${wait.tasks} de ${wait.of} esperaram o seu sim`;
  const lack = lacks(group, wait.of, "o registro não diz, ou outra pessoa juntou ao projeto");
  if (lack) return lack;
  if (!wait.tasks) return { says: "Nenhuma esperou você", note: `pela conta de ${countOf(wait.of)}`, known: true };
  return wait.tasks < FEW ? few(wait.tasks, of) : { says: about(timeOf(wait.median!)), note: `${rangeOf(wait, timeOf)}; ${of}`, known: true };
}

/** `full`: what there is to say of enough tasks. The same words serve for the 30 days before, in the details. */
function lineOf(name: string, { last, before }: Management, unread: boolean, full: (group: Full) => Said, more: (group: Full) => string[]): Line {
  const say = (group: Measured) => (group.enough ? full(group) : unread ? no("Não lido", group.tasks ? `só se sabe de ${countOf(group.tasks)}` : "") : few(group.tasks));
  const was = say(before), words = was.parts?.map((part) => `${part.name}, ${part.says}`).join("; ") ?? lower(was.says);
  return { name, ...say(last), details: [...(last.enough ? more(last) : []), `Nos 30 dias antes: ${words}`] };
}

function ready({ at, last, before }: Management, unread: boolean): Line {
  const today = Date.parse(at.slice(0, 10)); // the day of Python, whatever the zone here
  const days = Array.from({ length: BARS }, (_, place) => new Date(today - (BARS - 1 - place) * 86_400_000).toISOString().slice(0, 10))
    .map((day) => ({ day: `${day.slice(8)}/${day.slice(5, 7)}`, count: last.days[day] ?? (unread ? null : 0) }));
  const some = days.filter(({ count }) => count).map(({ day, count }) => `${day}: ${count}`), lost = days.filter(({ count }) => count === null).length;
  const many = ({ tasks }: Measured) => (!unread ? `${tasks}` : tasks ? `pelo menos ${tasks}` : "não lidas");
  const says = many(last);
  return {
    name: "Prontas", says: `${says[0].toUpperCase()}${says.slice(1)} em 30 dias`, note: `${many(before)} nos 30 dias antes`, known: !unread || last.tasks > 0, days,
    details: [some.length ? `Nos últimos ${BARS} dias, ${some.join(", ")}` : lost ? "" : `Nenhuma nos últimos ${BARS} dias`, lost ? `${lost} ${lost === 1 ? "dia não lido" : "dias não lidos"}` : ""].filter(Boolean),
  };
}

/** The best share first, and after them the ones with too few answers for one. */
const shareOf = ({ useful, of }: Tally) => (of < FEW ? -1 : useful / of), best = (a: Tally, b: Tally) => shareOf(b) - shareOf(a) || b.of - a.of;
const answersOf = (of: number) => (of === 1 ? "1 resposta" : `${of} respostas`);
const SHOWN = 3;
/** What the person said of the delivered tasks, of any day: at a glance the three best parts, and the rest at a click. */
function served({ useful: heard }: Management): Line {
  const name = "Serviram para você";
  if (!heard) return { name, ...no("Não lido"), details: ["O arquivo com o que você disse não pôde ser lido"] };
  if (!heard.parts.length) return { name, ...no("Nenhuma resposta ainda"), details: ["Diga no cartão de uma tarefa pronta se ela serviu"] };
  const parts = [...heard.parts].sort(best).map((one) => (one.of < FEW ? `${one.part ?? "Sem lugar certo"}: ${answersOf(one.of)}` : `${one.part === null ? "Sem lugar certo:" : `${one.part} acerta`} ${one.useful} de ${one.of}`));
  const makers = [...heard.makers].sort(best).map(({ ai, effort, ...one }) => `${[aiOf(ai), effort && effortOf(effort)].filter(Boolean).join(", ")}: ${one.of < FEW ? answersOf(one.of) : `${one.useful} de ${one.of}`}`);
  const more = parts.length - SHOWN;
  return { name, says: parts[0], note: [...parts.slice(1, SHOWN), more > 0 ? `mais ${more} ${more === 1 ? "parte" : "partes"}` : ""].filter(Boolean).join("; "), known: heard.parts.some(({ of }) => of >= FEW), details: [...parts.slice(SHOWN), "Por quem fez:", ...makers] };
}

const TOKENS = [["input", "Entrada nova"], ["cache_read", "Entrada relida do cache"], ["cache_write", "Entrada guardada no cache"], ["output", "Saída"]] as const;
const meanOf = (points: number) => (points < 0.1 ? "menos de 0,1%" : `cerca de ${points.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);
const unreadOf = ({ problems }: Management) => problems.some((problem) => !problem.startsWith("the log of ")); // a log says nothing of how many got ready

/** The seven lines of the panel, in their order. */
export function linesOf(heard: Management): Line[] {
  const { problems, others, stages: names } = heard, unread = unreadOf(heard);
  return [
    ready(heard, unread),
    lineOf("Uma tarefa leva", heard, unread, took, ({ minutes }) => (minutes.tasks >= FEW ? [`Pela conta de ${countOf(minutes.tasks)}, com a espera pelo GitHub`] : [])),
    lineOf("Uma tarefa usa", heard, unread, (group) => used(group, problems.length + others.length > 0), (group) => [
      ...(group.points_five_hour.per_task === null ? [] : [`Na média, ${meanOf(group.points_five_hour.per_task)} das 5 horas`]),
      ...TOKENS.map(([kind, name]) => `${name}: ${group[kind].median === null ? lower((lacks(group, group[kind].tasks, GONE) ?? no("Não lido")).says) : `cerca de ${SHORT.format(group[kind].median)} tokens`}`),
    ]),
    lineOf("Para onde vai o tempo", heard, unread, (group) => spent(group, names), ({ stages: { tasks, parts, minutes } }) => (!parts || minutes === null ? [] : [
      `Cada etapa em uma tarefa, na média de ${tasks}:`, ...Object.entries(parts).map(([number, share]) => `${nameOf(number, names)}: ${about(timeOf(share * minutes))}`),
    ])),
    lineOf("Precisaram de correção", heard, unread, corrected, ({ started_again: { tasks, of } }) => [
      `Começaram mais de uma vez, também para seguir depois do seu sim: ${of ? `${tasks} de ${of}` : "não lido"}`,
    ]),
    lineOf("Esperaram para entrar", heard, unread, waited, () => ["Conta do momento em que ficou pronta até entrar no projeto"]),
    served(heard),
  ];
}

const PROBLEMS: [RegExp, string][] = [
  [/^its records could not be read: (.+)$/s, "O histórico não foi lido: $1"],
  [/^its ledger has lines that cannot be read, left out: (.+)$/s, "O histórico tem linhas que não dá para ler, e ficaram de fora: $1"],
  [/^the log of #(\d+) could not be read: (.+)$/s, "O registro da tarefa $1 não foi lido: $2"],
];
/** What was not read, and why: a sentence each. What no rule knows stays as it came. */
export function gapsOf({ problems, others }: Management): string[] {
  const own = problems.map((problem) => { const [form, words] = PROBLEMS.find(([form]) => form.test(problem)) ?? [/^$/, ""]; return problem.replace(form, words); });
  return others.length ? [...own, `Nem todos os registros de ${NAMES.format(others)} foram lidos: não se sabe o que rodou junto`] : own;
}

export type TaskColumn = "title" | "minutes" | "share" | "rework";
export type TaskSort = { by: TaskColumn; dir: "asc" | "desc" };
export const INITIAL_SORT: TaskSort = { by: "minutes", dir: "desc" };
/** Clicking the active column flips its order; another starts longest/highest first, or A to Z for the title. */
export const nextSort = (current: TaskSort, by: TaskColumn): TaskSort => (
  current.by === by ? { by, dir: current.dir === "asc" ? "desc" : "asc" } : { by, dir: by === "title" ? "asc" : "desc" }
);

export type Rework = "both" | "corrected" | "again" | "none" | null;
export type TaskRow = {
  issue: number; title: string; original: string | null;
  minutes: string; minutesKnown: boolean;
  share: string; shareKnown: boolean;
  rework: Rework; reworkSays: string;
};
const REWORK_SAYS: Record<Exclude<Rework, null>, string> = { both: "correção e recomeço", corrected: "correção", again: "recomeçou", none: "" };
const REWORK_RANK: Record<Exclude<Rework, null>, number> = { both: 3, corrected: 2, again: 1, none: 0 };
function reworkOf({ corrected, started_again }: Pick<MeasuredTask, "corrected" | "started_again">): Rework {
  if (corrected && started_again) return "both";
  if (corrected) return "corrected";
  if (started_again) return "again";
  return corrected === false && started_again === false ? "none" : null;
}
/** Missing values always go last, in any order. */
function byNumber(a: number | null, b: number | null, dir: "asc" | "desc"): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return dir === "desc" ? b - a : a - b;
}

/** The finished tasks of the last 30 days, in the requested order. Missing values say "não medido" and go last. */
export function tasksOf(heard: Management, sort: TaskSort = INITIAL_SORT): TaskRow[] {
  const rank = (task: MeasuredTask) => { const kind = reworkOf(task); return kind === null || (kind === "again" && task.corrected === null) ? null : REWORK_RANK[kind]; };
  const compare = (a: MeasuredTask, b: MeasuredTask) => (
    sort.by === "minutes" ? byNumber(a.minutes, b.minutes, sort.dir)
      : sort.by === "share" ? byNumber(a.points_five_hour, b.points_five_hour, sort.dir)
      : sort.by === "rework" ? byNumber(rank(a), rank(b), sort.dir)
      : (sort.dir === "desc" ? -1 : 1) * titleOf(a).localeCompare(titleOf(b), "pt-BR", { numeric: true })
  ) || byNumber(a.minutes, b.minutes, "desc") || a.issue - b.issue;
  return [...heard.tasks].sort(compare).map((task) => {
    const rework = reworkOf(task);
    return {
      issue: task.issue, title: titleOf(task), original: task.original,
      minutes: task.minutes === null ? MISSING : timeOf(task.minutes), minutesKnown: task.minutes !== null,
      share: task.points_five_hour === null ? MISSING : pointsOf(task.points_five_hour), shareKnown: task.points_five_hour !== null,
      rework, reworkSays: rework === null ? MISSING : rework === "again" && task.corrected === null ? "recomeçou, correção não medida" : REWORK_SAYS[rework],
    };
  });
}

export function tasksSummaryOf(heard: Management): Said {
  const unread = unreadOf(heard), total = heard.tasks.length;
  if (!total) return unread ? no("Não lido") : { says: "Nenhuma nos últimos 30 dias", note: "", known: true };
  return { says: unread ? `Pelo menos ${countOf(total)} nos últimos 30 dias` : `${countOf(total)} nos últimos 30 dias`, note: "", known: true };
}

export type MonthRow = { month: string; name: string; tasks: number } & (
  | { enough: false; note: string }
  | { enough: true; minutes: string; minutesKnown: boolean; share: string; shareKnown: boolean; corrected: string; correctedKnown: boolean }
);
function monthName(ym: string): string {
  const [year, month] = ym.split("-"), label = MONTHS[Number(month) - 1];
  return label ? `${label} ${year}` : ym;
}
const medianOf = (spread: Spread, say: (value: number) => string) => (spread.median !== null ? say(spread.median) : spread.tasks > 0 ? "poucas" : MISSING);
/** Each month Python sent, newest first. Under 5 tasks: count only, no medians. */
export function monthsOf(heard: Management): MonthRow[] {
  return Object.entries(heard.months)
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([month, group]) => (!group.enough
      ? { month, name: monthName(month), tasks: group.tasks, enough: false, note: "poucas para dizer" }
      : {
          month, name: monthName(month), tasks: group.tasks, enough: true,
          minutes: medianOf(group.minutes, timeOf), minutesKnown: group.minutes.median !== null,
          share: medianOf(group.points_five_hour, pointsOf), shareKnown: group.points_five_hour.median !== null,
          corrected: group.corrected.of === 0 ? MISSING : `${group.corrected.tasks} de ${group.corrected.of}`, correctedKnown: group.corrected.of > 0,
        }));
}

export function monthsSummaryOf(heard: Management): Said {
  const unread = unreadOf(heard), months = monthsOf(heard);
  if (!months.length) return unread ? no("Não lido") : { says: "Nenhum mês ainda", note: "", known: true };
  return {
    says: months.length === 1 ? "1 mês" : `${months.length} meses`,
    note: months.length > 1 ? `${months.at(-1)!.name} a ${months[0].name}` : months[0].name,
    known: true,
  };
}
