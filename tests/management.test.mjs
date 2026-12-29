// What "Gestão" says of a project, and how it is rounded. test_kit.py runs it. Every value is invented.
import assert from "node:assert/strict";
import { test } from "node:test";

import { gapsOf, INITIAL_SORT, linesOf, monthsOf, monthsSummaryOf, nextSort, tasksOf, tasksSummaryOf } from "../ui/src/lib/management.ts";

const spread = (tasks, p25 = null, median = null, p75 = null) => ({ tasks, p25, median, p75 });
const full = (more) => ({
  tasks: 23, enough: true, days: { "2030-01-08": 3, "2030-01-05": 1 }, minutes: spread(23, 12.2, 18.4, 31), points_five_hour: { ...spread(14, 2, 3, 5), per_task: 3.25 }, beside: 9,
  input: spread(23, 1, 900, 2), cache_read: spread(23, 1, 1_240_000, 2), cache_write: spread(23, 1, 85_300, 2), output: spread(3), stages: { tasks: 20, parts: { 1: 0.004, 4: 0.5, 7: 0.4, 8: 0.036, 9: 0.06 }, minutes: 20 },
  corrected: { tasks: 4, of: 20 }, started_again: { tasks: 3, of: 23 }, waited: { ...spread(9, 40, 130, 3372), of: 20 }, ...more,
});
const small = (tasks, days = {}) => ({ tasks, enough: false, days });
const STAGES = { 1: "Check the machine", 4: "Author session", 7: "Wait for the checks and the review", 8: "Act on the result", 9: "Merge" };
const heard = (last, more) => ({ at: "2030-01-08T23:50:00-03:00", last, before: small(3), stages: STAGES, problems: [], others: [], useful: { parts: [], makers: [] }, tasks: [], months: {}, ...more });
const lines = (...given) => linesOf(heard(...given)).slice(0, 6), served = (useful) => linesOf(heard(full(), { useful }))[6], says = (...given) => lines(...given).map((line) => line.says), plain = (words) => words.replace(/ /g, " ");

test("enough tasks: six lines in their order, each with its figure and its usual range", () => {
  const found = lines(full());
  assert.deepEqual(found.map(({ name, says, note }) => [name, says, note]), [
    ["Prontas", "23 em 30 dias", "3 nos 30 dias antes"],
    ["Uma tarefa leva", "cerca de 18 min", "entre 12 e 31 min, na metade delas"],
    ["Uma tarefa usa", "cerca de 3% das 5 horas", "entre 2% e 5%, na metade delas; pela conta de 14 tarefas; 9 ficaram de fora: rodaram junto com outra"],
    ["Para onde vai o tempo", "", ""],
    ["Precisaram de correção", "4 de 20", "3 de fora: o registro foi apagado, ou está pela metade"],
    ["Esperaram para entrar", "cerca de 2 h 10", "entre 40 min e 2 dias, na metade delas; 9 de 20 esperaram o seu sim"],
  ]);
  assert.ok(found.every(({ known }) => known));
});

test("the time goes to the three longest stages, in Portuguese, and the rest together", () => {
  assert.deepEqual(lines(full())[3].parts.map(({ name, says }) => [name, says]), [["Construindo", "cerca de 50%"], ["Esperando a revisão", "cerca de 40%"], ["Juntando ao projeto", "cerca de 6%"], ["O resto", "cerca de 4%"]]);
  const two = lines(full({ stages: { tasks: 5, parts: { 1: 0, 4: 0.996, 12: 0.004 }, minutes: 10 } }))[3].parts;
  assert.deepEqual(two.map(({ name, says }) => [name, says]), [["Construindo", "cerca de 100%"], ["Etapa 12", "menos de 1%"]]); // no log says its name
});

test("the details: every stage with its minutes, the four kinds of tokens, who started again, and the 30 days before", () => {
  const [days, time, use, stages, again, wait] = lines(full(), { before: full() }).map(({ details }) => details.map(plain));
  assert.deepEqual(days, ["Nos últimos 14 dias, 05/01: 1, 08/01: 3"]);
  assert.deepEqual(time, ["Pela conta de 23 tarefas, com a espera pelo GitHub", "Nos 30 dias antes: cerca de 18 min"]);
  assert.deepEqual(use, ["Na média, cerca de 3,3% das 5 horas", "Entrada nova: cerca de 900 tokens", "Entrada relida do cache: cerca de 1,2 mi tokens", "Entrada guardada no cache: cerca de 85 mil tokens",
    "Saída: ainda são poucas para dizer: 3 tarefas", "Nos 30 dias antes: cerca de 3% das 5 horas"]);
  assert.deepEqual(stages.slice(0, 4), ["Cada etapa em uma tarefa, na média de 20:", "Olhando o computador: menos de 1 min", "Construindo: cerca de 10 min", "Esperando a revisão: cerca de 8 min"]);
  assert.match(stages.at(-1), /^Nos 30 dias antes: Construindo, cerca de 50%; Esperando/);
  assert.deepEqual(again, ["Começaram mais de uma vez, também para seguir depois do seu sim: 3 de 23", "Nos 30 dias antes: 4 de 20"]);
  assert.equal(wait.at(-1), "Nos 30 dias antes: cerca de 2 h 10");
});

