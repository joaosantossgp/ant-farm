// What the window asks of Python and what it gives the scene to draw. test_kit.py runs it: it needs Node, and no more.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { insideOf, placesOf, plotsOf } from "../ui/src/lib/farm.ts";
import { keep, poll } from "../ui/src/lib/poll.ts";
import { stageOf } from "../ui/src/lib/projects.ts";
import { countOf, rowsOf } from "../ui/src/lib/steps.ts";
import { SOILS } from "../ui/src/scene/soils.ts";

const EXAMPLE = JSON.parse(readFileSync(new URL("../ui/src/lib/land.example.json", import.meta.url), "utf8")).projects;
const land = (index, more = {}) => ({ ...EXAMPLE[0], index, name: `P${index}`, repo: `example-org/p${index}`, ...more });
const quiet = { driver: "idle", running: [], waits: [], failed: [], problem: null, queued: 0, next: null, last: null };
const settle = () => new Promise((done) => setTimeout(done, 5));

// ---- Asking
/** Python, answering by hand: `answers[0]({...})` is what the first question hears. */
function asking(hidden = () => false) {
  const answers = [], stamps = [], heard = [];
  const one = poll((stamp) => new Promise((yes, no) => { stamps.push(stamp); answers.push(Object.assign(yes, { no })); }), (said) => heard.push(said), 1e6, hidden);
  return { ...one, answers, stamps, heard };
}

test("while another task is asked for, the last answer about the project stays with its own age", () => {
  const nothing = { answer: null, at: null, failed: null }, heard = { answer: { stamp: "a" }, at: new Date(0), failed: "the line fell" }, last = { project: 1, heard };
  assert.deepEqual(keep(last, 1, { ...nothing, failed: "again" }), { ...heard, failed: "again" });
  assert.equal(keep(last, 1, nothing).failed, null);
  assert.equal(keep(last, 2, nothing), nothing);
  assert.equal(keep(last, 1, { ...heard, at: new Date(1) }).at.getTime(), 1);
});

test("the last good answer stays when one fails, and says when it was", async () => {
  const one = asking();
  one.answers[0]({ stamp: "a", value: 1 });
  await settle();
  const { at } = one.heard.at(-1);
  one.tick();
  one.answers[1].no(new Error("the line fell"));
  await settle();
  assert.deepEqual(one.heard.at(-1), { answer: { stamp: "a", value: 1 }, at, failed: "the line fell" });
  one.tick();
  one.answers[2]({ stamp: "a" }); // nothing changed
  await settle();
  assert.equal(one.heard.at(-1).failed, null);
  assert.equal(one.heard.at(-1).answer, one.heard[0].answer); // the same one: nothing is drawn again
  assert.deepEqual(one.stamps, [null, "a", "a"]);
  one.stop();
});

test("a slow answer never lands on a newer one, nor after the end", async () => {
  const one = asking();
  void one.again();
  one.answers[1]({ stamp: "b", value: 2 });
  await settle();
  one.answers[0]({ stamp: "a", value: 1 });
  await settle();
  assert.deepEqual(one.heard.map(({ answer }) => answer.value), [2]);
  void one.again();
  one.stop();
  one.answers[2]({ stamp: "c", value: 3 });
  await settle();
  assert.equal(one.heard.length, 1);
});

test("a stamp of an answer that was replaced asks for the whole again", async () => {
  const one = asking();
  one.answers[0]({ stamp: "a", value: 1 });
  await settle();
  void one.again();
  void one.again(); // both know "a"
  one.answers[1]({ stamp: "b", value: 2 });
  await settle();
  one.answers[2]({ stamp: "a" }); // it went back to what it was
  await settle();
  void one.again();
  assert.equal(one.stamps.at(-1), "");
  one.stop();
});

