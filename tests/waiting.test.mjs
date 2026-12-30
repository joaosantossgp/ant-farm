// What waits for the person in all the projects: its order, its minutes and what is not known. test_kit.py runs it. Every value is invented.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { checksOf, EXPLAIN, gapsOf, isReady, partsOf, requestOf, reviewOf } from "../ui/src/lib/request.ts";
import { waitOf } from "../ui/src/lib/projects.ts";
import { aboutOf, keyOf, unknownOf, waitingOf } from "../ui/src/lib/waiting.ts";

const EXAMPLE = JSON.parse(readFileSync(new URL("../ui/src/lib/land.example.json", import.meta.url), "utf8")).projects;
const wait = (issue, kind, since = null, ...questions) => ({ issue, title: null, kind, since, questions, request: null, lacks: [], returns: false, why: null, conversation: "c1" });
const ask = (words, options = [{ name: "Sim", meaning: "" }, { name: "Outra", meaning: "" }]) => ({ text: Array(words).fill("palavra").join(" "), options, recommended: null, why: null });
const land = (index, waits, more) => ({ index, waits, problem: null, driver: "idle", cut: [], github: { at: "2030-01-08T10:00:00Z", failed: null }, ...more });
const order = (...lands) => waitingOf(lands).map((one) => one.wait.issue);
const minutes = (...waits) => waitingOf([land(0, waits)]).map((one) => one.minutes);

test("a question with options, then what is ready, what stopped, and the rest, of all the projects", () => {
  const [a, b] = [land(0, [wait(1, "label"), wait(2, "stopped"), wait(3, "question", null, ask(5))]), land(1, [wait(4, "question", null, ask(5, [])), wait(5, "green"), wait(6, "question")])];
  assert.deepEqual(order(a, b), [3, 5, 2, 1, 4, 6]);
  assert.deepEqual(waitingOf(EXAMPLE).map((one) => `${one.land.name} ${one.wait.issue}`), ["Receitas 98", "Agenda 24", "Loja 38", "Agenda 21", "Mapa 9", "Jogo 2"]); // the only whole one is first
});

test("in each kind the one that waits longest is first, by the instant and not by its letters, and an unknown one last", () => {
  const late = wait(1, "green", "2030-01-08T09:00:00-03:00"), early = wait(2, "green", "2030-01-08T10:00:00Z");
  assert.deepEqual(order(land(0, [wait(3, "green"), late]), land(1, [wait(4, "green"), early])), [2, 1, 3, 4]);
});

test("a question takes the time to read it and its options, never under half a minute, and each other kind a fixed one", () => {
  assert.deepEqual(minutes(wait(1, "question", null, ask(358))), [2]);
  assert.deepEqual(minutes(wait(1, "question", null, ask(170, [{ name: "Azul claro", meaning: "Igual ao resto  da loja,\nsem mudar nada" }]))), [1]);
  assert.deepEqual(minutes(wait(1, "question", null, ask(3)), wait(2, "question", null, { ...ask(0, []), text: "" })), [0.5, 0.5]);
  assert.deepEqual(minutes(wait(1, "green"), wait(2, "stopped"), wait(3, "label"), wait(4, "question")), [2, 3, 2, 2]);
});

test("several questions of a task are read together, and a click settles them only when each has options", () => {
  assert.deepEqual(minutes(wait(1, "question", null, ask(178), ask(178), ask(178)), wait(2, "question", null, ask(3), ask(3))), [3, 0.5]);
  assert.deepEqual(order(land(0, [wait(1, "question", null, ask(5), ask(5, [])), wait(2, "green"), wait(3, "question", null, ask(5), ask(5))])), [3, 2, 1]);
});

test("the sum is about, rounded up only once, and nothing is said of nothing", () => {
  const about = (...all) => aboutOf(all.map((minutes) => ({ minutes })));
  assert.deepEqual([about(0.5), about(0.5, 0.5), about(3, 0.6), about(0.7, 0.1, 0.2, 2), about(60, 14.2)], ["cerca de 1 min", "cerca de 1 min", "cerca de 4 min", "cerca de 3 min", "cerca de 1 h 15"]);
  assert.deepEqual([waitingOf([]), waitingOf([land(0, [])]), about()], [[], [], ""]);
});

test("a project that was not read, or only in part, is one where nobody knows what waits", () => {
  const github = { at: "2030-01-08T10:00:00Z", failed: "2030-01-08T11:00:00Z" };
  const bad = [{ problem: "the folder" }, { driver: "unreadable" }, { github: { at: null, failed: null } }, { github }, { cut: ["waiting"] }].map((more, index) => land(index, [], more));
  assert.deepEqual(unknownOf([...bad, land(8, []), land(9, [], { driver: "dead", cut: ["refs"] }), land(10, [], { problem: "A run ended without cleaning up. Process 1 of issue #5 is gone, and its lock is still there." })]), bad);
  assert.deepEqual(unknownOf([]), []);
});

