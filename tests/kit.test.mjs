// What the parts say and how they sort, and that every color can be read. test_kit.py runs it: it needs Node, and no more.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { actOf, askedOf, changeOf, follow, lastOfTask, oneClick, unsaidOf } from "../ui/src/lib/acts.ts";
import { formatNext } from "../ui/src/lib/format.ts";
import { decideRest, EMPTY as UNSAID, isAnswered, isOlder, move, pick, placeOf, saidOf, textOf, write } from "../ui/src/lib/interview.ts";
import { keep } from "../ui/src/lib/keep.ts";
import { agoOf, aiOf, arrange, best, endsOf, FILTERS, hardOf, lastOf, leadOf, linesOf, nearestOf, nextOf, nowOf, ORDERS, originalOf, percentOf, roomOf, runningOf, shareBasis, shareOf, shareWords, shortWhyOf, silentOf, staleOf, stateOf, stateOfTask, stopsOf, stopOf, tasksOf, underOf, unreadOf, unreadWhy, weekOf, whyOf, wordsOf } from "../ui/src/lib/projects.ts";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const EXAMPLE = JSON.parse(read("../ui/src/lib/land.example.json")).projects, NOW = new Date("2030-01-08T15:00:00-03:00");
const EMPTY = {
  index: 0, name: "Vazio", about: null, driver: "none", waits: [], failed: [], running: [], queued: null, next: null, last: null,
  week: Array(7).fill(null), spent: { tokens: null, tasks: 0, week_share: null }, github: { at: null, failed: null, reading: false }, problem: null, cut: [],
};
const say = (land) => [nowOf(land), nextOf(land), lastOf(land, NOW), weekOf(land), shareWords(land), shareBasis(land), staleOf(land, NOW) ?? "", unreadOf(land) ?? ""].join("|");

test("what is not known has words, and never a zero", () => {
  assert.equal(say(EMPTY), "Sem agentes aqui|não lida|não lido|dias não lidos|Uso do limite ainda não medido|Ainda não dá para saber quanto do limite da semana foi usado|GitHub ainda não lido|");
  assert.equal(shareOf(EMPTY), null);
  assert.equal(runningOf({ ...EMPTY, driver: "unreadable" }), null);
  const lost = { ...EMPTY, driver: "idle", problem: "the ledger" };
  assert.deepEqual([lastOf(lost, NOW), weekOf(lost), unreadOf(lost)], ["não lido", "dias não lidos", "Nem tudo foi lido"]);
  assert.equal(weekOf({ ...lost, week: [null, 0, 0, 0, 0, 0, 0] }), "nada na semana, faltam dias");
  for (const land of [EMPTY, ...EXAMPLE]) assert.doesNotMatch(say(land), /null|undefined|NaN/);
  assert.equal(nowOf({ ...EMPTY, driver: "idle", failed: [{ issue: 7, title: null }] }), "Tarefa 7 falhou");
  assert.equal(shareOf({ ...EMPTY, spent: { tasks: 1, week_share: 0.004 } }), "<1%");
});

test("what cannot be read never seems calm", () => {
  for (const change of [{ driver: "unreadable" }, { driver: "dead" }, { problem: "x" }]) {
    assert.equal(stateOf({ ...EMPTY, ...change }), "failed");
    assert.ok(unreadOf({ ...EMPTY, ...change }));
  }
});

test("a run that died beside a live one is told as that, and not as something unread", () => {
  const died = "A run ended without cleaning up. Process 1 of issue #5 is gone, and its lock is still there.";
  const land = { ...EMPTY, driver: "running", running: [{ issue: 9, title: null }], problem: `${died}; ${died}` };
  assert.deepEqual([stateOf(land), nowOf(land)], ["failed", "O executor parou no meio"]);
  assert.equal(unreadOf({ ...land, problem: `The ledger could not be read: x; ${died}` }), "Nem tudo foi lido");
});

test("nothing read is not the same as something missing, and a long GitHub is healthy", () => {
  assert.equal(unreadOf({ ...EMPTY, driver: "unreadable", problem: "the folder" }), "Os registros não foram lidos");
  const long = { ...EMPTY, driver: "idle", cut: ["refs"], github: { at: NOW.toISOString(), failed: null, reading: false } };
  assert.deepEqual([stateOf(long), unreadOf(long), staleOf(long, NOW)], ["quiet", null, "Do GitHub, só os 100 primeiros"]);
});

test("the list: who needs the person, what failed, what runs, the rest", () => {
  const rank = ["waits", "failed", "runs", "quiet"], states = arrange(EXAMPLE, {}).map(stateOf);
  assert.deepEqual(states, [...states].sort((a, b) => rank.indexOf(a) - rank.indexOf(b)));
  assert.equal(new Set(states).size, 4); // the example has them all
  for (const order of Object.keys(ORDERS)) {
    const ahead = arrange(EXAMPLE, { order }), back = arrange(EXAMPLE, { order, back: true });
    assert.equal(ahead.length, EXAMPLE.length);
    assert.deepEqual(back, [...ahead].reverse());
  }
  assert.deepEqual(arrange([], { typed: "a", filter: "waits" }), []);
  assert.equal(arrange(EXAMPLE, { order: "queued" }).at(-1).queued, null); // not read goes last, after a zero
  assert.ok(FILTERS.runs({ ...EMPTY, driver: "running" })); // still picking its task
});

