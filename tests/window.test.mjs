// What the window asks of Python and what it gives the scene to draw. test_kit.py runs it: it needs Node, and no more.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { brokeOf } from "../ui/src/lib/failures.ts";
import { calledOf, nestOf, partOf, placesOf, plotsOf } from "../ui/src/lib/farm.ts";
import { keep, poll } from "../ui/src/lib/poll.ts";
import { runningOf, stageOf, stateOfTask, tasksOf } from "../ui/src/lib/projects.ts";
import { afterOf, countOf, rowsOf } from "../ui/src/lib/steps.ts";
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

test("an error of the page is told by its place in the build and its kind", () => {
  const error = new TypeError("no assets/told.js:9:9 here");
  error.stack = `TypeError: ${error.message}\n    at Array.map (<anonymous>)\n    at x (https://ant-farm.example/assets/index-B_1-z.js:12:345)\n    at y (https://ant-farm.example/assets/index-B_1-z.js:1:2)`;
  assert.deepEqual(brokeOf(error), { place: "assets/index-B_1-z.js:12:345", kind: "TypeError", message: error.message });
  assert.deepEqual(brokeOf(null, "Uncaught RangeError: too far", "https://ant-farm.example/assets/helper.worker-a.js:3:4"), { place: "assets/helper.worker-a.js:3:4", kind: "RangeError", message: "Uncaught RangeError: too far" });
  assert.deepEqual(brokeOf("no"), { place: "", kind: "Error", message: "no" });
});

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
const { read: READ, no_git: NO_GIT, first_look: FIRST_LOOK } = JSON.parse(readFileSync(new URL("../ui/src/lib/parts.example.json", import.meta.url), "utf8"));
const BOARD = { error: null, replay: null, github: { at: "2030-01-08T15:00:00Z" }, running: [], next: [], delivered: [], parts: { ...READ, tasks: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [i + 1, { part: null, cut: null }])), done: [] } };
const told = ({ leaves }) => leaves.map(({ id, state, part, cut }) => [id, state, part, cut].join(" "));

test("every task is a leaf in its state and in its part, once, and as what asks more of the person", () => {
  const nest = land(0, {
    ...quiet, driver: "running", running: [{ ...task(1), title: null, stage: null, work: "carrier", ai: "demo-1", minutes: null }],
    waits: [task(2, { kind: "label", questions: [] })], failed: [task(3, { why: "the disk" })], next: task(4),
  });
  const next = [task(3, { why: null }), task(4, { why: null }), task(6, { why: null }), task(7, { why: "blocked" })];
  const parts = { ...READ, tasks: { 1: { part: "Telas", cut: 0.4 }, 2: { part: "Dados", cut: 1 }, 3: { part: null, cut: null }, 4: { part: "Avisos", cut: 0 }, 6: { part: null, cut: 0 }, 9: { part: "Dados", cut: 1 } }, done: [9, 2] };
  const found = nestOf(nest, { ...BOARD, next, delivered: [task(9), task(8)], parts }, []);
  assert.deepEqual(told(found), ["1 runs Telas 0.4", "2 waits Dados 1", "3 failed  0", "4 queued Avisos 0", "6 queued  0", "9 done Dados 1"]);
  assert.deepEqual(found.leaves[0], { id: 1, title: "Tarefa 1", original: null, part: "Telas", state: "runs", work: "carrier", ai: "demo-1", choosing: false, cut: 0.4 });
  assert.equal(found.leaves.at(-1).title, "T9");
});

test("nobody knows the part or how much is cut: no part, and nothing cut, never a guess", () => {
  const nest = land(0, { ...quiet, driver: "running", running: [{ ...task(1), stage: null, work: null, ai: null, minutes: null }, { ...task(5), work: "carrier", ai: null }] });
  const { leaves } = nestOf(nest, { ...BOARD, parts: { ...READ, tasks: { 1: { part: "gone", cut: null }, 5: { part: "Dados", cut: null } }, done: [] } }, []);
  assert.deepEqual(leaves.map(({ part, work, ai, cut }) => [part, work, ai, cut]), [[null, null, null, 0], ["Dados", "carrier", null, 0]]);
});

test("the parts, and what is said when nobody could read them", () => {
  const of = (parts) => { const { parts: list, lost, nowhere } = nestOf(land(0, quiet), parts && { ...BOARD, parts }, []); return [list.length, lost.delivered, nowhere]; };
  assert.deepEqual(of(READ), [4, 4, "Sem lugar certo"]);
  assert.deepEqual(of(NO_GIT), [2, null, "Sem lugar certo"]);
  assert.equal(nestOf(land(0, quiet), { ...BOARD, parts: NO_GIT }, []).parts[0].delivered, null); // not 0
  assert.deepEqual(of(FIRST_LOOK), [0, null, "Lendo as partes"]);
  assert.deepEqual(of({ ...READ, reading: true }), [4, 4, "Sem lugar certo"]); // the header says that it is being read, and nobody is there who was not read
  assert.deepEqual(of({ ...FIRST_LOOK, reading: false, why: "no git" }), [0, null, "As partes não foram lidas"]);
  assert.deepEqual(of(null), [0, null, "Lendo as partes"]);
  assert.equal(nestOf(land(0, quiet), { error: "no folder" }, []).nowhere, "As partes não foram lidas");
});

