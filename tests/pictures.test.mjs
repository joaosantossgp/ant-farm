// What stands in for Python in the pictures of the page, and what counts as an error there. test_kit.py runs it; no browser is opened.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { faultOf, standIn, STATES } from "./stand_in.mjs";

const read = (name) => JSON.parse(readFileSync(new URL(`../ui/src/lib/${name}`, import.meta.url), "utf8")), EXAMPLE = read("land.example.json"), PARTS = read("parts.example.json").read, HOUR = "2030-01-08T15:00:00-03:00";
class FakeWorker extends EventTarget { postMessage() {} }
globalThis.window = { Date, Worker: FakeWorker };
globalThis.document = { fonts: { status: "loaded" } };
(0, eval)(`(${standIn})(${JSON.stringify(EXAMPLE)}, ${JSON.stringify(PARTS)}, "${HOUR}")`); // as text, as the browser gets it

test("the page hears the invented examples, at their hour", async () => {
  const { api } = window.pywebview;
  const got = await api.land({ stamp: null });
  assert.deepEqual(got, { ...EXAMPLE, stamp: got.stamp });
  const board = await api.read({ project: 0 });
  assert.deepEqual([board.repo, board.next[0].issue, board.delivered[0].issue], ["example-org/loja", 42, 37]);
  assert.deepEqual([board.parts.list, board.parts.tasks[41], board.parts.tasks[38].part, board.parts.done], [PARTS.list, { part: "Telas", cut: 0.4 }, "Dados", []]);
  assert.deepEqual((await api.read({ project: 9 })).next, []);
  assert.ok(Math.abs(new window.Date() - Date.parse(HOUR)) < 5000 && Math.abs(window.Date.now() - Date.parse(HOUR)) < 5000);
  assert.equal(new window.Date(0).getTime(), 0);
});

test("land, read and tasks answer only their stamp until something changes", async (t) => {
  const { api } = window.pywebview;
  t.after(() => window.turn(EXAMPLE));
  const land = await api.land({ stamp: null }), board = await api.read({ project: 0, opened: null, stamp: null }), list = await api.tasks({ project: 0, stamp: null });
  assert.deepEqual(await api.land({ stamp: land.stamp }), { stamp: land.stamp });
  assert.deepEqual(await api.read({ project: 0, opened: null, stamp: board.stamp }), { stamp: board.stamp });
  assert.deepEqual(await api.tasks({ project: 0, stamp: list.stamp }), { stamp: list.stamp });
  assert.equal((await api.read({ project: 0, opened: 41, stamp: board.stamp })).opened.issue, 41);
  window.turn({ ...EXAMPLE, projects: EXAMPLE.projects.map((one, i) => (i ? one : { ...one, next: null })) });
  const changed = await api.read({ project: 0, opened: null, stamp: board.stamp });
  assert.deepEqual([changed.next, (await api.land({ stamp: land.stamp })).projects[0].next], [[], null]);
  assert.notEqual(changed.stamp, board.stamp);
});

test("each state has a name for its file and words that prove it, and leaves the example as it was", async (t) => {
  const { window } = globalThis, answers = {};
  t.after(() => { globalThis.window = window; });
  for (const { name, change, fails, words } of STATES) {
    assert.match(name, /^[a-z-]+$/);
    assert.ok(words.length && words.every(Boolean), name);
    globalThis.window = { Date, Worker: FakeWorker };
    (0, eval)(`(${standIn})(${JSON.stringify(change ? change(EXAMPLE) : EXAMPLE)}, ${JSON.stringify(PARTS)}, "${HOUR}", ${JSON.stringify(fails ?? {})})`);
    answers[name] = globalThis.window.pywebview.api;
  }
  assert.equal(Object.keys(answers).length, STATES.length); // no name twice
  assert.deepEqual(EXAMPLE, read("land.example.json"));

  const landOf = async (name) => (await answers[name].land({})).projects;
  assert.deepEqual([(await landOf("no-project")).length, (await landOf("one-project")).length], [0, 1]);
  assert.ok((await landOf("github-silent-and-old")).every(({ github }) => github.failed && github.at < github.failed));
  await assert.rejects(answers["first-reading-failed"].land({}), /Access is denied/);
  await assert.rejects(answers["settings-not-kept"].settings({}), /was left as it is/);
  const { needs, opened } = await answers["ready-to-let-in"].read({ project: 3, opened: 98 });
  assert.deepEqual([needs.map(({ issue, pr }) => [issue, pr]), opened.issue], [[[98, 99]], 98]);
  assert.deepEqual((await answers.structure.tree({ project: 0, stamp: null })).unread, [{ kind: "saved", issue: 42 }]);
});