test("the 14 bars end in the day of Python, and one that was not read is no zero", () => {
  const { days } = lines(full())[0];
  assert.deepEqual([days.length, days[0], days[10], days[13]], [14, { day: "26/12", count: 0 }, { day: "05/01", count: 1 }, { day: "08/01", count: 3 }]);
  const broken = lines(full(), { problems: ["its ledger has lines that cannot be read, left out: 3"] })[0];
  assert.deepEqual([broken.says, broken.note, broken.days[0].count, broken.days[13].count], ["Pelo menos 23 em 30 dias", "pelo menos 3 nos 30 dias antes", null, 3]);
  assert.equal(broken.details.at(-1), "12 dias não lidos");
  assert.equal(lines(full(), { problems: ["the log of #7 could not be read: denied"] })[0].days[0].count, 0); // it got ready all the same
});

test("what is under one is not free, and a range in it says up to how much", () => {
  const [, time, use] = lines(full({ minutes: spread(5, 0.2, 0.4, 0.9), points_five_hour: { ...spread(23, 0, 0, 1), per_task: 0.04 }, beside: 0 }));
  assert.deepEqual([time.says, time.note], ["menos de 1 min", "menos de 1 min, na metade delas"]);
  assert.deepEqual([use.says, use.note, use.details[0]], ["menos de 1% das 5 horas", "até 1%, na metade delas; pela conta de 23 tarefas", "Na média, menos de 0,1% das 5 horas"]);
});

test("under 5 tasks nothing is said but how many there are", () => {
  const few = "Ainda são poucas para dizer: ";
  assert.deepEqual(says(small(4)), ["4 em 30 dias", ...Array(5).fill(`${few}4 tarefas`)]);
  assert.deepEqual(says(small(1)).slice(1, 2), [`${few}1 tarefa`]);
  const found = lines(full({ points_five_hour: { ...spread(2), per_task: null }, beside: 21, waited: { ...spread(3), of: 20 }, corrected: { tasks: 1, of: 4 } }));
  assert.deepEqual([2, 4, 5].map((at) => [found[at].says, found[at].note, found[at].known]), [
    [`${few}2 tarefas`, "21 ficaram de fora: rodaram junto com outra", false], [`${few}4 tarefas`, "19 de fora: o registro foi apagado, ou está pela metade", false], [`${few}3 tarefas`, "3 de 20 esperaram o seu sim", false]]);
});

test("a part that is missing says which and why, and the others stay", () => {
  const found = lines(full({ stages: { tasks: 0, parts: null, minutes: null }, corrected: { tasks: 0, of: 0 }, waited: { ...spread(0), of: 0 }, points_five_hour: { ...spread(0), per_task: null }, beside: 0 }), { others: ["Loja"] });
  assert.deepEqual(found.map(({ says }) => says), ["23 em 30 dias", "cerca de 18 min", ...Array(4).fill("Não lido")]);
  assert.equal(found[2].note, "23 sem medida: não se sabe o que rodou junto");
  assert.ok(found.slice(3).every(({ note, known }) => note && !known));
  const alone = { ...spread(0), per_task: null };
  assert.deepEqual([says(full({ points_five_hour: alone, beside: 23 }))[2], says(full({ waited: { ...spread(0), of: 20 } }))[5]], ["Não dá para dizer", "Nenhuma esperou você"]);
});

