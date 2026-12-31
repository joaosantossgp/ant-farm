// The branching structure of a project, its search, keyboard movement, virtualization and reader. Every name is invented.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

globalThis.window ??= new EventTarget();
const ui = fileURLToPath(new URL("../ui/", import.meta.url)), of = createRequire(ui + "package.json"), can = existsSync(ui + "node_modules");
const vite = can && await import(pathToFileURL(of.resolve("vite")).href).then(({ createServer }) => createServer({ root: ui, configFile: ui + "vite.config.js", appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, ws: false, watch: null } }));
after(() => vite && vite.close());

const mod = can ? await vite.ssrLoadModule("/src/screens/Structure.tsx") : {};
const {
  ROOT_KEY, Reader, StructureView, aboutOf, blocks, collectHits, fileKey, fileWhyOf, flattenTree, folderWeekOf, levelKey,
  moveTree, purposeIdeaText, searchHits, sensitiveReasons, sizeOf, taskMapOf, unreadItemOf, unreadNoticeOf, wayFor, windowOf,
} = mod;
const { createElement } = can ? of("react") : {}, { renderToStaticMarkup } = can ? of("react-dom/server") : {}, skip = !can && "the page is not installed";

const noop = () => {};
const textOf = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

const land = (more = {}) => ({
  index: 0, name: "Padaria", repo: "example-org/bakery", about: null, driver: "running", can_start: true, limited: null, problem: null, cut: [],
  running: [{ issue: 12, title: "Ajustar o forno", original: "Fix oven", stage: { number: 4, name: "Author session" }, work: "carrier", ai: "claude-opus-5-6", minutes: 8 }],
  waits: [], failed: [], queued: 2, next: { issue: 18, title: "Trocar o molde", original: null }, last: null, today: [], week: [],
  spent: { week: 0, week_share: 0, tasks: 0 }, usual: { minutes: null, week_share: null },
  github: { at: "2030-01-08T15:00:00Z", failed: null, why: null, reading: false }, ...more,
});

const folder = (name, path, more = {}) => ({
  name, path, part: name, files: 4, size: 4200, changed_week: 2, about: null, about_file: null, running: [], planned: [], sensitive: 0, ...more,
});

const file = (name, path, more = {}) => ({
  name, path, size: 1200, changed_week: false, running: [], planned: [], sensitive: [], ...more,
});

const level = (more = {}) => ({
  stamp: "s1", path: "", part: null, name: "Padaria", about: "Pães e receitas", about_file: "README.md",
  folders: [], files: [], running: [], planned: [], unread: [], reading: false, why: null, behind: false, github: true, driver: true, ...more,
});

function sampleLevels() {
  const root = level({
    folders: [
      folder("Vitrine", "shop", { part: "Vitrine", files: 3, size: 5100, changed_week: 1, about: "Mostra os pães do dia", running: [12], planned: [18], sensitive: 1 }),
      folder("Cozinha", "", { part: "Cozinha", files: 2, size: 2000, changed_week: 0, about: null, about_file: null }), // multi-folder part: path is ""
      folder("Scripts", "scripts", { part: null, files: 1, size: 800, changed_week: null, about: null, about_file: "scripts/README.md" }),
    ],
    files: [file("README.md", "README.md", { size: 500, changed_week: true })],
    running: [12], planned: [18],
  });
  const shop = level({
    path: "shop", part: "Vitrine", name: "Vitrine", about: "Mostra os pães do dia",
    folders: [folder("precos", "shop/precos", { part: "Vitrine", files: 1, size: 900, changed_week: 1 })],
    files: [
      file("bread.ts", "shop/bread.ts", {
        size: 3200, changed_week: true, running: [12], planned: [18],
        sensitive: [{ rule: "frequent", count: 5, of: 20 }, { rule: "shared", count: 3 }],
      }),
    ],
  });
  const precos = level({
    path: "shop/precos", part: "Vitrine", name: "precos", about: null, about_file: null,
    folders: [], files: [file("desconto.ts", "shop/precos/desconto.ts", { size: 900, changed_week: true })],
  });
  const cozinha = level({
    path: "", part: "Cozinha", name: "Cozinha", about: null,
    folders: [], files: [file("forno.py", "oven/forno.py", { size: 2000, changed_week: false })],
  });
  return new Map([
    [ROOT_KEY, root],
    [levelKey("Vitrine", "shop"), shop],
    [levelKey("Vitrine", "shop/precos"), precos],
    [levelKey("Cozinha", ""), cozinha],
  ]);
}