test("the invented tree says only its stamp until the land changes, and only inside the part that grew", async (t) => {
  const { api } = window.pywebview, root = await api.tree({ project: 0, stamp: null }), telas = await api.tree({ project: 0, part: "Telas", path: "Telas", stamp: null });
  t.after(() => window.turn(EXAMPLE));
  assert.deepEqual([root.folders.map(({ path }) => path), root.files.length, telas.files.length, root.unread], [["Telas", "Dados", "Relatórios", ""], 1, 300, []]);
  assert.deepEqual(await api.tree({ project: 0, part: "Telas", path: "Telas", stamp: telas.stamp }), { stamp: telas.stamp });
  window.turn({ ...EXAMPLE, grew: true });
  assert.deepEqual(await api.tree({ project: 0, stamp: root.stamp }), { stamp: root.stamp });
  assert.equal((await api.tree({ project: 0, part: "Telas", path: "Telas", stamp: telas.stamp })).files.at(-1).name, "porta-nova.tsx");
});

test("a question with no answer is an error, and not only a line on the screen", async (t) => {
  const said = t.mock.method(console, "error", () => {});
  await assert.rejects(window.pywebview.api.unheard({}));
  assert.match(said.mock.calls[0].arguments[0], /no answer for "unheard"/);
});

test("the drawing rests half a second after its last job, and not before the first", (t) => {
  let now = 10_000;
  t.mock.method(performance, "now", () => now);
  assert.equal(window.resting(), false);
  const worker = new window.Worker("invented");
  worker.postMessage("one");
  now += 1000;
  assert.equal(window.resting(), false);
  worker.dispatchEvent(new Event("message"));
  assert.equal(window.resting(), false);
  now += 501;
  assert.equal(window.resting(), true);
  window.stir();
  assert.equal(window.resting(), false);
});

test("an error of a worker is said, also when the page handles it, and ends its job", (t) => {
  let now = 20_000;
  t.mock.method(performance, "now", () => now);
  const said = t.mock.method(console, "error", () => {}), worker = new window.Worker("invented");
  worker.addEventListener("error", (event) => event.preventDefault());
  for (const message of ["Uncaught Error: broken", undefined]) {
    worker.postMessage("one");
    worker.dispatchEvent(Object.assign(new Event("error", { cancelable: true }), { message }));
  }
  assert.deepEqual(said.mock.calls.map((call) => call.arguments[0]), ["Uncaught Error: broken", "a worker did not start"]);
  now += 501;
  assert.equal(window.resting(), true);
});

test("what is an error of the page, and what is not", () => {
  const entry = (level, text, url) => ["Log.entryAdded", { entry: { level, text, url } }], said = (type) => ["Runtime.consoleAPICalled", { type, args: [{ value: "a" }, { description: "Error: b" }] }];
  assert.equal(faultOf("Runtime.exceptionThrown", { exceptionDetails: { text: "Uncaught", exception: { description: "Error: broken" } } }), "Error: broken");
  assert.equal(faultOf("Runtime.exceptionThrown", { exceptionDetails: { text: "Uncaught" } }), "Uncaught");
  assert.equal(faultOf(...said("error")), "a Error: b");
  assert.equal(faultOf(...entry("error", "refused", "http://127.0.0.1/a.js")), "refused http://127.0.0.1/a.js");
  for (const event of [said("log"), entry("warning", "slow"), entry("error", "refused", "http://127.0.0.1/favicon.ico"), ["Page.loadEventFired", {}]]) assert.equal(faultOf(...event), null);
});