test("what was useful: the best part first, and under 5 answers only how many there are", () => {
  const part = (part, useful, of) => ({ part, useful, of }), maker = (ai, effort, useful, of) => ({ ai, effort, useful, of });
  const found = served({ parts: [part("Dados", 4, 4), part("Avisos", 1, 1), part(null, 3, 6), part("Telas", 9, 10), part("Preços", 2, 5)], makers: [maker(null, null, 2, 3), maker("claude-opus-5-6", "high", 17, 23)] });
  assert.deepEqual([found.name, found.says, found.note, found.known], ["Serviram para você", "Telas acerta 9 de 10", "Sem lugar certo: 3 de 6; Preços acerta 2 de 5; mais 2 partes", true]);
  assert.deepEqual(found.details, ["Dados: 4 respostas", "Avisos: 1 resposta", "Por quem fez:", "Opus 5.6, esforço alto: 17 de 23", "IA não informada: 3 respostas"]); // an older driver names no AI
  const few = served({ parts: [part("Telas", 4, 4)], makers: [maker("demo-1", null, 4, 4)] });
  assert.deepEqual([few.says, few.note, few.known, few.details], ["Telas: 4 respostas", "", false, ["Por quem fez:", "demo-1: 4 respostas"]]);
  assert.deepEqual([null, { parts: [], makers: [] }].map((useful) => [served(useful).says, served(useful).known]), [["Não lido", false], ["Nenhuma resposta ainda", false]]);
});

test("what was not read, and why, in Portuguese", () => {
  assert.deepEqual(gapsOf(heard(full(), { problems: ["its records could not be read: denied", "its ledger has lines that cannot be read, left out: 1, 3", "the log of #7 could not be read: denied", "something new"], others: ["Loja", "Mapa"] })), [
    "O histórico não foi lido: denied", "O histórico tem linhas que não dá para ler, e ficaram de fora: 1, 3", "O registro da tarefa 7 não foi lido: denied", "something new",
    "Nem todos os registros de Loja e Mapa foram lidos: não se sabe o que rodou junto"]);
  assert.deepEqual(gapsOf(heard(full())), []);
});

test("nothing at all: a zero only where the records were read", () => {
  const empty = { before: small(0) }, [first, ...rest] = lines(small(0), empty);
  assert.deepEqual([first.says, first.note, first.known, first.details], ["0 em 30 dias", "0 nos 30 dias antes", true, ["Nenhuma nos últimos 14 dias"]]);
  assert.ok(rest.every(({ says }) => says === "Ainda são poucas para dizer: nenhuma tarefa"));
  const unread = lines(small(0), { ...empty, problems: ["its records could not be read: denied"] });
  assert.deepEqual(unread.map(({ says, known }) => [says, known]), [["Não lidas em 30 dias", false], ...Array(5).fill(["Não lido", false])]);
  assert.ok(unread[0].days.every(({ count }) => count === null));
});