function viewProps(more = {}) {
  const levels = sampleLevels();
  const base = land();
  return {
    land: base,
    levels,
    expanded: new Set([levelKey("Vitrine", "shop")]),
    loading: new Set(),
    errors: new Map(),
    rootFailed: null,
    focusedKey: levelKey("Vitrine", "shop"),
    openedFile: null,
    fileResult: null,
    sensitiveFile: null,
    requested: {},
    indexing: false,
    tasks: taskMapOf(base, null),
    nestParts: new Set(["Vitrine", "Cozinha"]),
    onToggle: noop, onExpand: noop, onCollapse: noop, onFocus: noop, onOpenFile: noop, onCloseFile: noop,
    onSensitive: noop, onRequestPurpose: noop, onGoNest: noop, onSelectHit: noop, onStartCrawl: noop, onRetry: noop, onClose: noop,
    ...more,
  };
}

test("multi-folder parts have keys apart from root, and flattenTree expands branches in order", { skip }, () => {
  const levels = sampleLevels();
  assert.notEqual(levelKey("Cozinha", ""), ROOT_KEY);
  const expanded = new Set([levelKey("Vitrine", "shop"), levelKey("Cozinha", "")]);
  const rows = flattenTree(levels, expanded, new Set(), new Map());
  assert.deepEqual(rows.map((r) => `${r.depth}:${r.kind}:${r.kind === "folder" ? r.folder.name : r.file.name}`), [
    "0:folder:Vitrine",
    "1:folder:precos",
    "1:file:bread.ts",
    "0:folder:Cozinha",
    "1:file:forno.py",
    "0:folder:Scripts",
    "0:file:README.md",
  ]);
});

test("keyboard navigation opens, descends, collapses and climbs branches by the arrows", { skip }, () => {
  const levels = sampleLevels();
  const kShop = levelKey("Vitrine", "shop"), kPrecos = levelKey("Vitrine", "shop/precos"), kBread = fileKey("Vitrine", "shop/bread.ts");
  const closed = flattenTree(levels, new Set(), new Set(), new Map());
  assert.deepEqual(moveTree(closed, kShop, "ArrowRight"), { action: "expand", key: kShop });
  assert.deepEqual(moveTree(closed, kShop, "Enter"), { action: "toggle", key: kShop });

  const open = flattenTree(levels, new Set([kShop]), new Set(), new Map());
  assert.deepEqual(moveTree(open, kShop, "ArrowRight"), { action: "focus", key: kPrecos, index: 1 });
  assert.deepEqual(moveTree(open, kPrecos, "ArrowDown"), { action: "focus", key: kBread, index: 2 });
  assert.equal(moveTree(open, kBread, "Enter").action, "openFile");
  assert.deepEqual(moveTree(open, kBread, "ArrowLeft"), { action: "focus", key: kShop, index: 0 });
  assert.deepEqual(moveTree(open, kShop, "ArrowLeft"), { action: "collapse", key: kShop });
  assert.deepEqual(moveTree(open, kBread, "Home"), { action: "focus", key: kShop, index: 0 });
  assert.deepEqual(moveTree(open, kShop, "End"), { action: "focus", key: fileKey(null, "README.md"), index: 5 });
});

test("deep search finds names at any depth and puts exact and prefix matches first", { skip }, () => {
  const hits = collectHits(sampleLevels());
  const deep = searchHits(hits, "desconto");
  assert.equal(deep.length, 1);
  assert.equal(deep[0].path, "shop/precos/desconto.ts");
  assert.deepEqual(deep[0].way, ["Vitrine", "precos"]);
  assert.deepEqual(deep[0].ancestors.map((a) => a.key), [levelKey("Vitrine", "shop"), levelKey("Vitrine", "shop/precos")]);
  assert.equal(searchHits(hits, "forno")[0].path, "oven/forno.py");
  assert.equal(searchHits(hits, "pães")[0].name, "Vitrine"); // found by `about`
  assert.deepEqual(searchHits(hits, "a"), []); // needs 2 characters
});