test("a broken ledger hides nothing that waits, unless something else was not read either", () => {
  const lines = "The ledger has lines that cannot be read: line 3, 7", saved = "The saved runs cannot be listed: denied";
  const both = land(2, [], { problem: `${lines}; ${saved}` });
  assert.deepEqual(unknownOf([land(0, [], { problem: lines }), land(1, [], { problem: "The ledger could not be read: denied" }), both]), [both]);
});

// ---- What one request says

const CAN = { start: true, letIn: true, answer: true }, ALL = ["what", "changes", "otherwise", "why", "recommended", "seen"];
const whole = { what: "A porta da loja.", changes: "Ela fica azul.", otherwise: null, seen: false, pictures: [], kind: null, why: "Deu certo." };
const names = ({ choices }) => choices.map(({ name, recommended }) => (recommended ? `*${name}` : name));

test("one that explains nothing says what lacks, and can be asked for a better one", () => {
  for (const kind of ["green", "stopped", "label"]) {
    const ask = requestOf({ ...wait(1, kind), title: "Paint the door", lacks: ALL }, { can: CAN });
    assert.deepEqual([Boolean(ask.explain), ask.gaps, ask.time], [true, ["o que é isto", "o que muda para você", "o que recomenda"], "menos de 1 min"], kind);
    assert.ok(!names(ask).some((name) => name.startsWith("*"))); // nobody recommended anything
    assert.ok(ask.reason && ask.otherwise && !JSON.stringify(ask).includes("Paint the door"), kind); // a title in English is only in the details
  }
  assert.deepEqual([gapsOf(["a"]), gapsOf(["a", "b"]), gapsOf(["a", "b", "c"])], ["a", "a, nem b", "a, b, nem c"]);
});

test("a whole one recommends what its agent says, and offers only what the window can do", () => {
  const green = { ...wait(1, "green"), request: { ...whole, recommended: "let_in" }, why: "it changes a screen; it deletes a.py" }, ask = requestOf(green, { can: CAN });
  assert.deepEqual([names(ask), ask.why, ask.gaps, ask.time], [["*Pode entrar", "Pedir mudança"], "Deu certo.", [], "cerca de 2 min"]);
  assert.equal(ask.reason, "Ela muda uma tela, e só você diz se ficou bom. Apaga um arquivo.");
  assert.equal(ask.otherwise, "Fica pronta e guardada. Nada quebra.");
  assert.deepEqual(names(requestOf(green, { can: { ...CAN, letIn: false } })), ["Pedir mudança"]);
  assert.deepEqual(names(requestOf(green, { can: { start: false, letIn: false, answer: false } })), []);
  assert.deepEqual(names(requestOf({ ...wait(1, "stopped"), request: { ...whole, recommended: "answer" } }, { can: CAN })), ["Tentar de novo", "*Responder"]);
});

test("a question has its options, and one in English is not its own title", () => {
  const asked = { ...whole, text: "Qual cor?", options: [{ name: "Azul", meaning: "Igual", picture: "a.png" }, { name: "Verde", meaning: "Nova", picture: null }], recommended: "Azul", kind: "look", lacks: [] };
  const one = { ...wait(1, "question", null, asked, { ...asked, text: "Onde?" }), title: "Paint" }, ask = requestOf(one, { can: CAN, place: 1 });
  assert.deepEqual([ask.title, ask.kind, names(ask), ask.choices[0].picture], ["Onde?", "look", ["*Azul", "Verde"], "a.png"]);
  const foreign = requestOf({ ...one, lacks: ["text"], questions: [{ ...asked, lacks: ["text"] }, asked] }, { can: CAN });
  assert.deepEqual([foreign.title, foreign.asks, foreign.gaps, names(foreign)], ["Um agente fez uma pergunta", "Qual cor?", ["a pergunta de um jeito claro"], ["*Azul", "Verde"]]);
  assert.equal(foreign.reason, null);
  assert.deepEqual([ask.asks, requestOf({ ...one, lacks: ["text"], questions: [asked, { ...asked, lacks: ["text"] }] }, { can: CAN }).gaps], [null, []]); // each says what it lacks itself
  const back = requestOf({ ...one, lacks: ["what"], returns: true }, { can: CAN });
  assert.deepEqual([back.returned, back.explain, foreign.returned, Boolean(foreign.explain)], [true, null, false, true]);
  assert.deepEqual([waitOf(one), waitOf({ ...one, lacks: ["text"] }), waitOf({ ...one, title: "Pintar", original: "Paint", named: true })], ["Qual cor?", "A porta da loja.", "Pintar"]);
  assert.equal(waitOf({ ...wait(1, "label"), title: "Cor da porta", original: null, named: true }), "Cor da porta"); // the title of its issue is the same
});