test("the search forgets accents and puts what begins with the words first", () => {
  assert.deepEqual(arrange(EXAMPLE, { typed: "radio" }).map((land) => land.name), ["Rádio"]);
  assert.deepEqual(best(["Mapa novo", "O mapa", "Conta"], (one) => one, "MAPA", 5), ["Mapa novo", "O mapa"]);
  assert.equal(best(["a", "ab", "abc"], (one) => one, "a", 2).length, 2);
  for (const land of EXAMPLE) assert.equal(new Set(tasksOf(land).map((task) => task.issue)).size, tasksOf(land).length);
});

test("a task is found by its name in Portuguese and by the title of its issue, which stays under the pointer", () => {
  const [land] = arrange(EXAMPLE, { typed: "permission to use" }), [task] = tasksOf(land);
  assert.deepEqual([land, arrange(EXAMPLE, { typed: "permissao" })[0]].map(nowOf), ["Permissão para usar as fotos", "Permissão para usar as fotos"]);
  for (const typed of ["permissao", "photos"]) assert.deepEqual(best(EXAMPLE.flatMap(tasksOf), wordsOf, typed, 5).map(({ title }) => title), ["Permissão para usar as fotos"]);
  assert.equal(underOf(task.title, task.original), "Permissão para usar as fotos\nPermission to use the photos");
  const run = { ...EMPTY, driver: "running", running: [{ issue: 5, title: "Porta", original: "Door" }] };
  assert.deepEqual([run, { ...run, problem: "x" }].map((land) => [nowOf(land), originalOf(land)]), [["Porta", "Door"], ["Nem tudo foi lido", undefined]]); // only under the line that names it
  assert.deepEqual([underOf("Paint", null), wordsOf({ title: "Paint", original: null })], ["Paint", "Paint"]);
});

/** A window over `file`, as Python keeps it. `file.broken`: it cannot be read. `held`: its answers wait for `free`. */
function opened(file, held = false) {
  let free, said;
  const gate = held ? new Promise((done) => (free = done)) : null, sent = [];
  const change = keep(async (method, asked) => {
    if (method === "settings" && gate) await gate;
    if (file.broken) throw new Error(file.broken);
    if (method === "settings") return structuredClone(file.has);
    sent.push(asked);
    file.has = { ...file.has, ...asked, stars: { ...file.has.stars, ...asked.stars }, soils: { ...file.has.soils, ...asked.soils } };
  }, (chosen, problem) => (said = { ...chosen, problem }));
  return { change, sent, free, now: () => said };
}
const settle = () => new Promise((done) => setTimeout(done, 5));

test("a choice changes only itself", async () => {
  const file = { has: { letter: 17.6, stars: { "a/b": true } } }, one = opened(file), two = opened(file);
  await settle();
  one.change({ mode: "light", stars: { "c/d": true } });
  await settle();
  two.change({ motion: "little" }); // it still shows the dark mode
  await settle();
  assert.deepEqual(file.has, { letter: 17.6, mode: "light", motion: "little", stars: { "a/b": true, "c/d": true }, soils: {} });
});

test("why a task cannot start is in Portuguese, and what nobody knows stays as it came", () => {
  assert.equal(whyOf("blocked by #42"), "Espera a tarefa 42");
  assert.equal(whyOf("blocked by #42, #43"), "Espera as tarefas #42, #43");
  assert.equal(whyOf("at stage 4: Two repairs were not enough.\nSee #7."), "Na etapa 4: Two repairs were not enough.\nSee #7.");
  assert.equal(whyOf("needs one size:* label, has 0"), "Precisa de uma etiqueta size:* e tem 0");
  assert.equal(whyOf("its process is gone"), "O executor parou no meio dela");
  assert.equal(whyOf("the disk is full"), "the disk is full");
});

test("the lines of the driver itself are in Portuguese, and one with no rule stays as it came", () => {
  for (const [line, words] of Object.entries({
    "Session 1 ended (first): 5 min, 51 turns": "A tentativa 1 do agente terminou: 5 min, 51 rodadas",
    "Session 2 ended (continue): 1 min, 1 turns, high effort": "A tentativa 2 do agente, que continuou a anterior, terminou: 1 min, 1 rodada, esforço alto",
    "Session 3 ended (should fix): 7 min, odd effort": "A tentativa 3 do agente, para corrigir, terminou: 7 min, esforço odd",
    "Session 4 ended (first): ": "A tentativa 4 do agente terminou",
    "green: PR #71 is ready and waits for the owner: it changes more than documents and tests": "A entrega 71 está pronta e espera você. Muda mais que textos e testes",
    "green: PR #71 is ready and waits for the owner: it changes a screen: look at it; touches the oven": "A entrega 71 está pronta e espera você. Muda uma tela. touches the oven",
    "green: PR #18 is ready and waits for the owner": "A entrega 18 está pronta e espera você",
    "stopped at stage 8: still red after two rounds": "Parou na etapa 8. As verificações falharam",
    "stopped at stage 4: the author asks which color": "Parou na etapa 4: the author asks which color",
    "refused: 84% of the 5-hour Claude quota is used (cap 80%)": "Não começou: 84% do limite de 5 horas já foi usado",
    "refused: 91% of the 7-day Claude quota is used": "Não começou: 91% do limite da semana já foi usado",
    "212 tests": "212 tests", "refused: Oven it is hot": "refused: Oven it is hot",
  })) assert.equal(whyOf(line), words);
});

