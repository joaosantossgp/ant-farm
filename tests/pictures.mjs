/** Takes pictures of the built page in the Edge that Windows has, with no window: node tests/pictures.mjs
 *
 * The land, the land from near and a nest with its card open, in both modes and two sizes, in ui/dist/pictures; and each of the STATES of tests/stand_in.mjs, in both
 * modes and the smallest size, or the usual one where it is `wide`: one that does not show its words fails it. When time runs out, light ones are left out, and after a fault the dark ones too, and it says which. Python is a stand-in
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
import { faultOf, standIn, STATES } from "./stand_in.mjs";

const UI = fileURLToPath(new URL("../ui/", import.meta.url)), PICTURES = join(UI, "dist/pictures");
const EDGE = join(process.env["ProgramFiles(x86)"] ?? "", "Microsoft/Edge/Application/msedge.exe");
// The inside of a window of 900 x 600, the smallest that ant_farm/__main__.py allows, and the usual one of ui/AGENTS.md.
const SIZES = [[884, 561], [1366, 720]], MODES = ["dark", "light"];
const PATIENCE_MS = 20_000;
/** Since the script began: after it no light picture is begun, and none at all once something failed. The whole run on GitHub, with the install and the build, is to stay under 4 minutes, and is ended at 5. */
const LATE_MS = 150_000;
const read = (name) => JSON.parse(readFileSync(join(UI, "src/lib", name), "utf8")), HOUR = "2030-01-08T15:00:00-03:00";
const LAND = read("land.example.json"), PARTS = read("parts.example.json").read;
const standInOf = ({ change, fails = {}, chosen = {} } = {}) => `(${standIn})(${JSON.stringify(change ? change(LAND) : LAND)}, ${JSON.stringify(PARTS)}, "${HOUR}", ${JSON.stringify(fails)}, ${JSON.stringify(chosen)})`;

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
  await page.run(standInOf());
  await page.run(`setTimeout(() => { throw new Error("${made[0]}"); }); new Worker("data:text/javascript,throw new Error('${made[1]}')").onerror = (e) => e.preventDefault(); 0`);
  for (const one of made) await page.until(`the error made ${one}`, () => edge.faults.some((fault) => fault.includes(one)));
  await page.close();
  edge.faults.length = 0;
}

/** Opens what the state is about, by the search, and waits for the words that prove it. */
async function goTo({ find, typed = find, at = "land", words, then = [] }, { tell, run, until }) {
  if (typed) {
    await run(`dispatchEvent(new KeyboardEvent("keydown", { key: "/" }))`);
    await until("the search", () => run(`document.querySelector("dialog input") !== null`));
    // by the setter of the browser: React puts its own on the field, and would hear no change
    await run(`{ const field = document.querySelector("dialog input"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, ${JSON.stringify(typed)}); field.dispatchEvent(new Event("input", { bubbles: true })); }`);
  }
  if (find) {
    const found = `[...document.querySelectorAll('dialog [role="option"]')].find((one) => one.textContent.includes(${JSON.stringify(find)}))`;
    await until(`"${find}" in the search`, () => run(`${found} !== undefined`));
    await run(`${found}.click()`);
  }
  const says = (some) => run(`document.body.innerText.includes(${JSON.stringify(some)})`);
  for (const some of words) await until(`the words "${some}"`, () => says(some));
  for (const { click, press, write, on, change, words, gone, seen } of then) {
    if (change) await run(`turn(${JSON.stringify(change(LAND))})`);
    else if (press) for (const type of [press === "Enter" ? "keyDown" : "rawKeyDown", "keyUp"]) await tell("Input.dispatchKeyEvent", { type, key: press, ...(type === "keyDown" ? { text: "\r" } : {}) }); // Enter clicks a button only with its letter
    else if (write) await tell("Input.insertText", { text: write });
    else await run(`[...document.querySelectorAll("button")].findLast((one) => !one.disabled && one.textContent.startsWith(${JSON.stringify(click)})).click()`);
    for (const some of words) await until(`the words "${some}"`, () => says(some));
    if (press) await until(`the focus on "${on}"`, () => run(`document.activeElement !== document.body && (document.activeElement.textContent || document.activeElement.ariaLabel || "").startsWith(${JSON.stringify(on)})`));
    // what is under another part has its words in the page, and the person does not see them
    if (seen) await until(`"${seen}" to be on top`, () => run(`(() => { const one = [...document.querySelectorAll("button")].find((some) => some.textContent.startsWith(${JSON.stringify(seen)})), { x, y, width, height } = one.getBoundingClientRect(); return one.contains(document.elementFromPoint(x + width / 2, y + height / 2)); })()`));
    if (gone) await until(`"${gone}" to go`, async () => !(await says(gone)));
  }
  await run("stir()");
  await until(`the ${at} to rest`, () => run(`document.querySelector(".scene").dataset.at === "${at}" && resting()`));
}

