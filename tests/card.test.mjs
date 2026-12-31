/** The card of a task and the words of a nest, as React writes them. A click needs a browser; what it leaves is put where the card keeps it. */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

globalThis.window ??= new EventTarget(); // where Python will be
const ui = fileURLToPath(new URL("../ui/", import.meta.url)), of = createRequire(ui + "package.json"), can = existsSync(ui + "node_modules");
const vite = can && await import(pathToFileURL(of.resolve("vite")).href).then(({ createServer }) => createServer({ root: ui, configFile: ui + "vite.config.js", appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, ws: false, watch: null } }));
after(() => vite && vite.close());
const { Task } = can ? await vite.ssrLoadModule("/src/screens/Task.tsx") : {}, { Ended, idOf, keep } = can ? await vite.ssrLoadModule("/src/screens/Deeds.tsx") : {}, { EMPTY, pick } = can ? await vite.ssrLoadModule("/src/lib/interview.ts") : {};
const { LeafName, More, PartName, Tag } = can ? await vite.ssrLoadModule("/src/components/Tag.tsx") : {}, { PartPanel, Queue } = can ? await vite.ssrLoadModule("/src/screens/Queue.tsx") : {}, { keep: keepIdea, Told } = can ? await vite.ssrLoadModule("/src/screens/Ideas.tsx") : {}, { List, One } = can ? await vite.ssrLoadModule("/src/screens/Reports.tsx") : {};
const dayOf = can ? (await vite.ssrLoadModule("/src/lib/day.ts")).dayOf : null, { Folded, List: DayList } = can ? await vite.ssrLoadModule("/src/screens/Day.tsx") : {};
const { default: Steps, goesOn } = can ? await vite.ssrLoadModule("/src/screens/Steps.tsx") : {}, { createElement } = can ? of("react") : {}, { renderToStaticMarkup } = can ? of("react-dom/server") : {}, skip = !can && "the page is not installed";

const now = new Date("2030-01-08T15:00:00Z");
const land = (index, more) => ({
  index, name: `P${index}`, repo: `example-org/p${index}`, about: null, driver: "idle", can_start: true, problem: null, cut: [], running: [], waits: [], failed: [], queued: 0, next: null, last: null, week: [], spent: { week: 0, week_share: 0, tasks: 0 }, usual: { minutes: null, week_share: null },
  github: { at: now.toISOString(), failed: null, why: null, reading: false }, ...more,
});
const wait = (more) => ({ issue: 5, title: "Paint", kind: "stopped", since: "2030-01-08T10:00:00Z", pr: null, questions: [], request: null, lacks: [], returns: false, why: null, conversation: "c1", commit: null, ...more });
const draft = (of, text, picked = null) => ({ said: [{ picked, text, taken: false }], at: null, of });
const run = { issue: 5, title: "Paint", stage: null, work: null, ai: null, effort: null, choosing: false, minutes: 1 };
const board = (more) => ({ notices: [], stages: 9, needs: [], running: [], next: [], delivered: [], opened: null, replay: null, parts: { reading: false }, ...more });
const act = (more) => ({ id: "a1", project: 0, issue: 5, kind: "start", at: "2030-01-08T14:00:00Z", state: "sent", why: { code: "starting" }, ...more });
const card = (at, more) => renderToStaticMarkup(createElement(Task, { land: at, lands: [at], board: board(), issue: 5, now, acts: [], unread: null, onAct: () => {}, onAway: () => {}, ...more }));
const buttons = (html) => [...html.matchAll(/<button(?![^>]*data-close)[^>]*>(.*?)<\/button>/gs)].map(([, words]) => words.replace(/<[^>]+>/g, ""));

test("the task 5 of a project has nothing of the task 5 of another", { skip }, () => {
  const [a, b] = [0, 1].map((index) => land(index, { waits: [wait()] }));
  keep(idOf(a, 5), { draft: draft(null, "Only for A"), mine: { act: act({ state: "refused", why: { code: "driver_refused" } }), listed: false, moment: null } });
  assert.match(card(a), /O executor não aceitou.*Only for A/s);
  assert.doesNotMatch(card(b), /Only for A|O executor não aceitou/);
});

test("what Python said after the card closed is there when it opens again", { skip }, () => {
  const at = land(2, { waits: [wait()] });
  assert.doesNotMatch(card(at), /GitHub não respondeu/);
  keep(idOf(at, 5), { busy: "start" });
  assert.match(card(at), /disabled=""[^>]*>(?:(?!<button).)*Tentar de novo/s); // and meanwhile it cannot be asked twice
  keep(idOf(at, 5), { busy: null, mine: { act: act({ project: 2, state: "refused", why: { code: "github" } }), listed: false, moment: null } });
  assert.match(card(at), /O GitHub não respondeu, nada foi feito/);
});

test("how a task ended stays said after it left the screen, until it waits again", { skip }, () => {
  const no = (code, more) => act({ project: 11, kind: "let_in", state: "refused", why: { code }, ...more }), gone = land(11), id = idOf(gone, 5), moment = "waits 2030-01-08T10:00:00Z ";
  for (const [code, words] of [["merged", /Já entrou, não precisa mais do seu sim/], ["not_open", /A tarefa já foi fechada, sem entrega/], ["pr_closed", /A entrega dela já foi fechada/]]) {
    keep(id, { mine: { act: no(code), listed: false, moment } });
    assert.match(card(gone), words);
  }
  assert.doesNotMatch(card(land(11, { can_start: false, waits: [wait()] })), /já foi fechada/); // it asks something again
  keep(id, { mine: { act: no("changed"), listed: false, moment } });
  assert.doesNotMatch(card(gone), /Mudou desde/);
  keep(id, { mine: { act: act({ project: 11, kind: "let_in", why: { code: "in_line", front: null, ahead: 0 } }), listed: true, moment: null } });
  assert.match(card(gone, { acts: [no("merged")] }), /Já entrou/); // it waited in the line, and no card was open when its turn came
});

test("a task that was delivered does not say an older ending too", { skip }, () => {
  const at = (hour) => `2030-01-08T${hour}:00:00Z`, past = { issue: 5, title: "Paint", at: at(13) }, listed = { ...past, group: "done", why: null };
  for (const kind of ["let_in", "answer", "start"]) for (const code of ["merged", "not_open", "pr_closed"]) for (const hour of [10, 14]) {
    const acts = [act({ project: 15, kind, at: at(hour), state: "refused", why: { code } })], ends = /Já entrou|já foi fechada/;
    assert.match(card(land(15), { acts }), ends);
    for (const html of [card(land(15, { last: past }), { acts }), card(land(15), { acts, listed, listedAt: at(14) })]) {
      assert.match(html, /Pronta há 2 h/);
      assert.doesNotMatch(html, ends);
    }
  }
});

test("where nothing else says that it was delivered, a refusal for that still does, and an older ending does not", { skip }, () => {
  const at = land(16, { last: { issue: 5, title: "Paint", at: "2030-01-08T14:10:00Z" } }); // after the click
  const ended = (code) => renderToStaticMarkup(createElement(Ended, { land: at, lands: [at], board: board(), issue: 5, now, acts: [act({ project: 16, kind: "let_in", state: "refused", why: { code } })] }));
  assert.match(ended("merged"), /Já entrou, não precisa mais do seu sim/);
  for (const code of ["not_open", "pr_closed"]) assert.equal(ended(code), "");
});

test("why a start was refused is on the card whatever the task is by now, until it is delivered", { skip }, () => {
  const no = (code) => ({ acts: [act({ project: 12, state: "refused", why: { code } })] }), at = land(12);
  const delivered = (at) => board({ delivered: [{ issue: 5, title: "Paint", pr: 9, at, how: null, minutes: 1, published: { state: "unknown" } }] });
  assert.match(card(at, no("not_ready")), /Ainda não está marcada como pronta para começar/); // in no list
  assert.match(card(at, { ...no("too_old"), board: board({ next: [{ issue: 5, title: "Paint", kept: false, why: "blocked by #2" }] }) }), /Ficou um dia na vez e saiu dela/);
  assert.doesNotMatch(card(at, no("taken_back")), /Você tirou da vez/);
  assert.match(card(at, { ...no("too_old"), board: delivered("2030-01-08T13:00:00Z") }), /Ficou um dia/); // before the click
  assert.doesNotMatch(card(at, { ...no("too_old"), board: delivered("2030-01-08T14:30:00Z") }), /Ficou um dia/);
});