test("how the last queue ended, and what ran last", () => {
  const at = "2030-01-08T12:00:00-03:00", run = { issue: 5, title: "Sell green doors", result: "merged", ended: at, minutes: 40 };
  const ends = (more, driver = "idle") => endsOf({ ...EMPTY, driver }, { queue_end: null, last_run: null, delivered: [], notices: [], ...more }, NOW);
  for (const [why, words] of Object.entries({
    "nothing can start": ": nada podia começar",
    "nothing can start: 1 issue waits for the owner": ": nada podia começar, 1 tarefa esperava você",
    "nothing can start: 2 issues wait for the owner": ": nada podia começar, 2 tarefas esperavam você",
    "nothing can start: the oven is hot": ": nada podia começar: the oven is hot",
    "91% of the 5-hour Claude quota is used (cap 90%)": ": o executor chegou ao teto de uso dele",
    "The oven is hot": ": The oven is hot", "": ", sem dizer por quê",
  })) assert.equal(ends({ queue_end: { at, why } })[0], `A última fila terminou há 3 h${words}`);
  for (const [result, words] of Object.entries({
    "merged": ": foi entregue", "merged by hand": ": foi entregue, mas não pelo executor", "stopped: a doubt": ": parou: a doubt",
    "stopped: still red after two rounds": ": as verificações falharam", "The oven is hot": ": The oven is hot", "": ", sem dizer como terminou",
  })) assert.equal(ends({ last_run: { ...run, result } })[1], `A última tarefa, “Sell green doors”, rodou 40 min${words}`);
  assert.equal(ends({ last_run: { ...run, title: "", minutes: 0.2 } })[1], "A última tarefa, “Tarefa 5”, rodou menos de 1 min: foi entregue");
  for (const [minutes, words] of [[59.4, "59 min"], [59.7, "1 h 00"], [119.7, "2 h 00"], [125, "2 h 05"]])
    assert.equal(ends({ last_run: { ...run, minutes } })[1], `A última tarefa, “Sell green doors”, rodou ${words}: foi entregue`);
  assert.deepEqual(ends({}), ["Não se sabe como a última fila terminou", "Nenhuma tarefa terminada no histórico ainda"]);
  const title = "The ledger has lines that cannot be read", unread = "Não se sabe o que rodou por último: não deu para ler o histórico";
  assert.ok(read("../ant_farm/board.py").includes(`"${title}"`)); // the page knows of the bad lines only by this title
  assert.deepEqual([ends({ delivered: null })[1], ends({ notices: [{ title }] })[1]], [unread, unread]);
  assert.deepEqual(ends({ last_run: run }, "none"), []);
});

test("the AI is told by its name, and an id nobody knows stays as it came", () => {
  assert.deepEqual(["claude-opus-5-6", "claude-haiku-4-5-20251001", "claude-sonnet-4-20250514", "claude-fable-5", "claude-3-5-sonnet-20241022", "claude-opus-5-6-preview", "demo-1", null].map(aiOf),
    ["Opus 5.6", "Haiku 4.5", "Sonnet 4", "Fable 5", "claude-3-5-sonnet-20241022", "claude-opus-5-6-preview", "demo-1", "IA não informada"]);
  assert.deepEqual(["gemini-4-neon-high", "gemini-4-neon", "gemini-3.5-flash-lite-low", "claude-opus-5-6-max", "gemini-neon-high", "demo-1-high"].map((ai) => [aiOf(ai), hardOf(ai, null)]),
    [["Gemini 4 Neon", "esforço alto"], ["Gemini 4 Neon", null], ["Gemini 3.5 Flash Lite", "esforço baixo"], ["Opus 5.6", "esforço máximo"], ["gemini-neon-high", null], ["demo-1-high", null]]);
  assert.equal(hardOf("gemini-4-neon-high", "low"), "esforço baixo"); // what the driver says goes before the id
});

test("why a run stopped is one short sentence, and what is not known is not guessed", () => {
  assert.deepEqual(["at stage 4: the author is blocked: Which door?\nThe blue one", "at stage 8: review limit reached: the owner decides", "at stage 8: still red after two rounds",
    "author session cap reached (3)", "91% of the 5-hour Claude quota is used (cap 90%)", "You've hit your session limit",
    "the branch is behind main again after 3 merges", "a text for GitHub still holds a private name", "it changes a screen: look at it", "at stage 2: the door fell: conflict"].map(stopOf),
    ["O agente parou e precisa de algo", "A revisão chegou ao limite", "As verificações falharam", "O agente já tentou o máximo de vezes", "O executor chegou ao teto de uso dele", "O limite da IA acabou por agora",
      "O projeto mudou de novo enquanto ela esperava", "Um texto para o GitHub tem um nome privado", "Muda uma tela", ""]);
});

test("a reason that is not known never disappears, and what waits to go in shows it as it came", () => {
  assert.deepEqual(["the disk is full", "at stage 8: still red after two rounds"].map((why) => stopsOf(why)), ["O motivo está no texto todo", "As verificações falharam"]);
  assert.equal(stopsOf("it changes a screen: look at it; touches the oven", true), "Muda uma tela. touches the oven");
  assert.equal(stopsOf("it changes the rules or the checks of the project (oven.txt)", true), "Muda as regras ou as verificações do projeto");
});

test("in the list the same fits in a few words", () => {
  assert.deepEqual(["blocked by #42", "blocked by #42, #43", "waits for you", "needs one size:* label, has 0", "pull request #9 already closes it", "already started by someone: branch feat/1-x", "?", "the disk is full"].map(shortWhyOf),
    ["depende de outra", "depende de outras", "espera você", "falta uma etiqueta", "já tem entrega", "alguém já começou", "falta ler o GitHub", "the disk is full"]);
});

