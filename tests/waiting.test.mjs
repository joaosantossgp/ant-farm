// What waits for the person in all the projects: its order, its minutes and what is not known. test_kit.py runs it. Every value is invented.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { aboutOf, unknownOf, waitingOf } from "../ui/src/lib/waiting.ts";

const EXAMPLE = JSON.parse(readFileSync(new URL("../ui/src/lib/land.example.json", import.meta.url), "utf8")).projects;
const wait = (issue, kind, since = null, ...questions) => ({ issue, title: null, kind, since, questions });
const ask = (words, options = [{ name: "Sim", meaning: "" }, { name: "Outra", meaning: "" }]) => ({ text: Array(words).fill("palavra").join(" "), options, recommended: null, why: null });
const land = (index, waits, more) => ({ index, waits, problem: null, driver: "idle", cut: [], github: { at: "2030-01-08T10:00:00Z", failed: null }, ...more });
const order = (...lands) => waitingOf(lands).map((one) => one.wait.issue);
const minutes = (...waits) => waitingOf([land(0, waits)]).map((one) => one.minutes);

test("a question with options, then what is ready, what stopped, and the rest, of all the projects", () => {
  const [a, b] = [land(0, [wait(1, "label"), wait(2, "stopped"), wait(3, "question", null, ask(5))]), land(1, [wait(4, "question", null, ask(5, [])), wait(5, "green"), wait(6, "question")])];
  assert.deepEqual(order(a, b), [3, 5, 2, 1, 4, 6]);
  assert.deepEqual(waitingOf(EXAMPLE).map((one) => `${one.land.name} ${one.wait.issue}`), ["Agenda 24", "Loja 38", "Receitas 98", "Agenda 21", "Mapa 9", "Jogo 2"]);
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