/** Enters a project with the pointer, leaves it by button, Esc, wheel and mid-close, and enters it again with no change from Python. */
async function tryReenter(edge, address) {
  for (const motion of ["little", "normal"]) {
    const page = await openPage(edge, SIZES[1]), { tell, run, until } = page;
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    const clickAt = async (x, y) => {
      await tell("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      await wait(120); // past Home.tsx's 60 ms hover wait
      await tell("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
      await tell("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
    };
    const at = (where) => until(`${motion}: ${where}`, () => run(`document.querySelector(".scene")?.dataset.at === "${where}" && resting()`));
    try {
      await tell("Page.addScriptToEvaluateOnNewDocument", { source: standInOf() });
      await tell("Page.navigate", { url: `${address}#mode=dark&motion=${motion}` });
      await at("land");
      // find a project mouth/name on the land by pointer
      let spot = null;
      for (let y = 160; y < 640 && !spot; y += 24) for (let x = 360; x < 1260 && !spot; x += 24) {
        await tell("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
        if (await run(`document.querySelector(".scene-land").style.cursor === "pointer"`)) spot = [x, y];
      }
      assert.ok(spot, `${motion}: found no project with the pointer`);
      const [x, y] = spot;
      await clickAt(x, y);
      await run("stir()");
      await at("nest");
      // leave with "Terreno", re-enter with pointer
      await run(`[...document.querySelectorAll("header button")].find((b) => b.textContent.includes("Terreno")).click(); stir()`);
      await at("land");
      await clickAt(x, y);
      await run("stir()");
      await at("nest");
      // leave with Esc (closing any open sheet first), re-enter with pointer
      for (let n = 0; n < 4 && await run(`document.querySelector("header button")?.textContent.includes("Terreno") ?? false`); n++) {
        for (const type of ["rawKeyDown", "keyUp"]) await tell("Input.dispatchKeyEvent", { type, key: "Escape" });
        await wait(60);
      }
      await run("stir()");
      await at("land");
      await clickAt(x, y);
      await run("stir()");
      await at("nest");
      // leave with wheel over the middle of the nest (clear of the day list and sheet), re-enter with pointer
      await tell("Input.dispatchMouseEvent", { type: "mouseWheel", x: 680, y: 360, deltaX: 0, deltaY: 120 });
      await run("stir()");
      await at("land");
      await clickAt(x, y);
      await run("stir()");
      await at("nest");
      if (motion === "normal") {
        const leave = () => run(`[...document.querySelectorAll("header button")].find((b) => b.textContent.includes("Terreno")).click()`);
        // leave and click the project while the ground is still closing
        await leave();
        await until("closing cut", () => run(`document.querySelector(".scene")?.dataset.at === "cut"`));
        for (const type of ["mousePressed", "mouseReleased"]) await tell("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
        await run("stir()");
        await at("nest");
        // and the same by the day list
        const pickDay = (want) => run(`(() => { const b = [...document.querySelectorAll('[data-lines] section[aria-label="Com você"] button')].find((one) => one.textContent.includes(${JSON.stringify(want)})); if (!b) return false; b.click(); return true; })()`);
        let name = await run(`document.querySelector("header h1")?.textContent ?? ""`);
        await leave();
        await until("closing cut", () => run(`document.querySelector(".scene")?.dataset.at === "cut"`));
        if (!(await pickDay(name))) {
          await at("land");
          name = "Loja";
          assert.ok(await pickDay(name), "Loja in the day list");
          await run("stir()");
          await at("nest");
          await leave();
          await until("closing cut", () => run(`document.querySelector(".scene")?.dataset.at === "cut"`));
          assert.ok(await pickDay(name), "re-enter Loja while closing");
        }
        await run("stir()");
        await at("nest");
      }
    } catch (error) {
      const fault = `reenter (${motion}): ${error.message}`;
      edge.faults.push(fault);
      console.error(fault);
    } finally {
      await page.close();
    }
  }
}

/** The three views, or the one of a `state`. */
async function photograph(edge, address, mode, size, state) {
  const page = await openPage(edge, size), { tell, run, until } = page;
  const take = async (what) => {
    const { data } = await tell("Page.captureScreenshot", { format: "png" }), name = `${mode}-${size.join("x")}-${what}.png`;
    writeFileSync(join(PICTURES, name), data, "base64");
    const seen = await run(`(${eye})()`), count = Object.entries(Object.groupBy(seen, ({ rule }) => rule)).map(([rule, { length }]) => `${rule} ${length}`);
    writeFileSync(join(PICTURES, name.replace(".png", ".json")), `[${seen.map((one) => `\n${JSON.stringify(one)}`).join(",")}\n]\n`);
    console.log(`${name}: ${count.join(", ") || "nothing to say"}`); // it only tells: none of these fails the run
  };
  try {
    await tell("Page.addScriptToEvaluateOnNewDocument", { source: standInOf(state) });
    await tell("Page.navigate", { url: `${address}#mode=${mode}&motion=little` }); // with little motion everything stands still
    await until("the land", () => run(`document.querySelector(".scene")?.dataset.at === "land" && resting()`));
    if (state) {
      await goTo(state, page);
      return await take(state.name);
    }
    await take("1-land");
    await run(`for (let i = 0; i < 6; i++) document.querySelector('[aria-label="Aproximar"]').click(); stir()`); // as near as it goes
    await until("the cards of the land", () => run(`document.querySelector(".scene-card") !== null && resting()`));
    await take("2-land-near");
    await run(`dispatchEvent(new KeyboardEvent("keydown", { key: "l" }))`);
    await until("the list", () => run(`document.querySelector('[role="option"]') !== null`));
    await run(`document.querySelector('[role="option"][id$="-0"]').click(); stir()`); // the project 0, which has a question
    await until("the nest and its card", () => run(`document.querySelector(".scene").dataset.at === "nest" && document.querySelector("aside[aria-live] h2") !== null && resting()`));
    await take("3-nest");
  } catch (error) {
    const fault = `${mode}, ${size.join("x")}${state ? `, ${state.name}` : ""}: ${error.message}`;
    edge.faults.push(fault);
    console.error(fault); // at once: a run that GitHub ends does not reach the list at the end
    await take(state ? `${state.name}-stuck` : "stuck").catch(() => {});
  } finally {
    await page.close();
  }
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
  const address = `http://127.0.0.1:${server.httpServer.address().port}/`, left = [];
  await tryReenter(edge, address);
  for (const mode of MODES) for (const [size, state] of [...SIZES.map((size) => [size]), ...STATES.map((state) => [SIZES[state.wide ? 1 : 0], state])]) { // every dark one before the first light one
    if (performance.now() > LATE_MS && (mode === "light" || edge.faults.length)) left.push(`${mode} ${state?.name ?? size.join("x")}`);
    else await photograph(edge, address, mode, size, state);
  }
  if (left.length) console.warn(`No time left, so these have no picture: ${left.join(", ")}`);
} finally {
  await edge.close();
  await server.close();
  try { rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (error) { console.warn(`${folder} stays: ${error.message}`); }
}
if (edge.faults.length) {
  console.error(`The page has errors:\n${[...new Set(edge.faults)].join("\n")}`);
  process.exitCode = 1;
}