test("when a limit renews, and how much is used", () => {
  const now = new Date(2030, 0, 8, 22, 30), next = (...at) => formatNext(new Date(2030, 0, ...at).toISOString(), now);
  assert.deepEqual([next(8, 23, 5), next(9, 1, 10), next(12, 16, 0), next(15, 16, 0)], ["hoje, 23:05", "amanhã, 01:10", "sábado, 16:00", "terça, dia 15, 16:00"]);
  assert.deepEqual([0, 0.004, 0.37].map(percentOf), ["0%", "menos de 1%", "37%"]);
});

test("the limit nearer its end, and never one that renewed since it was read", () => {
  const fit = (share, over = false) => ({ share, over });
  assert.deepEqual([[fit(0.54), fit(0.39)], [fit(0.2), fit(0.39)], [fit(0.9, true), fit(0.39)], [fit(0.9, true), null], [null, null]].map(([five_hour, seven_day]) => nearestOf({ five_hour, seven_day })),
    ["five_hour", "seven_day", "seven_day", null, null]);
});

test("how many tasks fit in the 5 hours and in the week, and why that is not known", () => {
  const resets = new Date(2030, 0, 8, 14, 10).toISOString(), fit = (fits, more) => ({ share: 0.4, over: false, fits, tasks: 34, resets, ...more });
  const said = (five_hour, seven_day) => { const { lines, basis } = roomOf({ five_hour, seven_day }); return [...lines.map(({ says }) => says), basis]; };
  const basis = "pela conta de 34 passadas, de todos os projetos", week = "Nesta semana cabem de 20 a 40 tarefas";
  assert.deepEqual(said(fit([2, 5]), fit([20, 40])), ["Até 14:10 cabem de 2 a 5 tarefas", week, basis]);
  assert.deepEqual(said(fit([2, 5], { resets: null }), fit([20, 40], { resets: null })), ["Até o limite renovar cabem de 2 a 5 tarefas", week, basis]);
  // The week leaves less room
  assert.deepEqual(said(fit([2, 5]), fit([1, 3])).slice(0, 2), ["Até 14:10 cabem de 1 a 3 tarefas", "Nesta semana cabem de 1 a 3 tarefas"]);
  assert.deepEqual(said(fit([2, 5]), fit([0, 0])), ["Até 14:10 não cabe mais nenhuma tarefa", "Nesta semana não cabe mais nenhuma tarefa", basis]);
  // Zero only when nothing fits
  for (const [fits, words] of [[[1, 1], "cabe cerca de 1 tarefa"], [[3, 3], "cabem cerca de 3 tarefas"], [[0, 1], "cabe até 1 tarefa"], [[0, 3], "cabem até 3 tarefas"], [[0, 0], "não cabe mais nenhuma tarefa"]])
    assert.equal(said(fit(fits), fit([20, 40]))[0], `Até 14:10 ${words}`);
  // Not read, renewed since, too few past tasks
  const over = fit(null, { over: true }), few = fit(null, { tasks: 3 }), unsaid = "não dá para dizer quantas tarefas cabem: as passadas ainda não bastam";
  assert.deepEqual(said(null, null), ["O limite de 5 horas não foi lido", "O limite da semana não foi lido", null]);
  assert.deepEqual(said(over, over), ["O limite de 5 horas virou depois da última leitura", "O limite da semana virou depois da última leitura", null]);
  assert.deepEqual(said(few, few), [`Até 14:10 ${unsaid}`, `Nesta semana ${unsaid}`, null]);
  assert.deepEqual(said(fit([2, 5]), null), ["Até 14:10 cabem de 2 a 5 tarefas", "O limite da semana não foi lido", basis]);
  assert.deepEqual(said(null, fit([20, 40], { tasks: 1 })), ["O limite de 5 horas não foi lido", week, "pela conta de 1 passada, de todos os projetos"]);
});

test("every state of an act has its words", () => {
  const said = read("../ui/src/lib/bridge.ts").match(/type OnItsWay =[^]+?export type Bridge/)[0];
  const codes = [...said.matchAll(/code: ([^;}]+)/g)].flatMap(([, names]) => [...names.matchAll(/"(\w+)"/g)].map(([, name]) => name)), way = codes.slice(0, codes.indexOf("no_driver"));
  assert.ok(way.includes("in_line") && codes.includes("driver_died") && codes.length > 40);
  const more = { front: null, ahead: 0, reason: "blocked by #2", limit: 10000, checks: "failed", kind: "stop" }, lands = [{ ...EMPTY, index: 0, name: "Doors" }, { ...EMPTY, index: 1, name: "Bells", running: [{ issue: 12, title: "Ring twice" }] }];
  for (const code of codes.filter((code) => !["no_sign", "label_stays"].includes(code))) {
    const { text } = actOf({ kind: "answer", state: way.includes(code) ? "sent" : "refused", why: { code, ...more } }, lands, 0);
    assert.ok(text && !/undefined|_/.test(text), code);
  }
  for (const kind of ["start", "stop", "answer", "let_in", "first"]) assert.ok(actOf({ kind, state: "done", why: null }, lands, 0).text);
  const no = (kind, code) => { const { tone, text } = actOf({ kind, state: "refused", why: { code } }, lands, 0); return [tone, text]; };
  assert.equal(actOf({ kind: "file", issue: 12, state: "done", why: null }, lands, 0).text, "Virou a tarefa 12");
  assert.equal(actOf({ kind: "file", state: "sent", why: { code: "sending" } }, lands, 0).text, "Criando a tarefa no GitHub");
  assert.deepEqual(["changed", "not_sent", "github"].map((code) => no("file", code)[1]), ["Este passo mudou na pesquisa. Abra a pesquisa de novo", "A tarefa não chegou ao GitHub", "O GitHub não respondeu, nada foi feito"]);
  assert.deepEqual([no("let_in", "merged"), no("let_in", "not_open"), no("start", "merged")],
    [["soft", "Já entrou, não precisa mais do seu sim"], ["bad", "A tarefa já foi fechada, sem entrega"], ["soft", "Já entrou"]]);
  const line = (front, ahead) => actOf({ kind: "start", state: "sent", why: { code: "in_line", front, ahead } }, lands, 0).text;
  assert.deepEqual([line(null, 0), line(null, 2), line({ project: 1, issue: 12 }, 0), line({ project: 1, issue: 12 }, 1), line({ project: null, issue: 3 }, 0), line({ project: 0, issue: 0 }, 0), line({ project: 1, issue: 99 }, 0), line({ project: 0, issue: null }, 1)],
    ["Na vez, começa em instantes", "Na vez, 2 na frente", "Na vez, atrás de Ring twice, de Bells", "Na vez, atrás de Ring twice, de Bells, e mais 1 na frente", "Na vez, atrás de uma tarefa de outro projeto", "Na vez, atrás de uma tarefa que está sendo escolhida",
      "Na vez, atrás da tarefa 99, de Bells", "Na vez, sem saber quem roda agora, e mais 1 na frente"]);
  // No room for one more run: it stands in the line, and says what one can do
  for (const [code, words] of [["shares_file", /parar a outra/], ["no_place", /parar uma/], ["low_memory", /Feche o que não está usando/]]) {
    const { tone, text, line } = actOf({ kind: "start", state: "sent", why: { code } }, lands, 0);
    assert.deepEqual([tone, line, words.test(text)], ["soft", true, true], code);
  }
});