test("5,000 files flatten fast and virtualize to a small constant slice", { skip }, () => {
  const many = Array.from({ length: 5000 }, (_, i) => file(`item-${i}.ts`, `big/item-${i}.ts`, { size: 100 + i }));
  const levels = new Map([
    [ROOT_KEY, level({ folders: [folder("Big", "big", { part: "Big", files: 5000, size: 12_000_000 })] })],
    [levelKey("Big", "big"), level({ path: "big", part: "Big", name: "Big", files: many })],
  ]);
  const began = performance.now();
  const rows = flattenTree(levels, new Set([levelKey("Big", "big")]), new Set(), new Map());
  const slice = windowOf(rows.length, 2500 * 52, 600, 52);
  const elapsed = performance.now() - began;
  assert.equal(rows.length, 5001);
  assert.ok(slice.end - slice.start < 30, `rendered ${slice.end - slice.start} rows`);
  assert.equal(slice.totalHeight, 5001 * 52);
  assert.ok(elapsed < 250, `took ${elapsed} ms`);
});

test("sensitive explanations, missing-purpose task text, sizes and reader blocks", { skip }, () => {
  assert.deepEqual(
    sensitiveReasons([{ rule: "frequent", count: 4, of: 20 }, { rule: "shared", count: 2 }]),
    ["Mudou em 4 das últimas 20 entregas.", "2 tarefas abertas mexem neste arquivo."],
  );
  assert.equal(purposeIdeaText({ name: "Cozinha", path: "oven" }), 'Escrever para que serve "Cozinha" em oven/AGENTS.md');
  const said = (more) => aboutOf({ part: "Cozinha", path: "oven", about: null, about_file: null, ...more });
  assert.deepEqual([said({ about: "Assa" }), said({ about_file: "oven/README.md" }), said(), said({ path: "" }), said({ part: null, path: "" })],
    ["Assa", "Não deu para ler oven/README.md", "ninguém escreveu para que serve", "não é uma pasta só, por isso não tem descrição própria", "ninguém escreveu para que serve"]);
  assert.deepEqual([sizeOf(null), sizeOf(400), folderWeekOf(null), folderWeekOf(0), folderWeekOf(3)], ["tamanho não lido", "400 B", "semana não lida", "sem mudanças", "3 na semana"]);

  const md = blocks("# Titulo\n\nTexto **forte**.\n- item um\n```js\nconst x = 1;\n```", "README.md");
  assert.deepEqual(md, [{ look: "title", text: "Titulo" }, { look: "words", text: "Texto forte." }, { look: "words", text: "· item um" }, { look: "code", text: "const x = 1;" }]);
  const inList = blocks("- item\n\n    ```json\n    [1,\n     2]\n    ```\ndepois", "README.md");
  assert.deepEqual(inList, [{ look: "words", text: "· item" }, { look: "code", text: "    [1,\n     2]" }, { look: "words", text: "depois" }]);
  const py = blocks("# Explica tudo\ndef f():\n    return 1", "forno.py");
  assert.deepEqual(py, [{ look: "words", text: "Explica tudo" }, { look: "code", text: "def f():\n    return 1" }]);
  const multiDoc = blocks('"""\nLinha 1\nLinha 2\n"""\ndef f():\n    return 1', "forno.py");
  assert.deepEqual(multiDoc, [{ look: "words", text: "Linha 1 Linha 2" }, { look: "code", text: "def f():\n    return 1" }]);
  const rawDoc = blocks('r"""Mostra --> na tela\n"""\ndef g():\n    return 2', "forno.py");
  assert.deepEqual(rawDoc, [{ look: "words", text: "Mostra --> na tela" }, { look: "code", text: "def g():\n    return 2" }]);
  const midString = blocks('x = """\nvalor\n"""\ndef h():\n    return 3', "forno.py");
  assert.deepEqual(midString, [{ look: "code", text: 'x = """\nvalor\n"""\ndef h():\n    return 3' }]);
  assert.match(fileWhyOf("too_large", 256 * 1024), /256 KB/);
  assert.match(fileWhyOf("binary", 256 * 1024), /não é texto/);
});