test("what was written for one question is not sent to the next without a word", { skip }, () => {
  const question = { text: "Another?", options: [], recommended: null, why: null };
  const [one, two] = ["10", "11"].map((hour) => ({ conversation: "c1", since: `2030-01-08T${hour}:00:00Z`, questions: [question] })), at = land(5, { waits: [wait({ ...two, kind: "question" })] });
  const no = act({ project: 5, kind: "answer", state: "refused", why: { code: "changed" } }), lit = (html) => !/disabled=""[^>]*>(<svg.*?<\/svg>)?Responder/s.test(html);
  keep(idOf(at, 5), { draft: draft(one, "For the first"), mine: { act: no, listed: false, moment: `waits ${one.since} false`, since: one.since } });
  const html = card(at);
  assert.match(html, /A pergunta agora é outra/);
  assert.ok(!lit(html) && buttons(html).includes("Mandar assim mesmo"));
  keep(idOf(at, 5), { draft: draft(two, "For this one"), mine: null });
  assert.ok(lit(card(at)) && !/Mandar assim mesmo|agora é outra/.test(card(at)));
  // in a comment: the label stays on, so only the question tells one from the other
  const asks = (text, meaning = "It is made") => wait({ kind: "question", conversation: null, questions: [{ ...question, text, options: [{ name: "Aceitar", meaning }] }] }), on = land(12, { waits: [asks("Keep B?")] });
  for (const [of, same] of [[asks("Keep A?"), false], [asks("Keep B?", "It is closed"), false], [asks("Keep B?"), true]]) {
    keep(idOf(on, 5), { draft: draft(of, "", "Aceitar") });
    assert.deepEqual([lit(card(on)), /A pergunta agora é outra.*Mandar assim mesmo/s.test(card(on))], [same, !same]);
  }
});

test("a question of a task without a run has its options", { skip }, () => {
  const question = { text: "Keep the idea?\n\nIt is a blue door.", options: [{ name: "Aceitar", meaning: "It is made" }, { name: "Recusar", meaning: "It is closed" }], recommended: "Aceitar", why: null };
  const asks = wait({ kind: "question", questions: [question], conversation: null }), html = card(land(11, { can_start: false, driver: "none", waits: [asks] }));
  assert.match(html, /Keep the idea\?.*Aceitar.*It is made.*Recomendada.*Recusar.*It is closed.*Outra resposta/s);
  assert.doesNotMatch(html, /Marcada para você|Pergunta 1 de|Próxima|Decidir o resto|Responder/); // a click on an option is the answer
});

test("of several questions the card has one, and only the last one sends", { skip }, () => {
  const question = (text) => ({ text, options: ["Azul", "Verde"].map((name) => ({ name, meaning: `It is ${name}` })), recommended: "Azul", why: null });
  const asks = wait({ kind: "question", conversation: null, questions: ["Door?", "Wall?", "Roof?"].map(question) }), at = land(14, { can_start: false, driver: "none", waits: [asks] }), acts = (html) => buttons(html).filter((words) => ["Anterior", "Próxima", "Decidir o resto", "Responder", "Mandar assim mesmo"].includes(words));
  const show = (draft, on = at) => { keep(idOf(at, 5), { draft }); return card(on); };
  const first = show(EMPTY), one = pick(EMPTY, asks, "Verde"), second = show(one), third = show(pick(one, asks, "Azul")), full = pick(pick(one, asks, "Azul"), asks, "Verde");
  assert.match(first, /Pergunta 1 de 3.*Door\?/s);
  assert.doesNotMatch(first, /Wall\?|Roof\?/);
  assert.deepEqual(acts(first), ["Decidir o resto"]); // nothing was said yet, and a click on an option brings the next one
  assert.match(second, /Pergunta 2 de 3.*Wall\?/s);
  assert.deepEqual(acts(second), ["Anterior", "Decidir o resto"]);
  assert.deepEqual(acts(third), ["Anterior", "Decidir o resto"]);
  assert.deepEqual(acts(show(full)), ["Anterior", "Responder"]);
  assert.doesNotMatch(card(at), /disabled=""/);
  // on its way: nothing of it changes, by the click alone or by the list of acts
  const sent = act({ project: 14, kind: "answer" }), still = (html) => !buttons(html).includes("Anterior") && html.match(/<button[^>]*aria-pressed[^>]*>/g).every((button) => button.includes('disabled=""'));
  assert.ok(!still(card(at)) && still(card(at, { acts: [sent] })));
  for (const more of [{ busy: "answer" }, { busy: null, mine: { act: sent, listed: false, moment: null } }]) {
    keep(idOf(at, 5), more);
    assert.ok(still(card(at)));
  }
  keep(idOf(at, 5), { mine: null });
  // others in their place: from the first again, and nothing goes without a word
  const others = show(full, land(14, { can_start: false, driver: "none", waits: [{ ...asks, questions: ["Lamp?", "Bell?"].map(question) }] }));
  assert.match(others, /Pergunta 1 de 2.*Lamp\?.*As perguntas agora são outras/s);
  assert.deepEqual(acts(others), ["Próxima"]);
});

test("an answer that waits for the driver can be tried again without its text, and what keeps it there is said", { skip }, () => {
  const see = (because, more) => card(land(9, { waits: [wait()], ...more }), { acts: [act({ project: 9, kind: "answer", why: { code: "waits_driver", because } })] });
  assert.equal(buttons(see(null))[0], "Tentar agora");
  assert.match(see(null), /Resposta guardada, vai quando o executor abrir de novo; se você tentar agora, espera a vez por até um dia/);
  assert.match(see("run_unreadable", { waits: [], problem: "the disk is away" }), /ainda não foi\. O que ficou guardado dela não pôde ser lido/);
  const mute = see("no_driver", { can_start: false });
  assert.match(mute, /ainda não foi\. Este projeto não tem executor aqui/);
  assert.ok(!buttons(mute).includes("Tentar agora"));
});

test("each of two that run has its own card", { skip }, () => {
  const at = land(3, { driver: "running", running: [run, { ...run, issue: 6, title: "Sand", minutes: 40 }] });
  const view = (number, name) => ({ stage: { number, name } }), both = board({ running: [{ issue: 5, title: "Paint", view: view(4, "Author session"), estimate: null }, { issue: 6, title: "Sand", view: view(9, "Merge"), estimate: null }] });
  assert.match(card(at, { board: both }), /Paint.*Etapa 4 de 9/s);
  assert.match(card(at, { board: both, issue: 6 }), /Sand.*40 min.*Etapa 9 de 9/s);
});

test("a task that runs can be stopped, unless a stop is on its way", { skip }, () => {
  const at = land(3, { driver: "running", running: [run] }), has = (more) => buttons(card(at, { acts: more ? [act({ project: 3, ...more })] : [] })).includes("Parar");
  assert.deepEqual([has(), has({ state: "unknown", why: { code: "no_sign" } }), has({ kind: "answer", why: { code: "waits_receipt" } }), has({ kind: "stop", why: { code: "waits_receipt" } })], [true, true, true, false]);
});

test("a start with no limit left waits for the renewal, and nothing looks like a fault", { skip }, () => {
  const at = land(6, { queued: 1 }), queue = board({ next: [{ issue: 5, title: "Paint", kept: false, why: null }] }), until = new Date(2030, 0, 9, 1, 10).toISOString();
  const waits = (until) => card(at, { board: queue, acts: [act({ project: 6, why: { code: "waits_limit", until } })] });
  assert.match(waits(until), />Começa às 01:10, quando o limite renovar</);
  assert.match(waits(null), />Começa quando o limite renovar</);
  for (const html of [waits(until), waits(null)]) {
    assert.ok(buttons(html).includes("Tirar da vez") && !buttons(html).some((words) => words.startsWith("Começar")));
    assert.doesNotMatch(html, /text-bad|border-bad|role="alert"/);
  }
  assert.doesNotMatch(card(at, { board: queue, acts: [act({ project: 6, state: "refused", why: { code: "limit_far" } })] }), /text-bad|role="alert"/);
});

test("before the click the button says that the start would wait for the limit", { skip }, () => {
  const queue = board({ next: [{ issue: 5, title: "Paint", kept: false, why: null }] }), at = (limited, more) => card(land(7, { queued: 1, limited, ...more }), { board: queue });
  const soon = { until: new Date(2030, 0, 9, 1, 10).toISOString() }, far = { until: new Date(2030, 0, 12, 16, 0).toISOString() };
  assert.deepEqual([null, soon, { until: null }, far].map((limited) => buttons(at(limited))[0]), ["Começar", "Começar às 01:10", "Começar quando renovar", "Começar"]);
  assert.match(at(soon), /aceitava na última recusa\. Se isso não mudou, fica na vez e começa quando ele renovar/);
  assert.match(at(far), /só renova sábado, 16:00\. Se isso não mudou, antes disso não começa/);
  assert.doesNotMatch(at(null), /O limite passou/);
  assert.ok(buttons(at(soon, { failed: [{ issue: 5, title: "Paint", why: "the disk is full" }] })).includes("Tentar de novo às 01:10"));
});