test("the act that a card tells", () => {
  const act = (id, state, code, issue = 5) => ({ id, project: 0, issue, kind: "start", state, why: code && { code } });
  const told = (acts, mine = null) => lastOfTask(acts, 0, 5, mine)?.id;
  assert.equal(told([act("a", "sent", "starting", 6)]), undefined);
  assert.equal(told([act("b", "done"), act("a", "refused", "running")]), undefined); // it went well after that
  assert.equal(told([act("b", "refused", "driver_refused"), act("a", "done")]), "b");
  assert.equal(told([act("b", "refused", "running"), act("a", "sent", "starting")]), "a");
  assert.equal(told([act("b", "refused", "taken_back")]), undefined);
  assert.equal(told([], act("c", "refused", "said_no")), "c"); // what came at once is in no list
  assert.equal(told([act("d", "sent", "starting")], act("c", "refused", "said_no")), "d"); // another window asked after that
  assert.equal(lastOfTask([act("c", "refused", "running")], 0, 5, null, "c"), null); // the task moved on since
  assert.equal(told([{ ...act("e", "done"), kind: "file" }, act("a", "refused", "running")]), "a"); // the step it came from says nothing of it
});

test("the end of an act is said, and only until the task moves on", () => {
  const act = (id, state, code) => ({ id, project: 0, issue: 5, kind: "start", state, why: code && { code } }), mine = (act, listed = false, moment = null) => ({ act, listed, moment });
  const sent = act("a", "sent", "starting"), done = act("a", "done"), no = act("a", "refused", "driver_refused");
  assert.deepEqual(follow(mine(sent), [], "waits 1"), mine(sent)); // the list was read before the click
  assert.deepEqual(follow(mine(sent), [no], "waits 1"), mine(no, true, "waits 1"));
  assert.deepEqual(follow(mine(no), [sent], "waits 1"), mine(no, true, "waits 1")); // an older reading does not open it again
  assert.deepEqual(follow(mine(done, true, "waits 1"), [], "waits 1"), mine(done, true, "waits 1")); // a day later it leaves the list
  assert.equal(follow(mine(done, true, "waits 1"), [done], "waits 2"), null);
  assert.equal(follow(mine(sent, true), [], "waits 1"), null); // it was there, so it is over, and how is not known
  const changed = { ...act("b", "refused", "changed"), kind: "let_in" }, answer = { ...done, kind: "answer" };
  assert.ok(follow(mine(changed, false, "waits 1"), [], "waits 2")); // it is about the new one that shows
  assert.equal(follow(mine(changed, false, "waits 1"), [], "runs"), null);
  assert.equal(follow({ ...mine(answer), since: "1" }, [], "waits 2", "2"), null); // "it arrived" is not said over another question
  assert.ok(follow({ ...mine(answer), since: "1" }, [], "waits 1", "1") && follow({ ...mine(answer), since: "1" }, [], "runs"));
  assert.deepEqual(follow(mine(no), [], "runs"), mine(no, false, "runs")); // no card was open when it came: it is still said
});

