/** Takes pictures of the built page in the Edge that Windows has, with no window: node tests/pictures.mjs
 *
 * The land, the land from near and a nest with its card open, in both modes and two sizes, in ui/dist/pictures. Python is a stand-in
 * that answers with the invented projects of ui/src/lib/land.example.json, and the parts of ui/src/lib/parts.example.json. An error in the page or in its worker fails it. Beside
 * each picture, a file of the same name has what tests/eye.mjs found in that view, which fails nothing. Build the page before.
 * GitHub runs it (.github/workflows/pictures.yml). It is not the real window: docs/workflow.md says what is looked at there. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { eye } from "./eye.mjs";
import { faultOf, standIn } from "./stand_in.mjs";

const UI = fileURLToPath(new URL("../ui/", import.meta.url)), PICTURES = join(UI, "dist/pictures");
const EDGE = join(process.env["ProgramFiles(x86)"] ?? "", "Microsoft/Edge/Application/msedge.exe");
// The inside of a window of 900 x 600, the smallest that ant_farm/__main__.py allows, and the usual one of ui/AGENTS.md.
const SIZES = [[884, 561], [1366, 720]], MODES = ["dark", "light"];
const PATIENCE_MS = 20_000;
const read = (name) => JSON.parse(readFileSync(join(UI, "src/lib", name), "utf8")), HOUR = "2030-01-08T15:00:00-03:00";
const STAND_IN = `(${standIn})(${JSON.stringify(read("land.example.json"))}, ${JSON.stringify(read("parts.example.json").read)}, "${HOUR}")`;

/** The browser, by its own protocol: `send` asks, and `faults` has every error that a page or a worker had. */
async function openEdge(folder) {
  const edge = spawn(EDGE, ["--headless=new", "--disable-gpu", "--remote-debugging-port=0", `--user-data-dir=${folder}`, "--no-first-run", "--lang=pt-BR", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const gone = new Promise((done) => edge.once("exit", done));
  const address = await new Promise((yes, no) => {
    let said = "";
    edge.once("error", no);
    edge.once("exit", () => no(new Error(`Edge ended: ${said}`)));
    edge.stderr.on("data", (text) => { said += text; const found = said.match(/listening on (ws:\S+)/); if (found) yes(found[1]); });
  });
  const socket = new WebSocket(address), asked = new Map(), faults = [];
  await new Promise((yes, no) => { socket.onopen = yes; socket.onerror = () => no(new Error("Edge does not answer")); });
  const send = (method, params = {}, sessionId) => new Promise((yes, no) => {
    const id = asked.size + 1, fail = (why) => no(new Error(`${method}: ${why}`));
    asked.set(id, { yes, fail });
    setTimeout(fail, PATIENCE_MS, "no answer").unref();
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });
  socket.onmessage = ({ data }) => {
    const { id, result, error, method, params } = JSON.parse(data);
    if (id) return error ? asked.get(id).fail(error.message) : asked.get(id).yes(result);
    const fault = faultOf(method, params);
    if (fault) faults.push(fault);
    if (method === "Target.attachedToTarget" && params.waitingForDebugger) // a worker, which waits so that nothing it says is missed
      for (const start of ["Runtime.enable", "Runtime.runIfWaitingForDebugger"]) send(start, {}, params.sessionId).catch(() => {}); // it ended meanwhile
  };
  return { send, faults, close: async () => { send("Browser.close").catch(() => {}); await gone; } };
}

async function openPage({ send }, [width, height]) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" }), { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const tell = (method, params) => send(method, params, sessionId);
  for (const part of ["Runtime.enable", "Log.enable", "Page.enable"]) await tell(part);
  await tell("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  await tell("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await tell("Emulation.setTimezoneOverride", { timezoneId: "America/Sao_Paulo" });
  const run = async (expression) => {
    const { result, exceptionDetails } = await tell("Runtime.evaluate", { expression, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const until = async (what, holds) => {
    for (const end = Date.now() + PATIENCE_MS; !(await holds()); await new Promise((done) => setTimeout(done, 100)))
      if (Date.now() > end) throw new Error(`waited ${PATIENCE_MS / 1000} s in vain for ${what}`);
  };
  return { tell, run, until, close: () => send("Target.closeTarget", { targetId }) };
}

/** An error made on purpose in a page, and in a worker whose page handles it, as ui/src/scene/helper.ts does: if they are not seen, no other would be, and every page would look good. */
async function tryTheNet(edge) {
  const page = await openPage(edge, SIZES[0]), made = ["on purpose, page", "on purpose, worker"];
  await page.run(STAND_IN);
  await page.run(`setTimeout(() => { throw new Error("${made[0]}"); }); new Worker("data:text/javascript,throw new Error('${made[1]}')").onerror = (e) => e.preventDefault(); 0`);
  for (const one of made) await page.until(`the error made ${one}`, () => edge.faults.some((fault) => fault.includes(one)));
  await page.close();
  edge.faults.length = 0;
}

async function photograph(edge, address, mode, size) {
  const page = await openPage(edge, size), { tell, run, until } = page;
  const take = async (what) => {
    const { data } = await tell("Page.captureScreenshot", { format: "png" }), name = `${mode}-${size.join("x")}-${what}.png`;
    writeFileSync(join(PICTURES, name), data, "base64");
    const seen = await run(`(${eye})()`), count = Object.entries(Object.groupBy(seen, ({ rule }) => rule)).map(([rule, { length }]) => `${rule} ${length}`);
    writeFileSync(join(PICTURES, name.replace(".png", ".json")), `[${seen.map((one) => `\n${JSON.stringify(one)}`).join(",")}\n]\n`);
    console.log(`${name}: ${count.join(", ") || "nothing to say"}`); // it only tells: none of these fails the run
  };
  try {
    await tell("Page.addScriptToEvaluateOnNewDocument", { source: STAND_IN });
    await tell("Page.navigate", { url: `${address}#mode=${mode}&motion=little` }); // with little motion everything stands still
    await until("the land", () => run(`document.querySelector(".scene")?.dataset.at === "land" && resting()`));
    await take("1-land");
    await run(`for (let i = 0; i < 6; i++) document.querySelector('[aria-label="Aproximar"]').click(); stir()`); // as near as it goes
    await until("the cards of the land", () => run(`document.querySelector(".scene-card") !== null && resting()`));
    await take("2-land-near");
    await run(`dispatchEvent(new KeyboardEvent("keydown", { key: "l" }))`);
    await until("the list", () => run(`document.querySelector('[role="option"]') !== null`));
    await run(`document.querySelector('[role="option"][id$="-0"]').click(); stir()`); // the project 0, which has a question
    await until("the nest and its card", () => run(`document.querySelector(".scene").dataset.at === "nest" && document.querySelector("aside h2") !== null && resting()`));
    await take("3-nest");
  } catch (error) {
    edge.faults.push(`${mode}, ${size.join("x")}: ${error.message}`);
    await take("stuck").catch(() => {});
  }
  await page.close();
}

assert.ok(existsSync(EDGE), `there is no Edge in ${EDGE}`);
assert.ok(existsSync(join(UI, "dist/index.html")), "the page is not built: npm --prefix ui run build");
rmSync(PICTURES, { recursive: true, force: true });
mkdirSync(PICTURES);
const { preview } = await import(pathToFileURL(createRequire(join(UI, "package.json")).resolve("vite")).href);
const server = await preview({ root: UI, logLevel: "error", preview: { host: "127.0.0.1", port: 0 } });
const folder = mkdtempSync(join(tmpdir(), "ant-farm-pictures-"));
const edge = await openEdge(folder);
try {
  await tryTheNet(edge);
  for (const mode of MODES) for (const size of SIZES) await photograph(edge, `http://127.0.0.1:${server.httpServer.address().port}/`, mode, size);
} finally {
  await edge.close();
  await server.close();
  try { rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (error) { console.warn(`${folder} stays: ${error.message}`); }
}
if (edge.faults.length) {
  console.error(`The page has errors:\n${[...new Set(edge.faults)].join("\n")}`);
  process.exitCode = 1;
}
