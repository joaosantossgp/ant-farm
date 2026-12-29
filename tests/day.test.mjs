// The list of the day: what goes in it, in which order, and what is not known. test_kit.py runs it. Every value is invented.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { callsOf, callWords, dayOf, lostOf, namesOf, signOf } from "../ui/src/lib/day.ts";

const EXAMPLE = JSON.parse(readFileSync(new URL("../ui/src/lib/land.example.json", import.meta.url), "utf8")).projects;
const read = { at: "2030-01-08T10:00:00Z", failed: null, why: null, reading: false };
const wait = (issue, more) => ({ issue, title: null, original: null, kind: "label", since: null, questions: [], request: null, lacks: [], returns: false, conversation: null, ...more });
const land = (index, more) => ({ index, name: `P${index}`, repo: `example-org/p${index}`, driver: "idle", problem: null, cut: [], running: [], waits: [], failed: [], queued: 0, next: null, today: [], github: read, ...more });
const run = (issue) => ({ issue, title: `Run ${issue}`, original: null, stage: null, work: null, ai: null, minutes: 3 });
const came = (issue, at) => ({ issue, title: `Done ${issue}`, original: null, at });
const say = (list) => list.map(({ land, issue, wait }) => `${land.name} ${issue ?? wait.issue}`);

test("on the land the list has every project, and the newest of today first", () => {
  const day = dayOf(EXAMPLE, null);
  assert.deepEqual(say(day.waits), ["Receitas 98", "Agenda 24", "Loja 38", "Agenda 21", "Mapa 9", "Jogo 2"]);
  assert.deepEqual([day.asks, day.others], [6, []]);
  assert.deepEqual(say(day.failed), ["Rádio 5", "Horta 16"]);
  assert.deepEqual(say(day.runs).slice(0, 5), ["Loja 41", "Blog 12", "Fotos 7", "Receitas 103", "Receitas 104"]);
  assert.deepEqual(say(day.today), ["Loja 37", "Loja 36", "Receitas 97", "Rádio 4"]);
  assert.deepEqual([day.queued, day.queueLost, day.blind, day.todayLost], [19, true, false, true]);
  assert.deepEqual([day.broken, day.lost, day.reading].map((lands) => lands.map(({ index }) => index)), [[7, 8], [7, 8], [11]]);
});

test("in a nest it has that project alone, and only what waits of the others", () => {
  const here = land(0, { waits: [wait(1)], running: [run(2)], queued: 3 }), far = [land(1, { waits: [wait(4), wait(5)], running: [run(6)], queued: 9, today: [came(7, read.at)] }), land(2, { problem: "x" })];
  const day = dayOf([here, ...far], here);
  assert.deepEqual([say(day.waits), say(day.runs), day.queued, day.today, say(day.others)], [["P0 1"], ["P0 2"], 3, [], ["P1 4", "P1 5"]]);
  assert.deepEqual([day.broken, day.lost], [[], [far[1]]]); // nobody knows what waits there, in a nest too
});

test("what went back to its agent is last and is not counted, here and elsewhere", () => {
  const back = wait(1, { returns: true, lacks: ["what"], conversation: "c1" }), here = land(0, { waits: [back, wait(2)] }), far = land(1, { waits: [back] });
  const day = dayOf([here, far], here);
  assert.deepEqual([say(day.waits), day.asks, day.others], [["P0 2", "P0 1"], 1, []]);
});

test("the sign of the map counts what the list counts, and nobody knowing is not nothing", () => {
  assert.deepEqual([callsOf(EXAMPLE), dayOf(EXAMPLE, null).asks], [{ waits: 6, unknown: true }, 6]); // two of the six are of one project
  const back = land(0, { waits: [wait(1, { returns: true, lacks: ["what"], conversation: "c1" })] }), first = land(1, { github: { ...read, at: null, reading: true } });
  assert.deepEqual([callsOf([back]), callsOf([back, first])], [{ waits: 0, unknown: false }, { waits: 0, unknown: true }]);
  assert.deepEqual([signOf(3, true), signOf(0, true), signOf(0, false)], ["3?", "?", 0]);
  assert.deepEqual([callWords(3, true), callWords(1, false), callWords(0, true), callWords(0, false)], ["3 esperam você, e pode haver mais", "1 espera você", "não se sabe o que espera você", "nada espera você"]);
});

test("a driver that is picking a task runs, and one that cannot be read is not still", () => {
  assert.deepEqual(say(dayOf([land(0, { driver: "running" })], null).runs), ["P0 0"]);
  const lost = land(1, { driver: "unreadable", queued: null, today: null });
  assert.deepEqual([dayOf([lost], null).blind, dayOf([lost, land(0)], null).blind, dayOf([lost, land(0)], lost).blind], [true, false, true]);
});

test("an empty day is empty only where it was read", () => {
  const calm = dayOf([land(0)], null);
  assert.deepEqual([calm.today, calm.todayLost, calm.queueLost, calm.lost, calm.reading, calm.broken], [[], false, false, [], [], []]);
  const unread = land(1, { driver: "none", today: null, queued: null, github: { ...read, at: null } }), old = land(2, { github: { ...read, failed: read.at } });
  assert.deepEqual([dayOf([unread], null).today, dayOf([unread, land(0)], null).today, dayOf([unread, land(0)], null).todayLost, dayOf([old], null).todayLost], [null, [], true, true]);
  const first = land(3, { github: { ...read, at: null, reading: true } }), both = dayOf([unread, first, old], null);
  assert.deepEqual([both.lost, both.reading], [[unread, old], [first]]); // still on its way is not the same as failed
});

test("a line names a few projects, and counts many", () => {
  assert.deepEqual([1, 2, 3, 4].map((many) => namesOf(Array.from({ length: many }, (_, index) => land(index)))), ["P0", "P0 e P1", "P0, P1 e P2", "4 projetos"]);
  assert.deepEqual([lostOf([]), lostOf([land(2)])], [null, "Não se sabe tudo o que espera você em P2"]);
});