test("a nest says which of its tasks did not start and why, and only what is still to be said", () => {
  const no = (issue, why, more) => ({ id: `a${issue}`, project: 0, issue, kind: "start", state: "refused", unsaid: true, why, ...more });
  const acts = [no(5, { code: "too_old" }), no(6, { code: "cannot_start", reason: "blocked by #2" }), no(7, { code: "merged" }), no(8, { code: "too_old" }, { unsaid: false }), no(9, { code: "too_old" }, { project: 1 })];
  assert.deepEqual(unsaidOf(acts, { ...EMPTY, next: { issue: 5, title: "Paint" } }, { next: [{ issue: 6, title: "Ring" }], delivered: null }).map(({ issue, tone, text }) => [issue, tone, text]), [
    [5, "bad", "Não começou: “Paint”. Ficou um dia na vez e saiu dela"], [6, "bad", "Não começou: “Ring”. Não pode começar: depende de outra"], [7, "soft", "Não começou: “Tarefa 7”. Já entrou"]]);
  assert.deepEqual(unsaidOf([], EMPTY, null), []);
  const old = [no(5, { code: "too_old" }, { at: "2030-01-08T10:00:00-03:00" })], told = (land, board = null) => unsaidOf(old, { ...EMPTY, ...land }, board).length;
  const delivered = (hour) => ({ issue: 5, title: "Paint", at: `2030-01-08T${hour}:00:00-03:00` });
  assert.deepEqual([told({ running: [{ issue: 5 }] }), told({ last: delivered("11") }), told({}, { next: [], delivered: [delivered("11")] })], [0, 0, 0]); // it went on by another way
  assert.deepEqual([told({ running: [{ issue: 6 }] }), told({ last: delivered("09") })], [1, 1]); // another task, and a delivery of before the click
});

test("the task that waits and shows stays, whatever comes before it", () => {
  const [a, b, c] = [1, 2, 3].map((issue) => ({ issue, title: `Paint door ${issue}`, original: `Door ${issue}` })), first = askedOf(null, "x", [a, b]);
  assert.deepEqual([first.wait, askedOf(first.asked, "x", [c, b, a]).wait], [a, a]);
  assert.deepEqual(askedOf(first.asked, "x", [c, b]), { asked: { land: "x", issue: 1, title: "Paint door 1", original: "Door 1" }, wait: null }); // it left: nothing takes its place
  assert.deepEqual([askedOf(first.asked, "x", []).asked?.issue, askedOf(null, "x", [])], [1, { asked: null, wait: null }]);
  assert.equal(askedOf(first.asked, "y", [b]).wait, b); // the task 1 of another project is another task
});

test("the second click of a double click does nothing", () => {
  let times = 0;
  for (const detail of [1, 2, 3, 0]) oneClick(() => times++)({ detail }); // 0: the keyboard
  assert.equal(times, 2);
});

// ---- The questions of a task, one at a time
const question = (text, recommended = "Blue") => ({ text, options: ["Blue", "Red"].map((name) => ({ name, meaning: name })), recommended, why: null });
const asks = (questions, more) => ({ issue: 5, title: "Paint", kind: "question", since: "10", pr: null, questions, conversation: null, commit: null, ...more });

test("one question: a click picks and picks no more, and what is sent says what was asked", () => {
  const one = asks([question("Which door?\n\nThe old one.")]), red = pick(UNSAID, one, "Red"), full = write(red, one, " In oil \n");
  assert.deepEqual([placeOf(red, one), textOf(UNSAID, one), decideRest(UNSAID, one)], [0, null, null]);
  assert.equal(textOf(full, one), "> Which door?\n> \n> The old one.\n\nRed\n\nIn oil");
  assert.equal(textOf(full, { ...one, conversation: "c1" }), "Red\n\nIn oil"); // the agent that asked knows the question
  const none = asks([], { kind: "label" });
  assert.equal(textOf(write(UNSAID, none, "Blue"), none), "Blue");
  const back = pick(red, one, "Red");
  assert.deepEqual([textOf(back, one), back.of], [null, null]); // and it is as if nothing had been said
});

test("several questions: a click goes to the next, there is a way back, and nothing is whole before the last one", () => {
  const three = asks(["A?", "B?", "C?"].map((text) => question(text)));
  let draft = pick(UNSAID, three, "Red");
  assert.deepEqual([placeOf(draft, three), isAnswered(draft, three), textOf(draft, three)], [1, false, null]);
  draft = write(draft, three, "Green");
  assert.deepEqual([placeOf(draft, three), isAnswered(draft, three)], [1, true]); // words alone wait for the button
  draft = pick(move(draft, three, 1), three, "Blue");
  assert.equal(placeOf(draft, three), 2);
  assert.equal(textOf(draft, three), "> Question 1 of 3\n> \n> A?\n\nRed\n\n> Question 2 of 3\n> \n> B?\n\nGreen\n\n> Question 3 of 3\n> \n> C?\n\nBlue");
  const first = move(move(draft, three, -1), three, -1);
  assert.deepEqual([placeOf(first, three), placeOf(move(first, three, -1), three), saidOf(first, three)[0].picked], [0, 0, "Red"]);
  const open = pick(first, three, "Red"); // taken back: it stays there
  assert.deepEqual([placeOf(open, three), isAnswered(open, three), textOf(open, three)], [0, false, null]);
});

test("the rest is decided only where each open question has a recommendation, and what was sent says which", () => {
  const three = asks(["A?", "B?", "C?"].map((text) => question(text))), one = pick(UNSAID, three, "Red"), rest = decideRest(one, three);
  assert.deepEqual([placeOf(rest, three), rest.of], [2, three]);
  assert.deepEqual(saidOf(rest, three).map(({ picked, taken }) => [picked, taken]), [["Red", false], ["Blue", true], ["Blue", true]]);
  assert.match(textOf(rest, three), /C\?\n\nBlue\n\n---\n\nTaken from the recommendation, and not chosen by the person: the option of question 2, 3\.$/);
  assert.equal(decideRest(rest, three), null); // nothing is open
  const final = asks([question("A?"), { ...question("B?"), kind: "final" }, question("C?")]), left = decideRest(UNSAID, final);
  assert.deepEqual([saidOf(left, final).map(({ picked }) => picked), placeOf(left, final), textOf(left, final), decideRest(left, final)], [["Blue", null, "Blue"], 1, null, null]); // what cannot be undone is the person's
  assert.match(textOf(pick(rest, three, "Blue"), three), /the option of question 2\.$/); // a click on one that was taken makes it theirs
  const lacks = asks([question("A?", null), question("B?")]);
  assert.equal(decideRest(UNSAID, lacks), null);
  assert.ok(decideRest(pick(UNSAID, lacks, "Red"), lacks)); // the one without it has its answer
});