test("tasks of the last 30 days: time first, sortable by any column, missing says não medido and always goes last", () => {
  const one = (issue, title, minutes, points_five_hour, corrected, started_again, original = null) => ({ issue, title, original, minutes, points_five_hour, corrected, started_again });
  const tasks = [
    one(10, "Botão maior", 0.4, 0, false, false),
    one(11, null, 45, 8, true, true),
    one(12, "Cor da porta", 12, null, false, true, "Door color"),
    one(13, "Aviso", null, 3, true, false),
    one(14, "Sem registro", null, null, null, false),
    one(15, "Sem log", 20, null, null, true),
  ];
  const sample = heard(full(), { tasks });

  // Default order: longest time first, missing last, unknown title becomes its number.
  const byTime = tasksOf(sample);
  assert.deepEqual(byTime.map(({ issue, title, original, minutes, share, rework, reworkSays }) => [issue, title, original, minutes, share, rework, reworkSays]), [
    [11, "Tarefa 11", null, "45 min", "8%", "both", "correção e recomeço"],
    [15, "Sem log", null, "20 min", "não medido", "again", "recomeçou, correção não medida"],
    [12, "Cor da porta", "Door color", "12 min", "não medido", "again", "recomeçou"],
    [10, "Botão maior", null, "menos de 1 min", "menos de 1%", "none", ""],
    [13, "Aviso", null, "não medido", "3%", "corrected", "correção"],
    [14, "Sem registro", null, "não medido", "não medido", null, "não medido"],
  ]);

  // Flipping time to ascending: missing still goes last, 0.4 min comes first.
  const timeAsc = nextSort(INITIAL_SORT, "minutes");
  assert.deepEqual(timeAsc, { by: "minutes", dir: "asc" });
  assert.deepEqual(tasksOf(sample, timeAsc).map(({ issue }) => issue), [10, 12, 15, 11, 13, 14]);

  // Share of 5 hours: highest first, then lowest first; missing always last, 0 points is "menos de 1%" and before missing.
  const shareDesc = nextSort(timeAsc, "share"), shareAsc = nextSort(shareDesc, "share");
  assert.deepEqual([shareDesc, shareAsc], [{ by: "share", dir: "desc" }, { by: "share", dir: "asc" }]);
  assert.deepEqual(tasksOf(sample, shareDesc).map(({ issue }) => issue), [11, 13, 10, 15, 12, 14]);
  assert.deepEqual(tasksOf(sample, shareAsc).map(({ issue }) => issue), [10, 13, 11, 15, 12, 14]);

  // Rework: both > corrected > again > none, unknown corrections always last in both orders.
  const reworkDesc = nextSort(shareAsc, "rework"), reworkAsc = nextSort(reworkDesc, "rework");
  assert.deepEqual(tasksOf(sample, reworkDesc).map(({ issue }) => issue), [11, 13, 12, 10, 15, 14]);
  assert.deepEqual(tasksOf(sample, reworkAsc).map(({ issue }) => issue), [10, 12, 13, 11, 15, 14]);

  // Title: A to Z first, then Z to A.
  const titleAsc = nextSort(reworkAsc, "title"), titleDesc = nextSort(titleAsc, "title");
  assert.deepEqual([titleAsc, titleDesc], [{ by: "title", dir: "asc" }, { by: "title", dir: "desc" }]);
  assert.deepEqual(tasksOf(sample, titleAsc).map(({ title }) => title), ["Aviso", "Botão maior", "Cor da porta", "Sem log", "Sem registro", "Tarefa 11"]);
  assert.deepEqual(tasksOf(sample, titleDesc).map(({ title }) => title), ["Tarefa 11", "Sem registro", "Sem log", "Cor da porta", "Botão maior", "Aviso"]);

  // Summary wording for normal, empty, and unread.
  assert.deepEqual(tasksSummaryOf(sample), { says: "6 tarefas nos últimos 30 dias", note: "", known: true });
  assert.deepEqual(tasksSummaryOf(heard(small(0))), { says: "Nenhuma nos últimos 30 dias", note: "", known: true });
  assert.deepEqual(tasksSummaryOf(heard(small(0), { problems: ["its records could not be read: denied"] })), { says: "Não lido", note: "", known: false });
  assert.deepEqual(tasksSummaryOf(heard(full(), { tasks: tasks.slice(0, 1), problems: ["its ledger has lines that cannot be read, left out: 1"] })), { says: "Pelo menos 1 tarefa nos últimos 30 dias", note: "", known: true });
});

test("months: newest first, under 5 shows count only, 1 to 4 measured says poucas, none says não medido", () => {
  const months = {
    "2029-11": full({ tasks: 8, minutes: spread(3), points_five_hour: { ...spread(0), per_task: null } }),
    "2029-12": full({ tasks: 16 }),
    "2030-01": full({ tasks: 7, minutes: spread(0), points_five_hour: { ...spread(2), per_task: null }, corrected: { tasks: 0, of: 0 } }),
    "2030-02": small(3),
  };
  const sample = heard(full(), { months }), found = monthsOf(sample);

  assert.equal(found.length, 4);
  assert.deepEqual([found[0].month, found[0].name, found[0].tasks, found[0].enough], ["2030-02", "fev 2030", 3, false]);
  assert.equal(found[0].note, "poucas para dizer");
  assert.deepEqual(found[1], { month: "2030-01", name: "jan 2030", tasks: 7, enough: true, minutes: "não medido", minutesKnown: false, share: "poucas", shareKnown: false, corrected: "não medido", correctedKnown: false });
  assert.deepEqual(found[2], { month: "2029-12", name: "dez 2029", tasks: 16, enough: true, minutes: "18 min", minutesKnown: true, share: "3%", shareKnown: true, corrected: "4 de 20", correctedKnown: true });
  assert.deepEqual(found[3], { month: "2029-11", name: "nov 2029", tasks: 8, enough: true, minutes: "poucas", minutesKnown: false, share: "não medido", shareKnown: false, corrected: "4 de 20", correctedKnown: true });
  assert.deepEqual(monthsSummaryOf(sample), { says: "4 meses", note: "nov 2029 a fev 2030", known: true });
  assert.deepEqual(monthsSummaryOf(heard(small(0))), { says: "Nenhum mês ainda", note: "", known: true });
  assert.deepEqual(monthsSummaryOf(heard(small(0), { problems: ["its records could not be read: denied"] })), { says: "Não lido", note: "", known: false });
});