test("while the parts are read, a nest has its chambers and only the tasks whose place is known", () => {
  const nest = land(0, { ...quiet, waits: [task(2, { kind: "label", questions: [] })], failed: [task(3, { why: "the disk" })], next: task(4) }), next = [task(4, { why: null }), task(5, { why: null })];
  const of = (parts, more = {}) => { const found = nestOf(nest, parts && { ...BOARD, next, parts: { ...READ, done: [], ...parts }, ...more }, []); return [found.reading, found.nowhere, ...told(found)]; };
  assert.deepEqual(of(null), [true, "Lendo as partes"]); // its board was not read
  const tasks = { 2: { cut: 1 }, 3: { part: null, cut: 0 }, 4: { part: "Telas", cut: 0 }, 5: { cut: 0 } };
  assert.deepEqual(of({ tasks, reading: true }), [true, "Sem lugar certo", "3 failed  0", "4 queued Telas 0"]);
  assert.deepEqual(of({ tasks: { ...tasks, 2: { part: "Dados", cut: 1 }, 5: { part: null, cut: 0 } } }), [false, "Sem lugar certo", "2 waits Dados 1", "3 failed  0", "4 queued Telas 0", "5 queued  0"]);
  const all = ["2 waits  1", "3 failed  0", "4 queued Telas 0", "5 queued  0"]; // nobody is left out
  assert.deepEqual(of({ tasks }), [false, "Sem lugar certo", ...all]); // GitHub did not name 2 and 5 yet: nothing failed
  assert.deepEqual(of({ tasks, why: "git timed out" }), [false, "As partes não foram lidas", ...all]);
  assert.deepEqual(of({ tasks }, { github: { at: null } }), [false, "As partes não foram lidas", ...all]); // GitHub never answered
  assert.deepEqual(of({ tasks: { 3: tasks[3], 4: tasks[4], 5: { part: null, cut: 0 } } }), [false, "Sem lugar certo", "3 failed  0", "4 queued Telas 0", "5 queued  0"]); // the board does not know 2 yet
  assert.deepEqual(told(nestOf(nest, { error: "no folder" }, [])), ["2 waits  0", "3 failed  0", "4 queued  0"]);
  const waits = { ...BOARD, delivered: [task(8)], parts: { ...READ, tasks: { 8: { cut: 1 } }, reading: true, done: [] } }, half = nestOf(land(0, quiet), waits, []);
  assert.deepEqual([partOf(half, waits, null).done, partOf(half, waits, null).reading], [[], true]);
});

test("a project without a driver: nobody runs, and what GitHub knows is there", () => {
  const nest = nestOf(land(0, { ...quiet, driver: "none", waits: [task(3, { kind: "label", questions: [] })] }), { ...BOARD, next: [task(1, { why: null })], delivered: [task(2)] }, []);
  assert.deepEqual(told(nest), ["3 waits  0", "1 queued  0"]);
  assert.equal(nest.parts.length, 4);
});

test("a replay is what runs, in place of the live one", () => {
  const nest = nestOf(land(0, { ...quiet, running: [task(1, { minutes: 3 })] }), { ...BOARD, replay: { issue: 9 }, running: [{ ...task(9), view: { minutes: 65, ai: "demo-1" } }] }, []);
  assert.deepEqual(told(nest), ["9 runs  0"]);
});

test("two that run have each their ants, their leaf and their place in the search", () => {
  const two = land(0, { ...quiet, driver: "running", running: [task(1, { work: "carrier", ai: "demo-1" }), task(2, { work: "gardener", ai: null })] });
  assert.deepEqual(plotsOf(placesOf([two], {}))[0].running, [{ work: "carrier", ai: "demo-1" }, { work: "gardener", ai: null }]);
  assert.deepEqual(told(nestOf(two, { ...BOARD, running: [task(1), task(2)] }, [])), ["1 runs  0", "2 runs  0"]);
  assert.deepEqual([tasksOf(two).map(({ issue, state }) => `${issue} ${state}`), runningOf(two)], [["1 runs", "2 runs"], 2]);
  assert.deepEqual([1, 2].map((issue) => stateOfTask(two, { ...BOARD, running: [task(1), task(2)] }, issue)), ["runs", "runs"]);
});