test("what was said to other questions is never taken for an answer to these without a word", () => {
  const before = asks(["A?", "B?"].map((text) => question(text))), draft = pick(pick(UNSAID, before, "Red"), before, "Blue");
  assert.ok(!isOlder(draft, before) && !isOlder(draft, { ...before, title: "Paint it" }));
  for (const now of [{ ...before, since: "11" }, asks(["A?", "C?"].map((text) => question(text)))]) {
    assert.deepEqual([isOlder(draft, now), placeOf(draft, now)], [true, 0]);
    assert.ok(isOlder(pick(draft, now, "Blue"), now)); // one new answer does not make the other new
  }
  // taken from a recommendation that is another one now: it is open again, and what the person chose stays
  const rest = decideRest(pick(UNSAID, before, "Blue"), before), turned = asks(["A?", "B?"].map((text) => question(text, "Red")));
  assert.deepEqual(saidOf(rest, turned).map(({ picked, taken }) => [picked, taken]), [["Blue", false], [null, false]]);
  assert.deepEqual([textOf(rest, turned), saidOf(decideRest(rest, turned), turned)[1].picked], [null, "Red"]);
  const other = asks([{ ...question("D?"), options: [{ name: "Yes", meaning: "Yes" }], recommended: null }]);
  assert.ok(!isOlder(draft, other) && !isOlder(pick(draft, other, "Yes"), other)); // nothing of before is left
});

test("what a pull request changes, in one sentence, and its pictures", () => {
  assert.deepEqual(changeOf({ title: "Blue doors", body: "![a](b) <img src=x> ![](y)" }, "Every door is blue. And v1.2 too."), { says: "Every door is blue.", pictures: 3 });
  const at = performance.now();
  changeOf({ title: "x", body: "![".repeat(32000) }, "a");
  assert.ok(performance.now() - at < 500);
  assert.deepEqual(changeOf({ title: "Blue doors", body: "" }, ""), { says: "Blue doors", pictures: 0 });
  assert.equal(changeOf({ title: "x", body: "" }, "Now v1.2 works").says, "Now v1.2 works");
});

test("the first paragraph of an issue that says something", () => {
  const issue = "<!-- a form -->\n## Parent\r\n\r\n#12\n\n## Outcome\n\nThe **price** of each [carrier](https://example.com) shows\nbefore the payment.\n\n- [ ] A second thing\n";
  assert.equal(leadOf(issue), "The price of each carrier shows before the payment.");
  assert.equal(leadOf("**Problem**\nPart of example-org/oficina#12, #13\nNone\nLinks:\nhttps://example.com/a\n- Only this"), "Only this");
  assert.equal(leadOf("Is `C#` enough for #12 to go on?"), "Is C# enough for #12 to go on?");
  for (const nothing of ["", "\n\n---\n", "<!-- a form -->\n"]) assert.equal(leadOf(nothing), "");
  assert.deepEqual(linesOf("## Outcome\n- [x] Done").map(({ text, head }) => [text, head]), [["Outcome", true], ["• Done", false]]);
});

test("a text with no such paragraph still says its first line", () => {
  const said = { "### Qual cor usar no site?": "Qual cor usar no site?", "**Escolher entre A e B?**": "Escolher entre A e B?", "Fazer igual ao #12": "Fazer igual ao #12", "https://example.com/a": "https://example.com/a", "\n## Outcome\n\n#12": "Outcome" };
  for (const [text, line] of Object.entries(said)) assert.equal(leadOf(text), line);
});

test("a long line of an issue does not stop the page", () => {
  for (const part of ["a#12", "#1.", "#1, ", "[", "[](", "<!--", "**a", "- "]) {
    const text = part.repeat(2000) + "é", at = performance.now();
    leadOf(text);
    assert.ok(performance.now() - at < 50, part);
  }
  assert.equal(leadOf("a <!-- b --> c [d](https://example.com) <!-- e"), "a  c d <!-- e");
});

test("a task that is in no list is not said to be ready", () => {
  const land = { ...EMPTY, waits: [{ issue: 1 }], failed: [{ issue: 2 }], running: [{ issue: 3 }], next: { issue: 4 }, last: { issue: 5 } };
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((issue) => stateOfTask(land, null, issue)), ["waits", "failed", "runs", "queued", "done", "gone"]);
  const board = { next: [{ issue: 7 }], delivered: [{ issue: 8 }], running: [], replay: null };
  assert.deepEqual([7, 8, 9].map((issue) => stateOfTask(land, board, issue)), ["queued", "done", "gone"]);
  assert.equal(stateOfTask(land, { ...board, replay: {} }, 3), "gone"); // what runs is not what the replay shows
  assert.deepEqual(["queue", "unplanned", "done"].map((group) => stateOfTask(land, board, 9, { issue: 9, group })), ["queued", "unplanned", "done"]);
  assert.equal(stateOfTask(land, board, 1, { issue: 1, group: "unplanned" }), "waits"); // the list may be older
});

