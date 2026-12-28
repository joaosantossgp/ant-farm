/** One chamber, a stretch of tunnel and the mouth with a leaf, for `depth.html`: as today, with painted depth, and in 3D. The
 * same ants go on when the version changes. In the address: ?version=today|painted|solid&state=runs|waits|idle&ants=8|30&mode=light&motion=little */
import "../index.css";
import "../scene/partsDemo.css";
import "./demo.css";

import { Helper } from "../scene/helper.ts";
import { Loop } from "../scene/loop.ts";
import { clamp, nearing } from "../scene/math.ts";
import { PartsNest } from "../scene/partsNest.ts";
import { signElement, signOf } from "../scene/signs.ts";
import { coatOf, rgb } from "../scene/soils.ts";
import type { Look, Soil } from "../scene/types.ts";
import { FRAME, PILE_AT, point, seen, type Eye } from "./cave.ts";
import { REST, type Ask, type Painted, type View } from "./paint.ts";
import { PaintedStage } from "./painted.ts";
import { SolidStage } from "./solid.ts";
import { MIDDLE, type Stage } from "./stage.ts";
import { Swarm, type State } from "./swarm.ts";

const asked = new URLSearchParams(location.search), one = <T>(selector: string) => document.querySelector(selector) as T, SOIL: Soil = "terra-roxa";
const set = { version: (asked.get("version") ?? "painted") as "today" | "painted" | "solid", state: (asked.get("state") ?? "runs") as State, ants: Number(asked.get("ants") ?? 8), mode: (asked.get("mode") ?? "dark") as Look["mode"], motion: (asked.get("motion") ?? "normal") as Look["motion"] };
const told: string[] = [], took: number[] = [], root = document.documentElement, host = one<HTMLElement>("#stage");
const COLORS = [rgb(coatOf("Claude").color), rgb(coatOf("Codex").color)], SAYS: Record<State, string> = { runs: "construindo", waits: "espera por você", idle: "nada em andamento" };

let swarm = new Swarm(set.ants, COLORS), delivered = 31;
swarm.set(set.state);

// ---------------------------------------------------------------- what is written over the picture
function pill(): HTMLElement { const el = document.createElement("div"), b = document.createElement("b"); el.className = "part-pill"; b.append(document.createElement("i"), String(delivered)); el.append("Telas", b); return el; }
function chip(): HTMLElement {
  const el = document.createElement("div"); el.className = `part-task ${set.state}`;
  if (set.state !== "idle") el.append(signElement(set.state === "waits" ? "bell" : signOf("carrier")));
  el.append(set.state === "idle" ? SAYS.idle : `Filtro por data: ${SAYS[set.state]}`); return el;
}
const box = (name: string, x: number, y: number) => { const el = document.createElement("div"); el.className = name; el.style.left = `${x}px`; el.style.top = `${y}px`; return el; };

// ---------------------------------------------------------------- the versions
const size = () => ({ w: host.clientWidth, h: host.clientHeight, scale: Math.min(2, devicePixelRatio || 1) });
let stop = () => {}, changed = () => {}, draw = (_dt: number) => {};
const lean: Eye = { x: 0, y: 0 }, aim: Eye = { x: 0, y: 0 }, mood = { lean, lamp: 1, need: 0, edge: 1, light: false };

function today(): void {
  const wrap = document.createElement("div"), canvas = document.createElement("canvas"), words = document.createElement("div"), { w, h, scale } = size();
  wrap.className = "today"; words.id = "words"; wrap.append(canvas, words); wrap.style.width = `${w / 2}px`; wrap.style.height = `${h / 2}px`; host.append(wrap);
  let tags = new Map<string | null, [HTMLElement, HTMLElement]>();
  const write = () => { for (const [name, below] of tags.values()) { name.replaceChildren(pill()); below.replaceChildren(chip()); } };
  const nest = new PartsNest(canvas, words, { onTags: (all) => { tags = all; write(); }, onFail: (message) => told.push(message) }, new Helper());
  nest.margin = { left: 0, top: 0, right: 0, bottom: 25 };
  const show = () => {
    const state = ({ runs: "runs", waits: "waits", idle: "queued" } as const)[set.state];
    nest.show([{ id: "p", name: "Telas", size: 90, delivered, recent: 5 }], [{ id: 1, title: "Filtro por data", part: "p", ai: "Claude", state, work: state === "runs" ? "carrier" : null, cut: 0.5 }], { mode: set.mode, motion: set.motion, letter: 14.5, spacing: "normal" }, SOIL);
    write(); nest.loop.wake();
  };
  nest.size(w / 2, h / 2, scale * 2); nest.restart(); show(); nest.loop.start();
  stop = () => nest.loop.stop(); changed = show; draw = () => {};
}