test("one that hangs is said, and what comes after it takes it back", async (t) => {
  const one = asking(), start = Date.now();
  one.answers[0]({ stamp: "a", value: 1 });
  await settle();
  one.tick();
  const clock = t.mock.method(Date, "now", () => start + 16_000);
  one.tick();
  assert.deepEqual([one.heard.at(-1).failed, one.heard.at(-1).answer.value, one.answers.length], ["sem resposta", 1, 3]);
  one.answers[2]({ stamp: "a" });
  await settle();
  assert.equal(one.heard.at(-1).failed, null);
  clock.mock.restore();
  one.stop();
});

test("one question at a time, and none while the window is minimized", async () => {
  let hidden = false;
  const one = asking(() => hidden);
  one.tick();
  assert.equal(one.answers.length, 1);
  one.answers[0]({ stamp: "a", value: 1 });
  await settle();
  hidden = true;
  one.tick();
  assert.equal(one.answers.length, 1);
  hidden = false;
  one.tick();
  assert.equal(one.answers.length, 2);
  one.stop();
});

// ---- The land
test("without a choice: three stars, the first soil, and no neighbour with the same", () => {
  const lands = Array.from({ length: 40 }, (_, index) => land(index)), places = placesOf(lands, {});
  assert.deepEqual(places.filter(({ starred }) => starred).map(({ land: { index } }) => index), [0, 1, 2]);
  assert.equal(places[0].soil, "terra-roxa");
  assert.equal(new Set(places.slice(0, 7).map(({ soil }) => soil)).size, 7);
  assert.deepEqual(placesOf(lands.slice(0, 12), {}), places.slice(0, 12)); // a new project changes nobody
  assert.deepEqual(placesOf([], {}), []);
});

test("a choice counts for its project alone", () => {
  const lands = Array.from({ length: 6 }, (_, index) => land(index)), before = placesOf(lands, {});
  const places = placesOf(lands, { stars: { "example-org/p1": false, "example-org/p4": true, "example-org/gone": true }, soils: { "example-org/p1": "areia" } });
  assert.deepEqual(plotsOf(places).map(({ star }) => star), [0, null, 1, null, 2, null]);
  assert.equal(places[1].soil, "areia");
  assert.deepEqual(places.map(({ soil }, at) => at === 1 || soil === before[at].soil), Array(6).fill(true));
});

test("two projects that follow one repo have each a place", () => {
  const ids = placesOf([land(0), land(1, { repo: "example-org/p0" })], {}).map(({ id }) => id);
  assert.equal(new Set(ids).size, 2);
});

test("what a project shows on the land", () => {
  const [waits, failed, picks, alone] = plotsOf(placesOf([
    EXAMPLE.find((one) => one.waits.length), land(1, { ...quiet, problem: "a line" }), land(2, { ...quiet, driver: "running" }), land(3, { ...quiet, driver: "none" }),
  ], {}));
  assert.equal(waits.needs, "question");
  assert.ok(waits.line);
  assert.deepEqual([failed.needs, failed.line], ["failed", "Nem tudo foi lido"]);
  assert.deepEqual(picks.running, [{ work: null, ai: null }]); // somebody is at work, at nobody knows what
  assert.deepEqual([alone.running, alone.needs, alone.line], [[], null, null]);
  for (const plot of plotsOf(placesOf(EXAMPLE, {}))) assert.ok(plot.soil in SOILS);
});

// ---- The nest
const task = (issue, more = {}) => ({ issue, title: `T${issue}`, ...more });
const BOARD = { replay: null, running: null, next: [], delivered: [] };

