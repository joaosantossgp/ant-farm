// What the fronts of a project say beside its nest, and what stays under them. test_kit.py runs it. Every value is invented.
import assert from "node:assert/strict";
import { test } from "node:test";

import { dayOf } from "../ui/src/lib/day.ts";
import { blocksOf, countOf, crowdOf, oldFronts, outsideOf, stuckOf, touchedBy, unreadFronts, waitsOf } from "../ui/src/lib/fronts.ts";

const now = new Date("2030-01-08T15:00:00Z"), read = { at: "2030-01-08T14:58:00Z", failed: null, why: null, reading: false };
const task = (issue, more) => ({ issue, title: `Door ${issue}`, original: null, ...more });
const front = (more) => ({ number: 1, name: "Doors", original: null, sentence: "Blue ones", done: 0, total: 0, running: [], waits: [], failed: [], to_come: [], moved: null, nothing_open: false, still_days: null, stuck: [], cut: false, ...more });
const wait = (issue, more) => ({ issue, title: null, original: null, kind: "label", since: null, questions: [], request: null, lacks: [], returns: false, conversation: null, ...more });
const land = (more) => ({ index: 0, name: "P0", repo: "example-org/p0", driver: "idle", problem: null, cut: [], running: [], waits: [], failed: [], queued: 0, next: null, today: [], github: read, ...more });
const back = { returns: true, lacks: ["what"], conversation: "c1" };

test("the bar has one block for each task, and what went back to its agent is not the turn of the person", () => {
  const one = front({ done: 2, total: 7, running: [task(3)], waits: [task(4), task(5)], failed: [task(6, { why: "x" })], to_come: [task(7, { ready: true, why: null })] }), at = land({ waits: [wait(4), wait(5, back)] });
  assert.deepEqual(blocksOf(one, at).map(({ state }) => state), ["done", "done", "runs", "waits", "back", "failed", "to_come"]);
  assert.deepEqual([waitsOf(one, at).turn, waitsOf(one, at).back].map((all) => all.map(({ task }) => task.issue)), [[4], [5]]);
  assert.deepEqual(waitsOf(one, land()).turn.map(({ task }) => task.issue), [4, 5]); // the list of the day is some seconds behind: it is not left out
  assert.deepEqual([countOf(one), countOf({ ...one, cut: true })], ["2 de 7", "2 de 7?"]);
});

test("a front says that it is stuck and why, what failed first, and never that it is ready", () => {
  const stuck = (kind, why) => ({ kind, issue: 5, why }), says = (more) => stuckOf(front(more)).map(({ says }) => says);
  assert.deepEqual(says({}), []);
  assert.deepEqual(stuckOf(front({ stuck: [stuck("blocked", "blocked by #9"), stuck("failed", "the local check failed"), stuck("failed", "x")] })),
    [{ bad: true, says: "Parou: as verificações falharam, e mais 1" }, { bad: false, says: "Travada: espera a tarefa 9" }]);
  assert.deepEqual(says({ still_days: 9 }), ["Nada anda há 9 dias"]);
  assert.deepEqual(says({ still_days: 9, stuck: [stuck("blocked", "blocked by #9")] }), ["Nada anda há 9 dias: espera a tarefa 9"]);
  assert.deepEqual(stuckOf(front({ nothing_open: null })), [{ bad: true, says: "Não se sabe o que está aberto nela" }]);
});

test("the parts that a front touches, and how many fronts have somebody in each", () => {
  const places = { 1: { part: "Telas" }, 2: { part: null }, 3: { cut: 0 }, 4: { part: "Telas" }, 5: { part: "Dados" } };
  const one = front({ running: [task(1)], failed: [task(5)], to_come: [task(2)] }), two = front({ waits: [task(4), task(1)], to_come: [task(5)] });
  assert.deepEqual([touchedBy(one, places), touchedBy(two, places)], [new Set(["Telas", "Dados", null]), new Set(["Telas", "Dados"])]);
  assert.deepEqual([touchedBy(front({ to_come: [task(3), task(8)] }), places), touchedBy(front(), places)], [null, null]); // nobody knows, so none is pale
  assert.deepEqual([...crowdOf([one, two], places)], [["Telas", 2], ["Dados", 1]]); // what is only to come has nobody there
  assert.equal(crowdOf([front({ running: [task(2)] }), front({ running: [task(2)] })], places).size, 0); // no part is not one place
});

test("what is in no front stays under them, also while the two readings disagree", () => {
  const at = land({ waits: [wait(1), wait(2)], failed: [task(3, { why: "x" }), task(4, { why: "x" })], running: [task(5), task(6), task(0)], today: [task(9, { at: read.at })] }), far = { ...land({ waits: [wait(7)] }), index: 1 };
  const left = outsideOf(dayOf([at, far], at), [front({ waits: [task(1)], failed: [task(3)] }), front({ running: [task(5)], to_come: [task(2)] })]);
  assert.deepEqual([left.waits.map(({ wait }) => wait.issue), left.failed.map(({ issue }) => issue), left.runs.map(({ issue }) => issue)], [[2], [4], [6, 0]]);
  assert.deepEqual([left.today.length, left.others.length], [1, 1]);
});

test("fronts that nobody read are said, and are not the same as none", () => {
  const some = (more) => ({ ...read, stale: false, cut: [], list: null, loose: null, ...more }), none = { ...read, at: null };
  assert.deepEqual([unreadFronts(null, false), unreadFronts(some({ ...none, reading: true }), false)].map(({ says }) => says), ["Lendo as frentes", "Lendo as frentes"]);
  assert.deepEqual([unreadFronts(null, true), unreadFronts(some(none), false), unreadFronts(some({ ...none, failed: read.at, reading: true }), false)].map(({ bad }) => bad), [true, true, true]);
  assert.equal(unreadFronts(some({ list: [] }), false), null);
  assert.deepEqual(oldFronts(some({ list: [], stale: true, at: "2030-01-08T12:00:00Z", cut: ["ready", "opened"] }), now), ["Frentes vistas há 3 h", "Do GitHub, só os 100 primeiros"]);
  assert.deepEqual(oldFronts(some({ list: [], cut: ["ready"] }), now), []);
});