function deep(kind: "painted" | "solid"): void {
  const canvas = document.createElement("canvas"), words = document.createElement("div"), { w, h, scale } = size(), free = h - 50, k = Math.min(w / FRAME.w, free / FRAME.h), x = (w - FRAME.w * k) / 2 - FRAME.x * k, y = (free - FRAME.h * k) * 0.35 - FRAME.y * k;
  words.id = "words"; host.append(canvas, words);
  const view: View = { width: Math.round(w * scale), height: Math.round(h * scale), k: k * scale, x: x * scale, y: y * scale }, ask: Ask = { view, soil: SOIL, light: set.mode === "light", whole: kind === "painted" };
  let stage: Stage | null = null, helper: Worker | null = null, gone = false;
  const fail = (message: string) => { told.push(message); words.append(Object.assign(document.createElement("div"), { className: "depth-fail", textContent: message })); };
  try { stage = kind === "painted" ? new PaintedStage(canvas) : new SolidStage(canvas, () => fail("O desenho em 3D parou: o Windows tirou a placa desta janela. Troque de versão e volte.")); } catch (error) { fail(error instanceof Error ? error.message : String(error)); }
  let ready = false; const asking = performance.now(), wait = Object.assign(document.createElement("div"), { className: "depth-wait", textContent: "Preparando o desenho…" });
  if (stage) {
    words.append(wait);
    // it paints once and goes: its memory goes with it
    helper = new Worker(new URL("./paint.worker.ts", import.meta.url), { type: "module" });
    helper.onmessage = ({ data }: MessageEvent<Painted>) => { helper?.terminate(); helper = null; if (gone) return; stage!.show(view, data, ask.light); ready = true; loop.wake(); };
    helper.onerror = (e) => fail(`A pintura falhou: ${e.message}`);
  }
  const name = box("part-name", x + MIDDLE[0] * k, y + 214 * k), below = box("part-tasks", x + MIDDLE[0] * k, y + 476 * k), pile = seen(point(PILE_AT.d, PILE_AT.v), REST), call = box("depth-call", x + pile[0] * k, y + (pile[1] - 44) * k);
  call.append(signElement("bell")); words.append(name, below, call);
  changed = () => { name.replaceChildren(pill()); below.replaceChildren(chip()); call.hidden = set.state !== "waits"; call.style.display = call.hidden ? "none" : ""; loop.wake(); };
  draw = (dt) => {
    if (!ready || !stage) return;
    const still = set.motion === "little";
    if (!still) for (let left = dt; left > 0.0005; left -= 1 / 60) swarm.step(Math.min(1 / 60, left));
    const go = still ? 1 : nearing(dt, 4), to = set.state === "waits" ? 1 : 0;
    lean.x += ((still ? 0 : aim.x) - lean.x) * go; lean.y += ((still ? 0 : aim.y) - lean.y) * go;
    mood.need += (to - mood.need) * go; mood.edge += (+(set.state !== "idle") - mood.edge) * go;
    mood.lamp = swarm.lamp; mood.light = ask.light;
    stage.frame(swarm, mood);
    if (wait.isConnected) { wait.remove(); canvas.dataset.ready = ""; took.push(Math.round(performance.now() - asking)); }
  };
  stop = () => { gone = true; helper?.terminate(); stage?.stop(); canvas.width = canvas.height = 0; };
  changed();
  helper?.postMessage(ask);
}
const loop = new Loop(() => (set.version !== "today" && set.motion === "normal" ? 2 : 0), (dt) => draw(dt));
function open(): void { stop(); host.replaceChildren(); if (set.version === "today") today(); else deep(set.version); }

// ---------------------------------------------------------------- the bar
const CHOICES: { key: string; name: string; of: keyof typeof set; values: [unknown, string][] }[] = [
  { key: "v", name: "Versão", of: "version", values: [["today", "Hoje"], ["painted", "A: pintada"], ["solid", "B: 3D"]] },
  { key: "e", name: "Tarefa", of: "state", values: [["runs", "andando"], ["waits", "espera por mim"], ["idle", "parada"]] },
  { key: "f", name: "Formigas", of: "ants", values: [[8, "8"], [30, "30"]] },
  { key: "m", name: "Movimento", of: "motion", values: [["normal", "sim"], ["little", "pouco"]] },
  { key: "l", name: "Cor", of: "mode", values: [["dark", "escuro"], ["light", "claro"]] },
];
function choose(of: keyof typeof set, value: unknown): void {
  Object.assign(set, { [of]: value });
  if (of === "ants") { swarm = new Swarm(set.ants, COLORS); swarm.set(set.state); }
  if (of === "state") swarm.set(set.state);
  // without movement one sees how it ends up
  if (set.motion === "little" && (of === "state" || of === "ants" || of === "motion")) for (let i = 0; i < 60 * 14; i++) swarm.step(1 / 60);
  bar();
  if (of === "version" || of === "mode") open(); else changed();
}
function bar(): void {
  Object.assign(root.dataset, { mode: set.mode, motion: set.motion, spacing: "normal" });
  root.style.fontSize = "13.6px";
  one<HTMLElement>("#bar").replaceChildren(...CHOICES.map(({ key, name, of, values }) => {
    const field = document.createElement("fieldset");
    field.append(`${name} (${key.toUpperCase()})`, ...values.map(([value, text]) => Object.assign(document.createElement("button"), { textContent: text, ariaPressed: String(set[of] === value), onclick: () => choose(of, value) })));
    return field;
  }));
}
addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const choice = CHOICES.find((o) => o.key === e.key.toLowerCase());
  if (choice) { const i = choice.values.findIndex(([v]) => v === set[choice.of]); choose(choice.of, choice.values[(i + 1) % choice.values.length][0]); }
});
host.addEventListener("pointermove", (e) => { aim.x = clamp((e.clientX / innerWidth) * 2 - 1, -1, 1) * -14; aim.y = clamp((e.clientY / innerHeight) * 2 - 1, -1, 1) * -14; });
host.addEventListener("pointerleave", () => { aim.x = aim.y = 0; });
bar();
let first = true;
new ResizeObserver(() => { if (!host.clientWidth) return; if (first) { first = false; return open(); } clearTimeout(waiting); waiting = window.setTimeout(open, 180); }).observe(host);
let waiting = 0;
loop.start();
// as in main.tsx: every ant drawn leaves something behind
const { gc } = window as { gc?: () => void };
if (gc) setInterval(gc, 3000);
/** For a script that drives the page. */
Object.assign(window, { demo: { set, told, took, choose, aim, swarm: () => swarm } });