test("StructureView renders reading, failed, empty, unread and full branching states in Portuguese", { skip }, () => {
  const reading = textOf(renderToStaticMarkup(createElement(StructureView, viewProps({ levels: new Map() }))));
  assert.match(reading, /Lendo a estrutura do projeto/);

  const failed = textOf(renderToStaticMarkup(createElement(StructureView, viewProps({ levels: new Map(), rootFailed: "git failed" }))));
  assert.match(failed, /Não deu para ler a estrutura do projeto.*git failed.*Tentar de novo/);

  const empty = textOf(renderToStaticMarkup(createElement(StructureView, viewProps({ levels: new Map([[ROOT_KEY, level()]]) }))));
  assert.match(empty, /Nenhum arquivo encontrado na versão principal/);

  // `TreeUnread` notices and empty running/planned not shown as untouched
  const tasks = taskMapOf(land(), null);
  assert.equal(unreadItemOf({ kind: "lock", issue: null }, tasks), "Não dá para saber se mais uma tarefa está rodando");
  assert.equal(unreadItemOf({ kind: "running", issue: 12 }, tasks), "Ajustar o forno: não se sabe o que ela muda");
  assert.equal(unreadItemOf({ kind: "saved", issue: 99 }, tasks), "Tarefa 99: não foi lida");
  assert.equal(unreadNoticeOf([{ kind: "lock", issue: null }], tasks), "Não dá para saber se alguma tarefa mexe aqui: nem tudo foi lido");
  assert.equal(unreadNoticeOf([{ kind: "running", issue: 12 }], tasks), "Não dá para saber se “Ajustar o forno” mexe aqui");
  assert.equal(unreadNoticeOf([{ kind: "saved", issue: 99 }], tasks), "Não dá para saber se a tarefa 99 mexe aqui");

  const levels = sampleLevels();
  const unread = [{ kind: "lock", issue: null }, { kind: "saved", issue: 18 }];
  levels.set(ROOT_KEY, { ...levels.get(ROOT_KEY), behind: true, unread });
  const sensitive = levels.get(levelKey("Vitrine", "shop")).files[0];
  const fullHtml = renderToStaticMarkup(createElement(StructureView, viewProps({ levels, sensitiveFile: sensitive })));
  const full = textOf(fullHtml);
  assert.match(full, /O GitHub tem mudanças mais novas/);
  assert.match(full, /Não dá para saber se alguma tarefa mexe aqui: nem tudo foi lido \(2\)/);
  assert.doesNotMatch(fullHtml, /\[object Object\]/);
  assert.match(full, /Cozinha 2 arquivos · rodando não lido · fila não lida/);
  assert.match(full, /Vitrine/);
  assert.match(full, /3 arquivos · 1 rodando · 1 na fila · 1 sensível/);
  assert.match(full, /Opus 5\.6 constrói: Ajustar o forno/);
  assert.match(full, /ninguém escreveu para que serve/);
  assert.match(full, /Pedir descrição/);
  assert.match(full, /Não deu para ler scripts\/README\.md/);
  assert.match(full, /Ver no ninho/);
  assert.match(full, /Arquivo sensível: bread\.ts.*Mudou em 5 das últimas 20 entregas.*3 tarefas abertas mexem neste arquivo/);
  assert.match(fullHtml, /role="tree"/);
  assert.match(fullHtml, /role="treeitem"/);
  assert.match(fullHtml, /aria-expanded="true"/);

  // Active level with empty running/planned and unread says so instead of looking untouched
  const quiet = textOf(renderToStaticMarkup(createElement(StructureView, viewProps({ levels, focusedKey: levelKey("Cozinha", "") }))));
  assert.match(quiet, /Cozinha.*rodando não lido.*fila não lida/);

  // Way down to active file shows parent chain
  const way = wayFor(levels, flattenTree(levels, new Set([levelKey("Vitrine", "shop")]), new Set(), new Map()), fileKey("Vitrine", "shop/bread.ts"));
  assert.deepEqual(way.map((w) => w.name), ["Padaria", "Vitrine"]);
});