test("called: from the click until the driver answers, and never one that waits for its turn or was refused", () => {
  const act = (issue, state, code, more = {}) => ({ id: `a${issue}`, project: 0, issue, kind: "start", at: "", state, why: code && { code }, ...more });
  const acts = [act(1, "sent", "starting"), act(2, "sent", "in_line"), act(3, "sent", "waits_limit"), act(4, "refused", "github"), act(5, "done", null), act(6, "sent", "starting", { kind: "stop" }), act(7, "sent", "starting", { project: 1 }), act(8, "unknown", "no_sign")];
  assert.deepEqual(calledOf(acts, 0, null), [1]);
  assert.deepEqual(calledOf(acts, 0, { project: 0, issue: 9, act: null }), [1, 9]); // Python did not answer the click yet
  assert.deepEqual(calledOf(acts, 0, { project: 1, issue: 9, act: null }), [1]);
  assert.deepEqual(calledOf([], 0, { project: 0, issue: 9, act: act(9, "sent", "starting") }), [9]); // answered, and not in the list yet
  assert.deepEqual(calledOf([act(9, "sent", "waits_limit")], 0, { project: 0, issue: 9, act: act(9, "sent", "starting") }), []); // the list is newer
  const next = [task(1, { why: null }), task(2, { why: null })], nest = land(0, { ...quiet, failed: [task(3, { why: "the disk" })], waits: [task(4, { questions: [] })] });
  assert.deepEqual(told(nestOf(nest, { ...BOARD, next }, [2, 3, 4])), ["4 waits  0", "2 called  0", "3 called  0", "1 queued  0"]);
});

test("what a part has: who is there, by who needs the person first, and what was delivered", () => {
  const parts = { ...READ, tasks: { 1: { part: "Telas", cut: 0 }, 2: { part: "Telas", cut: 1 }, 3: { part: "Telas", cut: 0 }, 5: { part: "Telas", cut: 1 }, 6: { part: "Dados", cut: 1 } }, done: [] };
  const board = { ...BOARD, next: [task(3, { why: null })], delivered: [task(5), task(6), task(7)], parts };
  const nest = nestOf(land(0, { ...quiet, driver: "running", running: [{ ...task(1), work: null, ai: null }], waits: [task(2, { questions: [] })] }), board, []);
  const of = (id) => { const { name, delivered, here, done } = partOf(nest, board, id); return [name, delivered, here.map((one) => one.id), done?.map((one) => one.issue)]; };
  assert.deepEqual(of("Telas"), ["Telas", 31, [2, 1, 3], [5]]);
  assert.deepEqual(of(null), ["Sem lugar certo", 4, [], [7]]);
  assert.equal(partOf(nest, { ...board, delivered: null }, "Telas").done, null); // the ledger was not read
  assert.deepEqual([partOf(nest, board, "Telas").behind, partOf(nest, null, "Telas").behind], [false, null]);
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

test("a command that failed stays in sight between the folded ones, with the one that came after it", () => {
  const list = steps("said", "tool", "tool", "tool", "tool", "refused", "tool"), fail = (at, line) => { list[at].failed = { answer: "", line }; };
  fail(2, 3.5); // 3 ran at the same time
  fail(4, 4.5);
  assert.deepEqual(rowsOf(list, true).map(({ id, folded }) => [id, folded?.length]), [["0", undefined], ["1", 1], ["2", undefined], ["3", 1], ["4", undefined], ["5", 2]]);
  assert.deepEqual([2, 4, 1].map((at) => afterOf(list[at], list)?.id), ["6", "6", undefined]); // not one that failed too
  assert.equal(afterOf(list[2], list.slice(0, 5)), undefined); // nothing came yet
});

test("what came after a failed command is never one that was refused", () => {
  const after = (...lines) => {
    const list = lines.map(([kind, tool], at) => ({ id: `${at}`, at: "", kind, tool, text: "", failed: at ? null : { answer: "", line: 0.5 } }));
    return afterOf(list[0], list)?.id;
  };
  const failed = ["tool", "Read"], bash = ["tool", "Bash"], edit = ["tool", "Edit"], no = ["refused", "Bash"];
  assert.equal(after(failed, bash, no, edit), "3");
  assert.equal(after(failed, bash, edit, no), "2"); // two at once: the refusal is of the first
  assert.equal(after(failed, bash, no), undefined);
  assert.equal(after(failed, bash, bash, no), "1"); // the same tool again: the refusal is of the newest
});

test("a driver whose agent never speaks shows each step", () => {
  const list = steps("tool", "refused", "note", "tool");
  assert.deepEqual(rowsOf(list, false).map(({ step }) => step), list);
});

test("the stages have names in Portuguese, and one nobody knows stays as it came", () => {
  assert.deepEqual(["Author session", "Start 2", "Paint the door", "constructor"].map(stageOf), ["Construindo", "Início 2", "Paint the door", "constructor"]);
});
