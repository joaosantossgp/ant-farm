/** The card of a task, as React writes it. A click needs a browser; what it leaves is put where the card keeps it. */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

globalThis.window ??= new EventTarget(); // where Python will be
const ui = fileURLToPath(new URL("../ui/", import.meta.url)), of = createRequire(ui + "package.json"), can = existsSync(ui + "node_modules");
const vite = can && await import(pathToFileURL(of.resolve("vite")).href).then(({ createServer }) => createServer({ root: ui, configFile: ui + "vite.config.js", appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, ws: false, watch: null } }));
after(() => vite && vite.close());
const { Task } = can ? await vite.ssrLoadModule("/src/screens/Task.tsx") : {}, { idOf, keep } = can ? await vite.ssrLoadModule("/src/screens/Deeds.tsx") : {};
const { createElement } = can ? of("react") : {}, { renderToStaticMarkup } = can ? of("react-dom/server") : {}, skip = !can && "the page is not installed";

const now = new Date("2030-01-08T15:00:00Z");
const land = (index, more) => ({
  index, name: `P${index}`, repo: `example-org/p${index}`, about: null, driver: "idle", can_start: true, problem: null, cut: [], running: [], waits: [], failed: [], queued: 0, next: null, last: null, week: [], spent: { week: 0, week_share: 0, tasks: 0 },
  github: { at: now.toISOString(), failed: null, why: null, reading: false }, ...more,
});
const wait = (more) => ({ issue: 5, title: "Paint", kind: "stopped", since: "2030-01-08T10:00:00Z", pr: null, question: null, conversation: "c1", commit: null, ...more });
const run = { issue: 5, title: "Paint", stage: null, work: null, ai: null, minutes: 1 };
const board = (more) => ({ notices: [], stages: 9, needs: [], running: null, next: [], delivered: [], opened: null, replay: null, ...more });
const act = (more) => ({ id: "a1", project: 0, issue: 5, kind: "start", at: "2030-01-08T14:00:00Z", state: "sent", why: { code: "starting" }, ...more });
const card = (at, more) => renderToStaticMarkup(createElement(Task, { land: at, lands: [at], board: board(), issue: 5, now, acts: [], unread: null, onAct: () => {}, onAway: () => {}, ...more }));
const buttons = (html) => [...html.matchAll(/<button[^>]*>(.*?)<\/button>/gs)].map(([, words]) => words.replace(/<[^>]+>/g, ""));

test("the task 5 of a project has nothing of the task 5 of another", { skip }, () => {
  const [a, b] = [0, 1].map((index) => land(index, { waits: [wait()] }));
  keep(idOf(a, 5), { draft: { picked: null, text: "Only for A", of: null }, mine: { act: act({ state: "refused", why: { code: "driver_refused" } }), listed: false, moment: null } });
  assert.match(card(a), /O executor não aceitou.*Only for A/s);
  assert.doesNotMatch(card(b), /Only for A|O executor não aceitou/);
});

test("what Python said after the card closed is there when it opens again", { skip }, () => {
  const at = land(2, { waits: [wait()] });
  assert.doesNotMatch(card(at), /GitHub não respondeu/);
  keep(idOf(at, 5), { busy: "start" });
  assert.match(card(at), /disabled=""[^>]*>Só continuar/); // and meanwhile it cannot be asked twice
  keep(idOf(at, 5), { busy: null, mine: { act: act({ project: 2, state: "refused", why: { code: "github" } }), listed: false, moment: null } });
  assert.match(card(at), /O GitHub não respondeu, nada foi feito/);
});

test("what was written for one question is not sent to the next without a word", { skip }, () => {
  const [one, two] = ["10", "11"].map((hour) => ({ conversation: "c1", since: `2030-01-08T${hour}:00:00Z` })), at = land(5, { waits: [wait({ ...two, kind: "question", question: { text: "Another?", options: [], recommended: null, why: null } })] });
  const no = act({ project: 5, kind: "answer", state: "refused", why: { code: "changed" } }), lit = (html) => !/disabled=""[^>]*>(<svg.*?<\/svg>)?Responder/s.test(html);
  keep(idOf(at, 5), { draft: { picked: null, text: "For the first", of: one }, mine: { act: no, listed: false, moment: `waits ${one.since} false`, since: one.since } });
  const html = card(at);
  assert.match(html, /A pergunta agora é outra/);
  assert.ok(!lit(html) && buttons(html).includes("Mandar assim mesmo"));
  keep(idOf(at, 5), { draft: { picked: null, text: "For this one", of: two }, mine: null });
  assert.ok(lit(card(at)) && !/Mandar assim mesmo|agora é outra/.test(card(at)));
});

test("a task that runs can be stopped, unless a stop is on its way", { skip }, () => {
  const at = land(3, { driver: "running", running: [run] }), has = (more) => buttons(card(at, { acts: more ? [act({ project: 3, ...more })] : [] })).includes("Parar");
  assert.deepEqual([has(), has({ state: "unknown", why: { code: "no_sign" } }), has({ kind: "answer", why: { code: "waits_receipt" } }), has({ kind: "stop", why: { code: "waits_receipt" } })], [true, true, true, false]);
});

test("one in the line can leave it when it cannot start any more, and a project without a command says so", { skip }, () => {
  const next = (why) => ({ board: board({ next: [{ issue: 5, title: "Paint", kept: false, why }] }) }), line = act({ project: 4, why: { code: "in_line", front: null, ahead: 0 } });
  assert.ok(buttons(card(land(4, { queued: 1 }), { ...next("?"), acts: [line] })).includes("Tirar da vez"));
  const mute = card(land(4, { queued: 1, can_start: false }), next(null));
  assert.match(mute, /falta dizer ao app como abrir o executor/);
  assert.ok(!buttons(mute).includes("Começar") && !/quando você mandar/.test(mute));
});