test("why GitHub is silent, and what of the records was not read", () => {
  const silent = (why) => ({ ...EMPTY, github: { at: null, failed: "2030-01-08T14:00:00-03:00", why, reading: false } });
  assert.equal(staleOf(silent("gh exited with 4: To get started, please run:  gh auth login"), NOW), "GitHub não respondeu: o login venceu");
  assert.equal(staleOf(silent("something new"), NOW), "GitHub não respondeu");
  assert.equal(silentOf([silent("gh timed out after 20 s"), silent("HTTP 401")]), "GitHub não respondeu");
  assert.equal(unreadWhy({ ...EMPTY, problem: "The ledger has lines that cannot be read: line 3; The saved runs cannot be listed: refused" }, null), "O histórico tem linhas que não dá para ler: 3\nAs tarefas guardadas não foram listadas: refused");
  assert.equal(unreadWhy({ ...EMPTY, problem: "The records folder does not exist" }, null), "A pasta dos registros não existe");
  const notices = [["GitHub could not be read", "x"], ["A run ended without cleaning up", "Process 12 of issue #7 is gone, and its lock is still there."]].map(([title, message]) => ({ title, message }));
  assert.equal(unreadWhy(EMPTY, { notices }), "O executor parou na tarefa 7 e não está mais aberto");
  assert.equal(whyOf("A run ended without cleaning up. Process 12 of issue #0 is gone, and its lock is still there."), "O executor parou enquanto escolhia uma tarefa e não está mais aberto");
  assert.equal(unreadWhy({ ...EMPTY, problem: "A lock of the driver cannot be read. Whether one more task runs now is not known.; A run ended without cleaning up. Process 12 of issue #7 is gone, and its lock is still there." }, null), "Não dá para saber se mais uma tarefa está rodando\nO executor parou na tarefa 7 e não está mais aberto");
});

test("what was never chosen is not sent", async () => {
  const page = opened({ has: {} });
  await settle();
  page.change({ mode: "light" });
  await settle();
  assert.deepEqual(page.sent, [{ mode: "light" }]);
});

test("a choice made before the first answer holds, and loses none of the others", async () => {
  const file = { has: { letter: 17.6, mode: "dark" } }, page = opened(file, true);
  page.change({ mode: "light" });
  page.free();
  await settle();
  assert.equal(page.now().mode, "light");
  assert.equal(page.now().letter, 17.6);
  assert.deepEqual([file.has.mode, file.has.letter], ["light", 17.6]);
});

test("a broken file is said, and what is corrected by hand comes back with the next choice", async () => {
  const file = { has: { letter: 17.6 }, broken: "a comma" }, page = opened(file);
  await settle();
  page.change({ mode: "light" });
  await settle();
  assert.equal(page.now().problem, "a comma");
  file.broken = null;
  page.change({ motion: "little" });
  await settle();
  const { mode, motion, letter, problem } = page.now();
  assert.deepEqual({ mode, motion, letter, problem }, { mode: "light", motion: "little", letter: 17.6, problem: null });
  assert.deepEqual([file.has.mode, file.has.motion], ["light", "little"]); // the choice that failed went too
});

test("ages", () => {
  const ago = (minutes) => agoOf(new Date(NOW - minutes * 60000).toISOString(), NOW);
  assert.deepEqual([-5, 5, 90, 1500, 5000, 30000, 200000].map(ago), ["agora", "há 5 min", "há 1 h", "ontem", "há 3 dias", "há 2 semanas", "há 4 meses"]);
});

// ---- Colors: 4.5 for words, 3 for signs and for the edge of what can be clicked, by the formula of WCAG.
const css = read("../ui/src/tokens.css"), light = css.slice(css.indexOf(':root[data-mode="light"]'));
/** The value of a color in a mode, as [r, g, b, a]. */
function color(name, mode) {
  const find = (text) => text.match(new RegExp(`--color-${name}: ([^;]+);`))?.[1], value = (mode === "light" && find(light.slice(0, light.indexOf("}")))) || find(css);
  assert.ok(value, name);
  const mix = value.match(/var\(--color-(\w+)\) (\d+)%, transparent/);
  return mix ? [...color(mix[1], mode).slice(0, 3), mix[2] / 100] : [1, 3, 5].map((at) => parseInt(value.slice(at, at + 2), 16)).concat(1);
}
const over = ([r, g, b, a], ground) => [r, g, b].map((part, at) => part * a + ground[at] * (1 - a)).concat(1);
const bright = (rgb) => [0.2126, 0.7152, 0.0722].reduce((sum, weight, at) => { const part = rgb[at] / 255; return sum + weight * (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4); }, 0);
const contrast = (a, b) => { const [low, high] = [bright(a), bright(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05); };

for (const mode of ["dark", "light"]) {
  test(`${mode}: every word can be read on what is under it`, () => {
    const cave = color("cave", mode), holds = { cave, chosen: over(color("chosen", mode), cave), washed: over(color("wash", mode), cave), sky: color("sky", mode), ground: color("ground", mode) };
    for (const [where, under] of Object.entries(holds)) {
      for (const name of ["line", "soft", "hot", "need", "bad"]) assert.ok(contrast(over(color(name, mode), under), under) >= 4.5, `${name} on ${where}`);
    }
    for (const where of ["cave", "chosen"]) assert.ok(contrast(over(color("faint", mode), holds[where]), holds[where]) >= 4.5, `faint on ${where}`);
    assert.ok(contrast(color("on-need", mode), color("need", mode)) >= 4.5);
    // Over a soil a part brings its own ground, so its edge and its ring only have to stand out from that.
    for (const name of ["edge", "hot", "need", "bad"]) assert.ok(contrast(over(color(name, mode), cave), cave) >= 3, `the edge ${name}`);
  });
}