test("a label whose question is not fit to show says so, and to leave it for later is a recommendation too", () => {
  assert.match(requestOf({ ...wait(1, "label"), lacks: ["text"] }, { can: CAN }).reason, /não dá para mostrar aqui/);
  const later = (more) => requestOf({ ...wait(1, "stopped"), request: { ...whole, recommended: "later", ...more } }, { can: CAN });
  assert.deepEqual([later({}).later, names(later({})), later({ recommended: "go_on" }).later], ["Deu certo.", ["Tentar de novo", "Responder"], null]);
});

test("one left for later comes back when it asks something else, or in a better way", () => {
  const at = { repo: "example-org/a" }, one = { ...wait(1, "label"), version: "a" }, key = (more) => keyOf({ land: at, wait: { ...one, ...more } });
  assert.equal(key({ title: "Pintar" }), key({}));
  assert.equal(new Set([key({}), key({ version: "b" }), key({ since: "2030-01-09T10:00:00Z" }), key({ questions: [whole] })]).size, 4);
});

test("the parts that changed: the largest first, by lines, and what has no lines or was not read says so", () => {
  const file = (path, lines) => ({ path, lines }), says = (...parts) => partsOf({ parts })?.map(({ name, size, share }) => [name, size, share]);
  assert.deepEqual(says({ name: "Fotos", files: [file("a.png", 0), file("b.png", 0)] }, { name: null, files: [file("README.md", 1)] }, { name: "Telas", files: [file("a.ts", 1200), file("b.ts", 34)] }),
    [["Telas", "1.234 linhas", 1], ["Resto do projeto", "1 linha", 1 / 1234], ["Fotos", "2 arquivos", 0]]);
  assert.deepEqual(says({ name: "Dados", files: [file("a.py", null)] }, { name: "Telas", files: [file("a.ts", null), file("b.ts", null)] }), [["Telas", "2 arquivos", null], ["Dados", "1 arquivo", null]]);
  assert.equal(partsOf({ parts: null }), null);
});

test("the checks and the review: only what passed is ticked, and failed, running, nobody noted and not read are apart", () => {
  const checks = (...states) => { const { tone, icon, says } = checksOf({ checks: states.map((state) => ({ name: "x", state })), why: null }); assert.equal(icon === "check", tone === "good"); return [tone, says]; };
  assert.deepEqual(checks("green", "green", "skipped"), ["good", "As 2 conferências passaram"]);
  assert.deepEqual(checks("green"), ["good", "A conferência passou"]);
  assert.deepEqual(checks("failed", "green", "pending"), ["bad", "1 de 3 conferências falhou, 1 ainda roda"]);
  assert.deepEqual(checks("failed"), ["bad", "A conferência falhou"]);
  assert.deepEqual(checks("pending", "pending", "green"), ["hot", "2 de 3 conferências ainda rodam"]);
  assert.deepEqual([checks(), checks("skipped")], [["soft", "Ninguém anotou as conferências"], ["soft", "As conferências foram puladas"]]);
  assert.deepEqual(checksOf({ checks: null, why: "error connecting to api.github.com" }), { tone: "bad", icon: "alert", says: "Conferências não lidas: sem internet" });
  assert.equal(checksOf({ checks: null, why: "something new" }).says, "Conferências não lidas: GitHub não respondeu");
  const point = (fixed) => ({ text: "x", fixed }), review = (points, head = "a1") => { const { tone, says } = reviewOf(points && { head, points }, "a1"); return [tone, says]; };
  assert.deepEqual([review([]), review([point(true)]), review([point(true), point(true)])], [["good", "A revisão passou"], ["good", "A revisão passou, com 1 ponto corrigido"], ["good", "A revisão passou, com 2 pontos corrigidos"]]);
  assert.deepEqual([review([point(true), point(false)]), review(null), review([], "b2")], [["need", "A revisão deixou 1 ponto em aberto"], ["soft", "Ninguém anotou a revisão"], ["need", "A revisão é de antes da última mudança"]]);
});

test("the example has a whole one, and the words an agent gets are the ones Python knows", () => {
  assert.deepEqual(EXAMPLE.flatMap(({ waits }) => waits).filter(isReady).map(({ issue }) => issue), [98]);
  const python = readFileSync(new URL("../ant_farm/asking.py", import.meta.url), "utf8").match(/^EXPLAIN = \((.*?)\)$/ms)[1];
  assert.equal(JSON.parse(`"${[...python.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(([, words]) => words).join("")}"`), EXPLAIN);
});