test("every state of a task, with what is not known as null", () => {
  const nest = land(0, {
    ...quiet, driver: "running", running: [{ ...task(1), title: null, stage: null, work: null, ai: null, minutes: null }],
    waits: [task(2, { kind: "label", question: null })], failed: [task(3, { why: "the disk" })], next: task(4), last: task(5),
  });
  const said = (list) => list.map(({ id, state }) => `${id} ${state}`);
  assert.deepEqual(said(insideOf(nest, null)), ["1 runs", "2 waits", "3 failed", "4 queued", "5 done"]);
  assert.deepEqual(insideOf(nest, null)[0], { id: 1, title: "Tarefa 1", state: "runs", work: null, ai: null, time: "tempo não lido" });
  const board = { ...BOARD, next: [task(3, { why: null }), task(4, { why: null }), task(6, { why: null }), task(7, { why: "blocked" })], delivered: [task(5), task(8)] };
  assert.deepEqual(said(insideOf(nest, board)), ["1 runs", "2 waits", "3 failed", "4 queued", "6 queued", "5 done", "8 done"]);
  assert.equal(insideOf(nest, { ...board, delivered: null }).filter(({ state }) => state === "done").length, 0); // the ledger was not read
});

test("a project without a driver: nobody runs, and what GitHub knows is there", () => {
  const nest = insideOf(land(0, { ...quiet, driver: "none" }), { ...BOARD, next: [task(1, { why: null })], delivered: [task(2)] });
  assert.deepEqual(nest.map(({ state }) => state), ["queued", "done"]);
});

test("the deliveries fill nine chambers at most, and only what the others leave", () => {
  const delivered = Array.from({ length: 30 }, (_, at) => task(100 + at)), waits = Array.from({ length: 12 }, (_, at) => task(1 + at));
  assert.equal(insideOf(land(0, quiet), { ...BOARD, delivered }).length, 9);
  assert.equal(insideOf(land(0, { ...quiet, waits: waits.slice(0, 4) }), { ...BOARD, delivered }).length, 9);
  assert.equal(insideOf(land(0, { ...quiet, waits }), { ...BOARD, delivered }).length, 12);
});

test("a replay is what runs, in place of the live one", () => {
  const nest = insideOf(land(0, { ...quiet, running: [task(1, { minutes: 3 })] }), { ...BOARD, replay: { issue: 9 }, running: { ...task(9), view: { minutes: 65, ai: "demo-1" } } });
  assert.deepEqual(nest.map(({ id, ai, time }) => [id, ai, time]), [[9, "demo-1", "1 h 05"]]);
});

// ---- The steps of a run
const steps = (...kinds) => kinds.map((kind, at) => ({ id: `${at}`, at: "", kind, tool: null, text: kind }));

test("the commands between two sentences are one line, and what the driver says stays in sight", () => {
  const rows = rowsOf(steps("tool", "said", "tool", "refused", "tool", "thought", "said", "tool", "note", "tool"), true);
  assert.deepEqual(rows.map(({ id, step, folded }) => [id, step?.kind ?? countOf(folded).join()]), [
    ["0", "1 comando,"], ["1", "said"], ["2", "2 comandos,1 negado"], ["5", "thought"], ["6", "said"], ["7", "1 comando,"], ["8", "note"], ["9", "1 comando,"]]);
  assert.deepEqual(rowsOf([], true), []);
});

test("a fold keeps its name while more commands come", () => {
  const many = steps("said", ...Array(300).fill("tool"));
  assert.deepEqual([many.slice(0, 2), many].map((list) => rowsOf(list, true)[1].id), ["1", "1"]);
  assert.equal(rowsOf(many, true).length, 2);
  assert.deepEqual(countOf(rowsOf(many, true)[1].folded), ["300 comandos", ""]);
  assert.deepEqual(countOf(steps("refused", "refused")), ["2 comandos", "2 negados"]); // a driver that writes only the refusal
});

test("a driver whose agent never speaks shows each step", () => {
  const list = steps("tool", "refused", "note", "tool");
  assert.deepEqual(rowsOf(list, false).map(({ step }) => step), list);
});

test("the stages have names in Portuguese, and one nobody knows stays as it came", () => {
  assert.deepEqual(["Author session", "Start 2", "Paint the door", "constructor"].map(stageOf), ["Construindo", "Início 2", "Paint the door", "constructor"]);
});