test("one in the line can leave it when it cannot start any more, and a project without a command says so", { skip }, () => {
  const next = (why) => ({ board: board({ next: [{ issue: 5, title: "Paint", kept: false, why }] }) }), line = act({ project: 4, why: { code: "in_line", front: null, ahead: 0 } });
  assert.ok(buttons(card(land(4, { queued: 1 }), { ...next("?"), acts: [line] })).includes("Tirar da vez"));
  const mute = card(land(4, { queued: 1, can_start: false }), next(null));
  assert.match(mute, /falta dizer ao app como abrir o executor/);
  assert.ok(!buttons(mute).includes("Começar") && !/quando você mandar/.test(mute));
});

test("a task that can start says what the past ones took, and no other task does", { skip }, () => {
  const queue = (why) => ({ board: board({ next: [{ issue: 5, title: "Paint", kept: false, why }] }) }), range = (low, high, tasks = 23) => ({ low, high, tasks });
  const says = (minutes, week_share) => card(land(10, { queued: 1, usual: { minutes, week_share } }), queue(null)).match(/<p class="text-note text-soft">((?:Costuma|Ainda não dá)[^<]*)</)?.[1];
  assert.equal(says(range(12.4, 31.2), range(0.012, 0.031)), "Costuma levar de 12 a 31 min e usar cerca de 1% a 3% da semana, pela conta de 23 passadas.");
  assert.equal(says(range(14, 72.5), null), "Costuma levar de 14 min a 1 h 13, pela conta de 23 passadas.");
  assert.equal(says(null, range(0.004, 0.02)), "Costuma usar até cerca de 2% da semana, pela conta de 23 passadas.");
  assert.equal(says(range(0.2, 0.4), range(0.001, 0.004)), "Costuma levar cerca de 1 min e usar menos de 1% da semana, pela conta de 23 passadas.");
  assert.equal(says(range(12, 31), range(0.02, 0.021, 20)), "Costuma levar de 12 a 31 min, pela conta de 23 passadas, e usar cerca de 2% da semana, pela conta de 20.");
  assert.equal(says(null, null), "Ainda não dá para dizer quanto leva");
  const usual = { minutes: range(12, 31), week_share: null }, last = { issue: 5, title: "Paint", at: now.toISOString() };
  for (const html of [card(land(10, { usual }), queue("blocked by #4")), card(land(10, { usual, can_start: false }), queue(null)), card(land(10, { usual, last })),
    ...[{ waits: [wait()] }, { driver: "running", running: [run] }, { failed: [{ issue: 5, title: "Paint", why: "the disk is full" }] }].map((more) => card(land(10, { usual, ...more }), queue(null)))]) assert.doesNotMatch(html, /Costuma|quanto leva/);
});

test("the AI of a task that runs is on its card, also when nobody named it", { skip }, () => {
  const says = (ai, more) => card(land(8, { driver: "running", running: [{ ...run, ai, ...more }] }));
  assert.match(says("demo-1"), />Trabalho não informado · demo-1 · 1 min</);
  assert.match(says(null), />Trabalho não informado · IA não informada · 1 min</);
  assert.match(says(null, { choosing: true }), />Trabalho não informado · Escolhendo a IA · 1 min</);
  assert.match(says("gemini-4-neon-high", { work: "carrier", effort: "high", minutes: 3 }), />Constrói · Gemini 4 Neon · esforço alto · 3 min</);
});

test("the tag of a task and the panel of its part say the same AI", { skip }, () => {
  const part = (leaf) => createElement(PartPanel, { driver: "running", now, onTask: none, part: { name: "Screens", delivered: 0, here: [leaf], done: [], behind: null, reading: false } });
  for (const [more, words] of [[{ ai: "gemini-4-neon-high" }, "construindo · Gemini 4 Neon"], [{ choosing: true }, "construindo · Escolhendo a IA"], [{}, "construindo · IA não informada"]]) {
    const one = leaf({ state: "runs", work: "carrier", ...more });
    for (const drawn of [createElement(Tag, { leaf: one, picked: false, onOpen: none, onPoint: none }), part(one)]) assert.ok(said(renderToStaticMarkup(drawn)).includes(words), words);
  }
});

test("a task in no list may be new, and is never said to be closed", { skip }, () => {
  // the list of all the tasks may not have been read, or be older than the task
  for (const listedAt of [null, now.toISOString()]) assert.match(card(land(13), { listedAt }), /Não está entre as tarefas lidas aqui: pode ser nova e ainda sem plano, ou já/);
});

test("the stage where the agent last spoke stays open when a later one begins, with its last sentence as the newest", { skip }, () => {
  const at = now.toISOString(), stage = (number, ...steps) => ({ id: `s${number}`, number, name: `Stage ${number}`, at, until: null, steps: steps.map(([kind, text], place) => ({ id: `${number}.${place}`, at, kind, tool: kind === "tool" ? "Read" : null, text })) });
  const spoke = [stage(3, ["said", "Before"]), stage(4, ["said", "Earlier"], ["tool", "a.py"], ["thought", "The last one"])], see = (...stages) => renderToStaticMarkup(createElement(Steps, { stages }));
  const html = see(...spoke, stage(5, ["note", "212 tests"]));
  assert.match(html, /Earlier.*1 comando.*text-lead[^>]*>(<svg.*?<\/svg>)<span class="sr-only">Pensamento: <\/span>The last one.*212 tests/s);
  assert.doesNotMatch(html, /Before|a\.py/); // an older stage is closed, and the commands are folded
  assert.equal(html.match(/text-lead/g).length, 1);
  assert.match(see(stage(4, ["tool", "a.py"])), /<b[^>]*>Read <\/b>a\.py/); // nobody speaks: each step
  assert.match(html, /<button[^>]*data-group="true" aria-expanded="false"/); // how `goesOn` finds a group
});

test("a step that failed says so and is closed, whether the agent speaks or not, and one that nobody says failed is as any other", { skip }, () => {
  const at = now.toISOString(), step = (id, kind, failed = null) => ({ id, at, kind, tool: kind === "tool" ? "Bash" : null, text: `<i>${id}</i>`, failed });
  const see = (...steps) => renderToStaticMarkup(createElement(Steps, { stages: [{ id: "s", number: 4, name: "Stage", at, until: null, steps }] })), failed = { answer: "No brush", line: 3 };
  for (const more of [[], [step("1", "said")]]) {
    const html = see(...more, step("2", "tool", failed), step("4", "tool"));
    assert.match(html, /<button[^>]*data-group="true" aria-expanded="false"[^>]*title="Bash &lt;i&gt;2&lt;\/i&gt;"[^>]*>(<svg.*?<\/svg>)<b[^>]*>Falhou<\/b>/);
    assert.doesNotMatch(html, /No brush|Depois|<i>/);
    assert.doesNotMatch(see(...more, step("2", "tool"), step("4", "tool")), /Falhou/);
  }
});

test("the list goes on to its end only after a click, with the end in sight and no group open", { skip }, () => {
  const list = (reading, left = 0) => ({ scrollHeight: 200 + left, scrollTop: 0, clientHeight: 200, querySelector: (what) => (reading && what === '[data-group][aria-expanded="true"]' ? {} : null) });
  assert.equal(goesOn(list(true), false), false); // a new stage opens by itself while a group is read
  assert.equal(goesOn(list(false), false), false); // nobody reads: the thread follows without help
  assert.equal(goesOn(list(true), true), false); // one of two groups closes, the other is still read
  assert.equal(goesOn(list(false), true), true); // the last group, or a stage, closes by hand
  assert.equal(goesOn(list(false, 40), true), false); // the end is not in sight
});

test("the card of a task with a name in Portuguese: its sentence, and the title of the issue only in the details", { skip }, () => {
  const named = { title: "Cor da porta", original: "Pick a color" }, at = land(20, { waits: [wait({ ...named, named: true, kind: "label", conversation: null })] });
  const html = (more) => card(at, { board: board({ needs: [{ issue: 5, ...named, kind: "label", why: null, comment: null, outsider: null, change: null, says: null, body: "### Em português\n\nCor da porta\n\n### Outcome\n\nIt is blue.", ...more }] }) });
  assert.match(html({ says: "Você escolhe a cor." }), /Cor da porta<\/h2>.*Você escolhe a cor\./s);
  for (const says of ["Você escolhe a cor.", null]) assert.doesNotMatch(html({ says }), /It is blue|Pick a color/);
  assert.match(html({ says: "<b>x</b>" }), /&lt;b&gt;x&lt;\/b&gt;/);
});