test("a look that failed keeps the last good list and says so", { skip }, () => {
  const draw = (more) => textOf(renderToStaticMarkup(createElement(StructureView, viewProps(more))));
  const whole = draw({ rootFailed: "git failed" });
  assert.match(whole, /A última leitura falhou, a lista é de antes.*bread\.ts/);
  assert.doesNotMatch(whole, /Não deu para ler a estrutura/);
  const withWhy = (why) => { const levels = sampleLevels(); levels.set(ROOT_KEY, { ...levels.get(ROOT_KEY), why }); return draw({ levels }); };
  const late = withWhy("fatal: shallow file has changed since we read it"); // Python answered, and git had failed
  assert.match(late, /A última leitura falhou, a lista é de antes.*bread\.ts/);
  assert.doesNotMatch(late, /fatal|parte mais nova/);
  const short = withWhy(readFileSync(new URL("../ant_farm/parts.py", import.meta.url), "utf8").match(/^SHORT = "(.+)"/m)[1]);
  assert.match(short, /só a parte mais nova do histórico/);
  assert.doesNotMatch(short, /A última leitura falhou/);
  const shop = levelKey("Vitrine", "shop"), errors = new Map([[shop, "git failed"]]), levels = sampleLevels();
  assert.match(draw({ errors }), /o que está aqui é de antes: git failed.*bread\.ts/);
  levels.delete(shop);
  assert.match(draw({ errors, levels }), /Não deu para abrir esta pasta: git failed/);
});

test("the way down says whether its last folder is open", { skip }, () => {
  const steps = (more) => [...renderToStaticMarkup(createElement(StructureView, viewProps(more))).split('role="tree"')[0].matchAll(/<button[^>]*aria-expanded="(\w+)"/g)].map((found) => found[1]);
  assert.deepEqual([steps(), steps({ expanded: new Set() })], [["true", "true"], ["true", "false"]]);
});

test("a description is asked for once, and not for a part that is not one folder", { skip }, () => {
  const draw = (more) => renderToStaticMarkup(createElement(StructureView, viewProps(more))), text = purposeIdeaText({ name: "precos", path: "shop/precos" });
  assert.match(draw(), /Pedir para escrever para que serve precos/);
  assert.doesNotMatch(draw(), /Pedir para escrever para que serve Cozinha/);
  assert.doesNotMatch(draw({ focusedKey: levelKey("Cozinha", "") }), /Pedir para escrever para que serve Cozinha/);
  const asked = draw({ requested: { [text]: "done" } });
  assert.match(asked, /Pedido guardado/);
  assert.doesNotMatch(asked, /Pedir para escrever para que serve precos/);
});

test("the row that has the keyboard is always one of the list, also when the chosen one is gone", { skip }, () => {
  for (const focusedKey of [null, ROOT_KEY, fileKey("Vitrine", "shop/gone.ts")])
    assert.equal(renderToStaticMarkup(createElement(StructureView, viewProps({ focusedKey }))).match(/role="treeitem"[^>]*tabindex="0"/g)?.length, 1);
});

test("Reader renders loading, text, empty and error states beside the list", { skip }, () => {
  const f = file("forno.py", "oven/forno.py", { size: 120, changed_week: true, sensitive: [{ rule: "shared", count: 2 }] });
  const tasks = taskMapOf(land(), null);
  const draw = (result) => textOf(renderToStaticMarkup(createElement(Reader, { file: f, result, tasks, onClose: noop })));
  assert.match(draw(null), /Abrindo…/);
  assert.match(draw({ path: f.path, size: 120, limit: 256 * 1024, text: "# Como assa\nprint(1)", why: null, said: null }), /Como assa.*print\(1\)/);
  assert.match(draw({ path: f.path, size: 0, limit: 256 * 1024, text: "", why: null, said: null }), /O arquivo está vazio/);
  assert.match(draw({ path: f.path, size: 900_000, limit: 256 * 1024, text: null, why: "too_large", said: null }), /Grande demais para ler aqui/);
  assert.match(draw({ path: f.path, size: 120, limit: 256 * 1024, text: null, why: "failed", said: "denied" }), /Não deu para ler o arquivo.*denied/);
});