test("the proof before the yes names the parts and no path, comes before the words and the buttons, and its files are in the details", { skip }, async () => {
  const { Explained, Proof, ProofWhole } = await vite.ssrLoadModule("/src/screens/Request.tsx"), { requestOf } = await vite.ssrLoadModule("/src/lib/request.ts"), draw = (part, given) => renderToStaticMarkup(createElement(part, given));
  const parts = ["Telas", "Dados", "Avisos", "Loja", null].map((name, place) => ({ name, files: [{ path: `src/p${place}/a.ts`, lines: 50 - place }] })), head = "a1";
  const given = { change: { parts, checks: [{ name: "tests", state: "failed" }], why: null }, review: { head, points: [{ text: "<b>x</b>", fixed: false }] }, commit: head, tight: 0 };
  const short = draw(Proof, given), whole = draw(ProofWhole, given);
  assert.equal(said(short), "Telas 50 linhas Dados 49 linhas Avisos 48 linhas Loja 47 linhas e mais 1 parte A conferência falhou A revisão deixou 1 ponto em aberto");
  assert.match(said(draw(Proof, { ...given, tight: 2 })), /^Telas 50 linhas Dados 49 linhas e mais 3 partes /);
  assert.doesNotMatch(short, /src\//);
  assert.match(said(whole), /^Telas src\/p0\/a\.ts 50 linhas .*Resto do projeto src\/p4\/a\.ts 46 linhas Conferências tests falhou O que a revisão achou &lt;b&gt;x&lt;\/b&gt; em aberto$/);
  const silent = draw(Proof, { ...given, change: { parts: null, checks: null, why: "no network" }, review: null });
  assert.equal(said(silent), "As partes que mudaram não foram lidas Conferências não lidas: GitHub não respondeu Ninguém anotou a revisão");
  assert.match(silent, /title="Conferências não lidas: GitHub não respondeu\nno network"/); // what is cut is whole under the pointer
  const green = wait({ kind: "green", pr: 9, commit: head, request: { what: "A porta.", changes: null, otherwise: null, pictures: [{ file: "a.png", name: "Agora", spot: null }] } });
  const all = (big) => said(draw(Explained, { ask: requestOf(green, { can: {} }), of: { project: 0, issue: 5 }, big, tight: 0, proof: "PROOF" }));
  for (const big of [true, false]) assert.match(all(big), /Abrindo a foto.*PROOF.*O que é/s);
});

test("the proof is on its way only where a yes can be given", { skip }, () => {
  const green = wait({ kind: "green", pr: 9, commit: "a1", review: null }), at = land(60, { waits: [green] }), need = { issue: 5, title: "Paint", kind: "green", change: { title: "Paint", body: "" }, comment: null, outsider: null };
  const sees = (at, need) => { const html = card(at, { board: board({ needs: [need] }) }); return [html.includes("Lendo o que mudou"), buttons(html).some((words) => words.startsWith("Pode entrar"))]; };
  assert.deepEqual([sees(at, need), sees(at, { ...need, change: null }), sees(land(60, { waits: [{ ...green, commit: null }] }), need)], [[true, true], [false, false], [false, false]]);
});

// ---- The words of a nest
const none = () => {}, leaf = (more) => ({ id: 5, title: "Paint", part: "Screens", state: "queued", work: null, ai: null, cut: 0, ...more }), said = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const labels = (html) => [...html.matchAll(/aria-label="([^"]*)"/g)].map(([, words]) => words);

test("a part says how much was delivered, and never a zero for what nobody counted", { skip }, () => {
  const name = (more) => renderToStaticMarkup(createElement(PartName, { name: "Screens", delivered: 31, tasks: 0, open: false, onOpen: none, ...more })), of = (more) => [said(name(more)), labels(name(more))[0]];
  assert.deepEqual(of({ tasks: 2 }), ["Screens 31", "Screens, 31 entregas, 2 tarefas"]);
  assert.deepEqual(of({ delivered: 0, tasks: 1 }), ["Screens 0", "Screens, 0 entregas, 1 tarefa"]);
  assert.deepEqual(of({ delivered: null }), ["Screens ?", "Screens, entregas não lidas"]);
  assert.deepEqual(of({ name: "Sem lugar certo", delivered: 0, lost: true }), ["Sem lugar certo", "Sem lugar certo"]);
  assert.deepEqual(of({ name: "Telas", delivered: null, reading: true }), ["Telas", "Telas"]); // no "?" while it is read
});

test("each task of a nest is a button with its name and its state, a leaf outside too", { skip }, () => {
  const of = (part, more) => renderToStaticMarkup(createElement(part, { leaf: leaf(more), picked: false, onOpen: none, onPoint: none }));
  assert.deepEqual(labels(of(LeafName)), ["Paint: na fila"]);
  assert.deepEqual(labels(of(LeafName, { state: "called" })), ["Paint: a vigia foi ver"]);
  assert.deepEqual(["waits", "failed", "runs"].map((state) => labels(of(Tag, { state }))[0]), ["Paint: espera você", "Paint: parou", "Paint: rodando"]);
  assert.match(said(of(Tag, { state: "runs", work: "scout", ai: "claude-opus-5-6" })), /pesquisando · Opus 5\.6/);
});

test("where there is room for one name only, the others are counted, and a click shows them all", { skip }, () => {
  const html = renderToStaticMarkup(createElement(More, { leaves: [leaf({ state: "waits" }), leaf({ title: "Door", state: "runs" })], onOpen: none }));
  assert.deepEqual([said(html), labels(html)[0]], ["mais 2", "mais 2: Paint, espera você; Door, rodando"]);
});

test("the ideas: what became of each, what was written stays when it was not kept, and on the land a click says of which project it is", { skip }, () => {
  const idea = (id, more) => ({ id, repo: "example-org/p0", text: `Sell ${id}`, at: "2030-01-07T15:00:00Z", became: null, ended: null, ...more }), ended = now.toISOString(), all = [land(0), land(1)];
  const foot = (heard, at = all[0], more) => renderToStaticMarkup(createElement(Told, { land: at, lands: all, now, onTask: none, onAgain: none, open: true, onOpen: none, heard: { answer: null, at: null, failed: null, ...heard }, ...more }));
  const answer = { ideas: [idea("snow"), idea("sand", { became: 12, ended }), idea("ice", { ended })] }, list = foot({ answer });
  assert.equal(said(list), "Sell snow ontem Ninguém estudou ainda Sell sand ontem Virou a tarefa 12 2 guardadas"); // the one put away is gone
  assert.deepEqual(labels(list), ["Ideias", "Descartar: Sell snow", "Guardar uma ideia", "Ideias guardadas: 2"]);
  assert.equal(said(foot({ answer }, all[0], { open: false })), "2 guardadas");
  for (const draft of [{ text: "", kept: "P0" }, { text: "Sell hail", kept: null }]) { // just saved, or being written: the ones before are still a click away
    keepIdea("example-org/p0", draft);
    assert.ok(labels(foot({ answer })).includes("Ideias guardadas: 2"));
  }
  assert.match(said(foot({ answer })), /Sell hail 2 guardadas$/);
  keepIdea("example-org/p0", { text: "", kept: null });
  assert.deepEqual([{ answer: { ideas: [] } }, {}, { failed: "broken" }].map((heard) => said(foot(heard))), ["", "lendo", "As ideias não puderam ser lidas"]); // and never that there are none
  keepIdea("example-org/p0", { text: "Sell rain", failed: "the disk is full" });
  assert.match(foot({}), /title="the disk is full".*Não deu para guardar.*<textarea[^>]*>Sell rain<\/textarea>/s);
  assert.doesNotMatch(foot({}, all[1]), /Sell rain|Não deu/);
  assert.equal(said(foot({}, null)), "");
  keepIdea("", { text: "Sell fog" });
  assert.deepEqual([said(foot({}, null)), said(foot({}, null, { lands: [all[0]] })), said(foot({}, all[1]))], ["Sell fog Guardar em P0 P1", "Sell fog", "lendo"]);
  keepIdea("", { text: "", kept: "P1" });
  assert.equal(said(foot({}, null)), "em P1");
});

const parts = (lands, inside = null, more) => {
  const html = renderToStaticMarkup(createElement(DayList, { day: dayOf(lands, inside), inside, now, old: false, most: [3, 4, 2], picked: null, onTask: none, onQueue: none, onUnread: none, onAll: none, onLand: none, ...more }));
  return Object.fromEntries(html.split("<section").slice(1).map((part) => [/aria-label="([^"]*)"/.exec(part)[1], said(`<section${part}`).replace(/^(Com você|Andando|Entregue hoje) ?/, "")]));
};

test("the day: what waits, what failed and runs and is next, and what came in, of all the projects", { skip }, () => {
  const asks = wait({ kind: "question", questions: [{ text: "Blue or red?", options: [{ name: "Blue", meaning: "" }, { name: "Red", meaning: "" }], recommended: null, why: null }] }), came = (issue) => ({ issue, title: `Door ${issue}`, original: null, at: "2030-01-08T13:00:00Z" });
  const day = parts([land(0, { waits: [wait({ since: null })], running: [run], queued: 2, today: [came(7), came(8), came(9), came(10)] }), land(1, { waits: [asks], failed: [{ issue: 9, title: "Roof", original: null, why: "x" }], queued: 1, today: [] })]);
  assert.equal(day["Com você"], "cerca de 4 min 2 Blue or red? P1 · há 5 h Uma tarefa parou no meio. E agora? P0 · sem data");
  assert.equal(day.Andando, "1 Roof falhou Paint 1 min 3 na fila");
  assert.equal(day["Entregue hoje"], "4 Door 7 há 2 h Door 8 há 2 h mais 2");
  assert.equal(parts([land(0, { today: [came(7)] }), land(1, { today: null })])["Entregue hoje"], "só do que foi lido 1 Door 7 há 2 h");
});

test("the day: nothing, nobody knows and from before have each their words", { skip }, () => {
  const calm = land(0, { today: [] }), lost = land(1, { driver: "unreadable", queued: null, today: null, problem: "x" }), first = land(2, { today: [], github: { at: null, failed: null, why: null, reading: true } });
  assert.deepEqual(parts([calm]), { "Com você": "Nada espera você agora", Andando: "Nada roda agora", "Entregue hoje": "Nada ainda" });
  assert.deepEqual(parts([calm], null, { old: true }), { "Com você": "Nada esperava você na última leitura", Andando: "Nada rodava na última leitura", "Entregue hoje": "Nada até a última leitura" });
  const dark = parts([lost]);
  assert.deepEqual([dark["Com você"], dark["Entregue hoje"]], ["Não se sabe tudo o que espera você em P1", "As entregas não foram lidas"]);
  assert.match(dark.Andando, /^P1: .*não.* lid.* A fila não foi lida$/);
  assert.equal(parts([lost], lost).Andando, "Os registros não foram lidos A fila não foi lida");
  assert.equal(parts([calm], calm).Andando, "Nada roda agora Nada na fila"); // the way to the queue is there also when it is empty
  assert.equal(parts([{ ...calm, driver: "none" }], { ...calm, driver: "none" }).Andando, "Ninguém trabalha aqui sozinho ainda Nada na fila");
  assert.match(parts([lost, land(4, { today: [], problem: "x" })]).Andando, /^Com problema: P1 e P4 /); // one line for all of them
  assert.deepEqual(parts([first]), { "Com você": "Ainda lendo P2", Andando: "Nada roda agora", "Entregue hoje": "Nada ainda, do que foi lido" });
  assert.equal(parts([calm, lost])["Com você"], "Não se sabe tudo o que espera você em P1"); // and not that nothing waits
});

test("the day in a nest: its own, one line for the others, and what came in before", { skip }, () => {
  const here = land(0, { today: [], queued: 3, next: { issue: 8, title: "Paint the gate", original: null } }), far = land(1, { today: [], waits: [wait()] });
  assert.deepEqual(parts([here, far], here), { "Com você": "Nada espera você agora mais 1 em P1", Andando: "Nada roda agora Paint the gate 3 na fila", "Entregue hoje": "Nada ainda As de antes" });
  assert.equal(parts([here, far, land(2, { today: [], waits: [wait()] })], here)["Com você"], "Nada espera você agora mais 2 em P1 e P2");
  const fold = (...lands) => labels(renderToStaticMarkup(createElement(Folded, { day: dayOf(lands, lands[0]), onOpen: none })))[0];
  assert.equal(fold(here, far), "O seu dia: 1 espera você, 0 rodando, 3 na fila, 0 hoje");
  assert.equal(fold(land(3, { driver: "unreadable", problem: "x", today: null, failed: [{ issue: 9, title: "Roof", original: null, why: "x" }] })), "O seu dia: não se sabe o que espera você, 1 falhou, Os registros não foram lidos, não se sabe o que roda, nada na fila, entregas não lidas");
  assert.match(fold(land(0, { today: [], queued: null })), /, a fila não foi lida, /);
  const first = land(5, { today: [], github: { at: null, failed: null, why: null, reading: true } }), html = (...lands) => renderToStaticMarkup(createElement(Folded, { day: dayOf(lands, lands[0]), onOpen: none }));
  assert.deepEqual([said(html(first)), fold(first)], ["? 0 0 ? D", "O seu dia: não se sabe o que espera você, 0 rodando, nada na fila, 0 hoje, do que foi lido"]); // still being read is not zero
  assert.deepEqual([said(html(here, far, first)), fold(here, far, first)], ["1? 0 3 0 D", "O seu dia: 1 espera você, e pode haver mais, 0 rodando, 3 na fila, 0 hoje"]);
});

const doors = (more) => ({ number: 1, name: "Portas azuis", original: "Blue doors", sentence: "Você vende mais", done: 0, total: 0, running: [], waits: [], failed: [], to_come: [], moved: null, nothing_open: false, still_days: null, stuck: [], cut: false, ...more }), todo = (issue, more) => ({ issue, title: `Door ${issue}`, original: null, ready: true, why: null, ...more });

test("a front says its five things with no click, and only the one that is open is lit", { skip }, async () => {
  const { FrontList } = await vite.ssrLoadModule("/src/screens/Fronts.tsx"), at = land(70, { waits: [wait({ issue: 4, title: "Which blue?", named: true })], running: [{ ...run, issue: 3, minutes: 12 }] });
  const draw = (list, open = null) => renderToStaticMarkup(createElement(FrontList, { fronts: { stale: false, at: now.toISOString(), cut: [], list }, list, land: at, now, open, onOpen: none })), says = (more) => said(draw([doors(more)]));
  const busy = { done: 2, total: 6, running: [todo(3)], waits: [todo(4), todo(8)], failed: [todo(5, { why: "the local check failed" })], to_come: [todo(6)], stuck: [{ kind: "failed", issue: 5, why: "the local check failed" }] };
  assert.equal(says(busy), "Portas azuis 2 de 6 Você vende mais Which blue? mais 1 Parou: as verificações falharam Door 3 12 min");
  assert.equal(labels(draw([doors(busy)]))[0], "entrou: 2, rodando: 1, espera você: 2, parou: 1, falta: 1");
  assert.equal(says({ total: 1, to_come: [todo(6, { why: "blocked by #9" })], still_days: 9, stuck: [{ kind: "blocked", issue: 6, why: "blocked by #9" }], sentence: null }), "Portas azuis 0 de 1 Ninguém escreveu o que você ganha com ela Nada anda há 9 dias: espera a tarefa 9");
  assert.equal(says({ done: 5, total: 5, nothing_open: true, still_days: 9 }), "Portas azuis 5 de 5 Você vende mais Nada aberto. Falta alguma coisa?"); // and not that it is ready
  assert.equal(says({ nothing_open: null, cut: true }), "Portas azuis 0 de 0? Você vende mais Não se sabe o que está aberto nela");
  assert.deepEqual([...draw([doors(), doors({ number: 2 })], 2).matchAll(/aria-expanded="(\w+)"/g)].map(([, open]) => open), ["false", "true"]);
  assert.match(draw([doors({ name: "<b>x</b>" })]), /&lt;b&gt;x/);
});

test("the sheet of a front has its tasks in groups, what keeps each one, and what is not known", { skip }, async () => {
  const { FrontPanel } = await vite.ssrLoadModule("/src/screens/Fronts.tsx"), at = land(71, { waits: [wait({ issue: 4, title: "Which blue?", named: true })], running: [{ ...run, issue: 3, minutes: 12 }] }), places = { 4: { part: "a" }, 6: { part: null } };
  const panel = (more) => said(renderToStaticMarkup(createElement(FrontPanel, { front: more && doors(more), land: at, places, parts: [{ id: "a", name: "Telas" }], onTask: none, onAll: none }))).replace(" Esc", "");
  assert.equal(panel({ done: 2, total: 6, running: [todo(3)], waits: [todo(4)], failed: [todo(5, { why: "the local check failed" })], to_come: [todo(6, { why: "blocked by #9" }), todo(7, { ready: false })] }),
    "Portas azuis Você vende mais 2 de 6 Com você Which blue? Telas Andando Door 5 falhou As verificações falharam Door 3 12 min Falta Door 6 sem lugar certo Espera a tarefa 9 Door 7 Sem plano ainda Já entrou 2 tarefas ver todas");
  assert.match(panel({ total: 1, to_come: [todo(8)], cut: true }), /Não se sabe que partes do ninho ela toca Pode haver mais tarefas dela no GitHub/);
  assert.match(panel({ done: 1, total: 1, nothing_open: true }), /Nada aberto\. Falta alguma coisa\? O app não fecha a frente sozinho: quem diz que acabou é você\. Já entrou 1 tarefa ver todas$/);
  assert.equal(panel(null), "Frente Esta frente não está mais entre as abertas");
});

test("under the fronts: what is in none of them, the other projects, what came in, and what nobody read", { skip }, async () => {
  const { Rest } = await vite.ssrLoadModule("/src/screens/Day.tsx"), came = { issue: 7, title: "Door 7", original: null, at: "2030-01-08T13:00:00Z" };
  const foot = (...lands) => said(renderToStaticMarkup(createElement(Rest, { day: dayOf(lands, lands[0]), inside: lands[0], now, old: false, most: [3, 4, 2], picked: null, onTask: none, onQueue: none, onUnread: none, onAll: none, onLand: none })));
  assert.equal(foot(land(0, { today: [] })), "0 entregues hoje nada na fila");
  assert.equal(foot(land(0, { today: [came], queued: 3, running: [run], failed: [{ issue: 9, title: "Roof", original: null, why: "x" }] }), land(1, { waits: [wait()] })), "Sem frente Roof falhou Paint 1 min mais 1 em P1 1 entregue hoje 3 na fila");
  const waits = [1, 2, 3, 4].map((issue) => wait({ issue, title: `Which door ${issue}?`, named: true }));
  assert.match(foot(land(0, { today: [], waits: [...waits, wait({ returns: true, lacks: ["what"] })] })), /^Sem frente · 4 esperam você .* mais 3 /); // what went back to its agent does not wait for the person
  assert.match(foot(land(0, { today: [], waits: waits.slice(0, 1) })), /^Sem frente · 1 espera você Which door 1\?/);
  assert.equal(foot(land(0, { today: null, queued: null })), "entregas não lidas fila não lida");
  assert.equal(foot(land(0, { today: [came], problem: "x", queued: 2 })), "Sem frente Nem tudo foi lido Não se sabe tudo o que espera você em P0 1? entregue hoje 2 na fila");
});

test("a chamber says when two fronts have somebody there, and goes pale when the open one does not touch it", { skip }, () => {
  const name = (more) => renderToStaticMarkup(createElement(PartName, { name: "Telas", delivered: 3, tasks: 2, open: false, onOpen: none, ...more }));
  assert.deepEqual([said(name({ fronts: 2 })), said(name({ fronts: 1 })), labels(name({ fronts: 2, lit: true }))[0]], ["Telas 3 2 frentes", "Telas 3", "Telas, 3 entregas, 2 tarefas, 2 frentes, a frente aberta mexe aqui"]);
  assert.deepEqual([null, true, false].map((lit) => /text-faint/.test(name({ lit }))), [false, false, true]);
});

test("a request that went back to its agent says so, and asks nothing for it", { skip }, () => {
  const html = said(card(land(41, { waits: [wait({ returns: true, lacks: ["what", "changes"] })] })));
  assert.match(html, /O pedido veio incompleto e voltou para o agente\. Não diz o que é isto, nem o que muda para você\. Você não precisa fazer nada\. Tentar de novo/);
  assert.doesNotMatch(html, /Pedir para explicar/);
});

test("a question that is not fit to be shown whole is still read by the person, with its options, also where nobody can start its agent", { skip }, () => {
  const asked = { what: null, changes: null, otherwise: null, seen: null, pictures: [], kind: null, text: "Which color?", options: [{ name: "Azul", meaning: "Como a casa", picture: null }], recommended: "Azul", why: null, lacks: ["text", "what"] };
  const waits = [wait({ kind: "question", questions: [asked], lacks: ["text", "what"] })];
  assert.match(said(card(land(41, { waits }))), /Um agente fez uma pergunta Which color\?.*Falta explicação.*Azul Como a casa/);
  const html = card(land(42, { can_start: false, waits }));
  assert.match(html, /<button(?=[^>]*data-choice)(?=[^>]*disabled=""[^>]*>)/);
  assert.match(said(html), /Azul Como a casa.*A resposta é dada lá/);
});

test("an answer can be called back while it did not go, and a request asked for says since when", { skip }, () => {
  const at = land(43, { waits: [wait({ kind: "label", conversation: null, lacks: ["text", "what"], explained: "2030-01-08T14:00:00Z" })] }), sent = (why, state = "sent") => card(at, { acts: [act({ project: 43, kind: "answer", state, why })] });
  assert.match(said(card(at)), /Falta explicação.*Você pediu há 1 h/);
  assert.match(said(sent({ code: "held" })), /Resposta dada, vai em instantes.*Desfazer/);
  assert.doesNotMatch(said(sent({ code: "sending" })), /Desfazer/);
  keep(idOf(at, 5), { mine: { act: act({ project: 43, kind: "answer", state: "refused", why: { code: "taken_back" } }), listed: false, moment: null } });
  assert.match(said(card(at)), /Resposta desfeita, nada foi enviado/);
});

test("the Mesa: what is ready first, what lacks words apart, what was left for later last, and the one it was asked for open", { skip }, async () => {
  const { Desk } = await vite.ssrLoadModule("/src/screens/Desk.tsx"), { keyOf } = await vite.ssrLoadModule("/src/lib/waiting.ts"), parts = { what: "A porta.", changes: "Fica azul.", otherwise: "Fica como está.", seen: false, pictures: [], kind: null };
  const asks = wait({ issue: 6, kind: "question", title: "Cor da porta", original: "Door color", named: true, questions: [{ ...parts, text: "Qual cor?", options: [{ name: "Azul", meaning: "Como a casa", picture: null }, { name: "Verde", meaning: "Chama atenção", picture: null }], recommended: "Azul", why: "Já é a cor da casa." }] });
  const at = land(40, { waits: [wait({ issue: 5, lacks: ["what"] }), asks, wait({ issue: 7, kind: "label", title: "Nome", original: "Name", named: true })] });
  const desk = (first) => said(renderToStaticMarkup(createElement(Desk, { lands: [at], now, onClose: none, onPlace: none, first, later: new Set([keyOf({ land: at, wait: at.waits[2] })]), onLater: none, acts: [], unread: null, onAct: none, onAway: none })));
  const html = desk(null);
  assert.match(html, /Prontos para decidir: 1 cerca de 1 min Cor da porta P40, há 5 h Falta explicação: 1 .*Ficaram para depois: 1 Nome/);
  assert.match(html, /Um agente pergunta P40 · há 5 h · menos de 1 min Qual cor\? O que é A porta\. O que muda para você Fica azul\. Se você não fizer nada Fica como está\. Azul 1 Como a casa Recomendada\. Já é a cor da casa\. Verde 2 Chama atenção Deixar para depois Detalhes$/);
  assert.doesNotMatch(html, /Door color|Ver na mesa/); // the title in English is a detail, and it is there already
  assert.match(desk({ project: 40, issue: 5 }), /Parou no meio.*Falta explicação\. Ninguém disse o que é isto\. Pedir para explicar melhor/);
});

test("a delivered task asks whether it was useful, keeps what was said, and no other task asks", { skip }, async () => {
  const { keep: keepVerdict } = await vite.ssrLoadModule("/src/screens/Useful.tsx"), past = { issue: 5, title: "Paint", original: null, pr: 9, at: now.toISOString(), how: null, minutes: 1, published: { state: "unknown" } };
  const at = land(50), on = { board: board({ delivered: [past] }) }, see = (kept, more) => { keepVerdict(idOf(at, 5), { text: null, unread: null, failed: null, ...kept }); return card(at, { ...on, ...more }); };
  const said = (useful, more) => ({ verdict: { repo: at.repo, issue: 5, useful, part: null, ai: null, effort: null, missing: null, idea: null, at: past.at, ...more } }), first = (html) => buttons(html).slice(0, 5).filter((words) => !/^Ver|^Abrir/.test(words));
  assert.match(see({}), /disabled=""[^>]*>(?:(?!<button).)*Serviu/s); // until what was said before is read
  assert.deepEqual(first(see({ verdict: null })), ["Serviu", "Não serviu"]);
  assert.doesNotMatch(see({ verdict: null }), /aria-pressed="true"|<textarea|disabled=""/);
  assert.equal(see({ verdict: null }, { board: board({ delivered: [past], parts: { reading: true } }) }).match(/disabled=""/g).length, 2); // until its part is known
  const yes = see(said(true)), no = see(said(false));
  assert.deepEqual([first(yes), first(no)], [["Serviu", "Não serviu", "Desfazer"], ["Serviu", "Não serviu", "Desfazer"]]);
  assert.match(yes, /aria-pressed="true"(?:(?!<\/button>).)*>Serviu/s);
  assert.doesNotMatch(yes, /<textarea/);
  assert.match(no, /aria-pressed="true"(?:(?!<\/button>).)*>Não serviu.*placeholder="O que faltou\?"/s);
  assert.deepEqual(first(see({ ...said(false), text: "A handle" })).slice(3), ["Guardar", "Virar ideia"]);
  assert.deepEqual(first(see(said(false, { missing: "A handle" }))).slice(3), ["Virar ideia"]);
  assert.match(see(said(false, { missing: "<b>x</b>", idea: "0a1b2c3d" })), /&lt;b&gt;x&lt;\/b&gt;<\/textarea>.*Virou uma ideia/s);
  assert.match(see({ ...said(true), failed: "the disk is full" }), /title="the disk is full".*Não deu para guardar/s);
  const unread = see({ verdict: undefined, unread: "broken" });
  assert.match(unread, /title="broken".*O que você disse dela não pôde ser lido/s);
  assert.ok(!buttons(unread).includes("Serviu"));
  for (const html of [card(land(50, { waits: [wait()] }), on), card(land(50, { driver: "none" }), on), card(at), card(at, { board: board({ delivered: [past], replay: { issue: 1, speed: 1, done: false } }) })]) assert.ok(!buttons(html).includes("Serviu"));
});

test("what was missing becomes one idea, also when the answer is kept only at the second try", { skip }, async (t) => {
  const { judgeTask } = await vite.ssrLoadModule("/src/screens/Useful.tsx"), of = { land: land(51), issue: 5, title: "Paint" }, told = [], judged = [];
  window.pywebview = { api: {
    read: none, tell_idea: async ({ text }) => ({ id: `idea ${told.push(text)}` }),
    judge: async (asked) => { if (judged.push(asked) === 1) throw new Error("the disk is full"); return asked; },
  } };
  t.after(() => { delete window.pywebview; });
  window.dispatchEvent(new Event("pywebviewready"));
  for (const missing of ["A handle", "A handle", "A lock"]) await judgeTask(of, false, missing, true);
  assert.deepEqual(told, ["A handle (faltou na tarefa 5, Paint)", "A lock (faltou na tarefa 5, Paint)"]);
  assert.deepEqual(judged.map(({ idea }) => idea), ["idea 1", "idea 1", "idea 2"]);
});

test("the panel of the work of a project: nine lines closed, tasks and months tables, and a reading that failed beside the one before", { skip }, async () => {
  const { Figures, MonthList, TaskList } = await vite.ssrLoadModule("/src/screens/Management.tsx"), { monthsOf, tasksOf } = await vite.ssrLoadModule("/src/lib/management.ts");
  const draw = (more) => renderToStaticMarkup(createElement(Figures, { land: land(0), now, onTask: none, onAgain: none, heard: null, reading: false, failed: null, ...more }));
  const some = (median) => ({ tasks: 6, p25: median, median, p75: median }), few = { tasks: 0, enough: false, days: {} };
  const last = { tasks: 6, enough: true, days: { "2030-01-08": 6 }, minutes: some(20), points_five_hour: { ...some(3), per_task: 3 }, beside: 0, input: some(1), cache_read: some(1), cache_write: some(1), output: some(1),
    stages: { tasks: 6, parts: { 4: 0.7, 9: 0.3 }, minutes: 20 }, corrected: { tasks: 1, of: 6 }, started_again: { tasks: 0, of: 6 }, waited: { ...some(30), of: 6 } };
  const tasks = [
    { issue: 7, title: "Cor do botão", original: "Button color", minutes: 35, points_five_hour: 5, corrected: true, started_again: false },
    { issue: 8, title: null, original: null, minutes: null, points_five_hour: null, corrected: false, started_again: false },
  ];
  const months = { "2030-01": last, "2029-12": { tasks: 3, enough: false, days: {} } };
  const heard = { at: now.toISOString(), last, before: few, stages: { 4: "Author session", 9: "Merge" }, problems: [], others: [], useful: { parts: [], makers: [] }, tasks, months }, html = draw({ heard });
  assert.deepEqual([...html.matchAll(/aria-expanded="false"[^>]*><span[^>]*><span[^>]*>([^<]*)/g)].map(([, name]) => name), ["Prontas", "Uma tarefa leva", "Uma tarefa usa", "Para onde vai o tempo", "Precisaram de correção", "Esperaram para entrar", "Serviram para você", "Tarefas", "Meses"]);
  assert.match(said(html), /Construindo, cerca de 70% Juntando ao projeto, cerca de 30%/);
  assert.doesNotMatch(html, /bg-(hot|need|bad)|text-(need|bad)|Nos 30 dias antes/);
  assert.match(draw({ heard: { ...heard, problems: ["its records could not be read: denied"] } }), /border-dashed.*>\?<.*text-bad.*O histórico não foi lido: denied/s);
  assert.match(said(draw({ heard, failed: "broken" })), /A última leitura falhou, estas são as medidas de antes broken Prontas/);
  assert.match(said(draw({ failed: "broken" })), /As medidas não foram lidas broken Ler de novo$/);

  const taskHtml = renderToStaticMarkup(createElement(TaskList, { tasks: tasksOf(heard), known: true, sort: { by: "minutes", dir: "desc" }, onSort: none, onTask: none }));
  assert.match(taskHtml, /overflow-y-auto/);
  assert.match(taskHtml, /aria-sort="descending"[^>]*><button[^>]*>Tempo/);
  assert.match(said(taskHtml), /Cor do botão 35 min 5% correção Tarefa 8 não medido não medido/);

  const monthHtml = renderToStaticMarkup(createElement(MonthList, { months: monthsOf(heard), known: true }));
  assert.match(said(monthHtml), /jan 2030 6 20 min 3% 1 de 6 dez 2029 3 poucas para dizer/);
});

const question = { text: "Which door?",options: [{ name: "Blue", meaning: "It is cold" }, { name: "Red", meaning: "It is warm" }], recommended: "Red", why: "It is seen." };
const research = (more) => ({ name: "2030-01-06-door.md", date: "2030-01-06", title: "Doors", question, steps: [], why: null, ...more }), noted = (variant, by = "owner") => ({ "research/2030-01-06-door.md": { variant, comment: "", picked_at: "2030-01-08T14:00:00Z", by, branch: null } });
const kept = (all, failed = null) => ({ all, failed }), here = { land: land(0), now, behind: false, acts: [], unread: null, onAct: none, onTask: none };

test("the researches of a project: which one waits for the person, and why there is none", { skip }, () => {
  const list = (heard, picks = kept({}), more) => renderToStaticMarkup(createElement(List, { ...here, kept: picks, onOpen: none, heard: heard && { why: null, said: null, list: null, ...heard }, ...more })), says = (...of) => said(list(...of)).replace("Pesquisas P0 Esc ", "");
  const all = { list: [research({ name: "a.md", title: "Paint", date: "2030-01-08", question: null }), research(), research({ name: "b.md", title: null, date: null, question: null, why: "large" })] };
  assert.equal(says(all), "Paint hoje Doors há 2 dias Espera você b.md sem data Grande demais para ler aqui, passa de 256 KB");
  assert.equal(list(all).match(/text-need/g).length, 1);
  assert.match(says(all, kept(noted("Red"))), /Doors há 2 dias Respondida: Red/);
  assert.doesNotMatch(list(all, kept(noted("Red"))), /text-need/);
  assert.match(says(all, kept(noted("Green"))), /Espera você/); // the question changed, and has no such option now
  assert.doesNotMatch(says(all, kept(null)), /Espera você|Respondida/); // the answers are on their way
  assert.match(says(all, kept(null, "broken")), /O que você já respondeu não pôde ser lido broken/);
  assert.equal(says(null), "Lendo as pesquisas");
  for (const none of [{ list: [] }, { why: "no_folder" }]) assert.equal(says(none), "Nenhuma pesquisa neste projeto ainda");
  assert.equal(says({ why: "no_branch" }), "Este computador ainda não baixou este projeto do GitHub");
  assert.equal(says({ why: "failed", said: "git timed out" }), "As pesquisas não foram lidas git timed out");
  assert.match(says({ list: [] }, kept({}), { behind: true }), /O GitHub tem mudanças mais novas/);
});

test("a research shows first what is needed to decide, as text, and its answer can be changed", { skip }, () => {
  const one = (more, picks = kept({}), heard) => renderToStaticMarkup(createElement(One, { ...here, kept: picks, onAnswer: none, heard: { why: null, said: null, research: research({ part: "Two doors.", next: "- Paint it: it is seen", rest: "## Sources\n\n[A guide](https://example.com/a) and https://example.com/b <b>x</b>", ...more }), ...heard } }));
  const html = one();
  assert.match(said(html), /^Pesquisa há 2 dias Esc Doors Two doors\. Which door\? Blue It is cold Red It is warm Recomendada\. It is seen\. Um clique responde, e dá para trocar\. Fica neste computador, para um agente ler\. Não vai ao GitHub e não aprova nada\. Próximos passos • Paint it: it is seen Sources A guide and https:\/\/example\.com\/b &lt;b&gt;x&lt;\/b&gt;$/);
  assert.doesNotMatch(html, /<a |href/);
  assert.doesNotMatch(html, /aria-pressed="true"/); // nothing is chosen for the person
  const answered = one({}, kept(noted("Blue")));
  assert.match(said(answered), /Você respondeu: Blue , há 1 h/);
  assert.match(answered, /aria-pressed="true"(?:(?!<\/button>).)*Blue/s);
  assert.match(said(one({}, kept(noted("Blue", "agent")))), /Um agente anotou: Blue/);
  assert.match(said(one({ question: { text: "Which?\n\n- A: one", options: [], recommended: null, why: null } })), /Which\? • A: one A pergunta veio sem opções para clicar/);
  assert.match(said(one({ part: "", question: null, next: "" })), /não tem a parte em português, para decidir\. Sources/);
  for (const [why, words] of [["large", "Grande demais para ler aqui, passa de 256 KB"], ["no_such", "Esta pesquisa não está mais no projeto"], ["failed", "A pesquisa não foi lida no git"]])
    assert.equal(said(one({}, kept({}), { why, said: why === "failed" ? "no git" : null, research: null })), `Pesquisa Esc ${words}`);
});

test("each next step of a research can become a task, and says which one it became", { skip }, () => {
  const steps = [{ title: "Paint it", changes: "it is seen", mark: "m1" }, { title: "Look", changes: null, mark: "m2" }], next = "- Paint it: it is seen\n- Look";
  const see = (acts = [], more) => { const html = renderToStaticMarkup(createElement(One, { ...here, acts, ...more, kept: kept({}), onAnswer: none, heard: { why: null, said: null, research: research({ part: "", question: null, rest: "", steps, next, ...more }) } })); return [said(html).split("Próximos passos ")[1], html]; };
  const file = (more) => act({ kind: "file", issue: 0, mark: "m1", at: now.toISOString(), ...more });
  assert.equal(see()[0], "Paint it : it is seen Virar tarefa Look Virar tarefa");
  assert.deepEqual(labels(see()[1]).slice(-2), ["Virar tarefa: Paint it", "Virar tarefa: Look"]);
  const became = see([file({ issue: 12, state: "done", why: null })]);
  assert.equal(became[0], "Paint it : it is seen Virou a tarefa 12 Look Virar tarefa");
  assert.ok(buttons(became[1]).includes("Virou a tarefa 12"));
  assert.equal(see([file({ project: 1, issue: 12, state: "done", why: null })])[0], see()[0]); // of another project
  assert.match(see([file({ why: { code: "sending" } })])[0], /^Paint it : it is seen Criando a tarefa no GitHub Look/);
  assert.match(see([file({ state: "unknown", why: { code: "no_sign" } })])[0], /seen Não deu para confirmar se chegou O app continua olhando e não manda duas vezes\. Look/);
  assert.match(see([file({ state: "refused", why: { code: "not_sent" } })])[0], /seen A tarefa não chegou ao GitHub Virar tarefa Look/);
  assert.match(see([], { unread: "broken" })[0], /O que você já pediu não pôde ser lido broken$/);
  assert.match(see([], { next: `First this.\n\n${next}` })[0], /^First this\. • Paint it: it is seen • Look Paint it : it is seen Virar tarefa/); // no word of it is lost
});

test("the panel of a part: who is there, what was let in, and what was not read", { skip }, () => {
  const past = (issue) => ({ issue, title: `Door ${issue}`, pr: issue, at: "2030-01-07T15:00:00Z" });
  const panel = ({ land: of = land(0), ...more }) => said(renderToStaticMarkup(createElement(PartPanel, { driver: of.driver, now, onTask: none, part: { name: "Screens", delivered: 2, here: [], done: [past(1), past(2)], ...more } }))).replace(" Esc", "");
  assert.equal(panel({ here: [leaf({ state: "waits" })] }), "Screens 2 entregas Paint espera você Door 1 ontem Door 2 ontem");
  // a delivery is a pull request and a row is a task, so no share of one in the other; and the list of a driver has not the newest, only its own
  assert.equal(panel({ delivered: 40 }), "Screens 40 entregas Door 1 ontem Door 2 ontem Das entregas, só as que o executor registrou");
  assert.match(panel({ delivered: 40, done: Array.from({ length: 31 }, (_, i) => past(i + 1)) }), /Door 30 ontem Das entregas, só as 30 últimas que o executor registrou$/);
  assert.match(panel({ delivered: 40, land: { ...land(0), driver: "none" } }), /Door 2 ontem Das entregas, só as mais recentes do GitHub$/);
  assert.equal(panel({ delivered: 40, done: [] }), "Screens 40 entregas O que já entrou aqui não está na lista de entregas");
  assert.equal(panel({ delivered: 0, done: [] }), "Screens 0 entregas Nada aqui ainda");
  for (const done of [[], null]) assert.match(panel({ delivered: null, done }), /O que já foi entregue aqui não foi lido$/);
  assert.equal(panel({ delivered: 3, done: null }), "Screens 3 entregas A lista de entregas não foi lida"); // git was read, and the ledger was not
  assert.match(panel({ behind: true }), /Door 2 ontem O GitHub tem entregas mais novas, que este computador ainda não baixou$/);
});

test("the queue: its order, what cannot begin and why, and nothing apart from not read", { skip }, () => {
  const door = (issue, why = null) => ({ issue, title: `Door ${issue}`, original: null, kept: false, why }), queue = (at, of) => said(renderToStaticMarkup(createElement(Queue, { land: at, board: of, now, onTask: none, onFirst: none }))).replace(" Esc", "");
  assert.match(queue(land(0, { queued: 2 }), board({ next: [door(1), door(2), door(3, "blocked by #9")] })), /^Fila 2 podem começar Door 1 é a próxima Door 2 Não podem começar ainda Door 3 /);
  assert.match(queue(land(0), board()), /^Fila Nada na fila /);
  for (const [at, of] of [[land(0, { queued: null }), board()], [land(0), null]]) assert.match(queue(at, of), /^Fila A fila ainda não foi lida/);
  const last_run = { issue: 5, title: "Porta azul", original: "Blue door", result: "merged", ended: now.toISOString(), minutes: 40 };
  assert.match(renderToStaticMarkup(createElement(Queue, { land: land(0), board: board({ last_run }), now, onTask: none, onFirst: none })), /title="A última tarefa, “Porta azul”[^"]*\nBlue door"/);
});

test("the limit: what still fits comes first, and the project of the person is the first of who used it, also when not measured", { skip }, async () => {
  const { LimitPanel, plansOf } = await vite.ssrLoadModule("/src/screens/Limits.tsx"), at = now.toISOString(), used = (index, week_share) => land(index, { spent: { week: 0, week_share, tasks: 3 } });
  const fit = (more) => ({ share: 0.5, at, resets: "2030-01-08T18:00:00Z", over: false, fits: [2, 4], tasks: 9, ...more }), projects = [used(0, 0.2), used(1, 0.1), used(2, null)];
  const draw = (inside, limit) => said(renderToStaticMarkup(createElement(LimitPanel, { plans: plansOf({ limit, usage: { can: true, reading: false, failed: null } }), projects, inside, now, onAsk: none }))), both = { five_hour: fit(), seven_day: fit({ fits: [8, 9] }) };
  assert.match(draw(null, both), /^Limite Claude, lido agora Esc Até .* cabem de 2 a 4 tarefas .*5 horas 50%.*Semana 50%.*Quem usou a semana P0 cerca de 20% P1 cerca de 10% O resto cerca de 20% Livre 50% 1 projeto ainda não medido Ler agora$/);
  assert.match(draw(projects[1], both), /Quem usou a semana P1 cerca de 10% P0 cerca de 20% O resto/);
  assert.match(draw(projects[2], both), /Quem usou a semana P2 não medido P0 cerca de 20%/);
  assert.doesNotMatch(said(renderToStaticMarkup(createElement(LimitPanel, { plans: plansOf({ limit: both, usage: { can: true, reading: false, failed: null } }), projects: [{ ...used(0, 0), driver: "none" }], inside: null, now, onAsk: none }))), /Quem usou|Livre/); // no agent works alone here
  assert.match(draw(null, { five_hour: null, seven_day: null }), /ainda não lido Esc O limite de 5 horas não foi lido O limite da semana não foi lido 5 horas \? não lido Semana \? não lido Ler agora$/);
});

test("the head of a request says first how long it takes, or the end that is cut would be that", { skip }, () => {
  assert.match(said(card(land(42, { waits: [wait(), wait({ issue: 6 })] }), { others: 1 })), /^Parou no meio cerca de 3 min · há 5 h · mais 1 aqui /);
});
