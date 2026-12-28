/** An invented project for `parts.html`, where tasks live from the click on "Começar" to the grain in about a minute, again
 * and again. In the address: ?parts=3|7|14&tasks=0|1|4|9&pace=1&mode=light&motion=little */
import "../index.css";
import "./partsDemo.css";

import { Helper } from "./helper.ts";
import { PartsNest } from "./partsNest.ts";
import { signElement, signOf } from "./signs.ts";
import type { Body, Leaf, Look, Part } from "./types.ts";

const asked = new URLSearchParams(location.search), one = <T>(selector: string) => document.querySelector(selector) as T;
const set = { parts: Number(asked.get("parts") ?? 3), tasks: Number(asked.get("tasks") ?? 1), pace: Number(asked.get("pace") ?? 1), mode: (asked.get("mode") ?? "dark") as Look["mode"], motion: (asked.get("motion") ?? "normal") as Look["motion"] };

const NAMES: [name: string, size: number, delivered: number, recent: number][] = [
  ["Telas", 90, 31, 5], ["Dados", 60, 12, 2], ["Testes", 34, 5, 1], ["Documentos", 18, 9, 3], ["Relatórios", 40, 64, 6], ["Site", 22, 3, 0], ["Entrada", 12, 1, 1],
  ["Cadastro", 30, 18, 0], ["Avisos", 9, 2, 0], ["Busca", 16, 7, 2], ["Pagamentos", 44, 27, 3], ["Tradução", 6, 0, 0], ["Impressão", 8, 4, 0], ["Ajuda", 5, 11, 1],
];
const TITLES = ["Filtro por data", "Gráfico de vendas", "Tabela de preços", "Busca por nome", "Conferir totais", "Menu do lado", "Aviso de atraso", "Tela de entrada", "Lista de clientes", "Somar por mês", "Botão de voltar", "Exportar a lista"];
const AIS = ["Claude", "Claude", "Codex", "Gemini"];

type Task = Leaf & { age: number; stage: number; trouble: "asks" | "fails" | "refused" | null; held: number };
/** Seconds of each moment. The first is what passes between the click and the first sign of the driver. */
const LIFE: [state: Leaf["state"], work: Body, seconds: number][] = [["called", null, 6], ["runs", "scout", 11], ["runs", "carrier", 16], ["runs", "gardener", 6], ["runs", "soldier", 5], ["done", null, 9]];
const SAYS = ["chamada, a vigia vai ver", "pesquisando", "construindo", "testando", "revisando", "pronta, vira grão"];

let parts: Part[] = [], tasks: Task[] = [], count = 0, again = 0;
const partFor = (i: number) => (set.tasks >= 9 && i % 9 === 4 ? null : parts[(set.tasks <= 1 ? [1, 2, 0] : [0, 0, 1, 2, 0, 1, 3, 2, 4, 5, 8, 6])[i % (set.tasks <= 1 ? 3 : 12)] % parts.length].id);
function task(stage = -1, age = 0): Task {
  const i = count++;
  return { id: i + 1, title: TITLES[i % TITLES.length], part: partFor(i), ai: AIS[i % 4], state: "queued", work: null, cut: 0, age, stage, held: 0, trouble: set.tasks >= 4 && i % 9 === 1 ? "asks" : set.tasks >= 9 && i % 9 === 7 ? "fails" : null };
}
function begin(): void {
  parts = NAMES.slice(0, set.parts).map(([name, size, delivered, recent], i) => ({ id: `p${i}`, name, size, delivered, recent }));
  count = again = 0;
  nest.restart();
  // opened in the middle of its life, but for one task alone: its story is told from the click on
  const at: [number, number][] = set.tasks <= 1 ? [] : [[2, 7], [2, 9], [3, 2], [4, 1], [2, 3], [1, 2], [3, 4], [2, 8], [2, 12]];
  tasks = [...at.slice(0, set.tasks).map(([stage, age]) => task(stage, age)), ...Array.from({ length: 4 }, () => task())];
  tell();
}
/** Where a task stands, from its stage and its age. */
function place(t: Task): void {
  if (t.stage < 0) { Object.assign(t, { state: "queued", work: null, cut: 0 }); return; }
  const [state, work, seconds] = LIFE[t.stage];
  Object.assign(t, { state: t.held > 0 ? (t.trouble === "asks" ? "waits" : "failed") : state, work: t.held > 0 ? null : work, cut: t.stage < 2 ? 0 : t.stage > 2 ? 1 : Math.min(1, 0.2 + t.age / seconds) });
}
function live(dt: number): void {
  for (const t of tasks) {
    if (t.stage < 0) continue;
    if (t.held > 0) { if ((t.held -= dt) <= 0) t.trouble = null; continue; }
    // this story waits for its ants, so that each stage is seen: in the real thing a stage takes minutes
    if ((t.stage !== 3 && t.stage !== 4) || nest.colony.ants.some((a) => a.job?.leaf.id === t.id && a.duty === t.work && a.arrived) || set.motion === "little") t.age += dt;
    if (t.trouble === "refused" && t.age > 4) { Object.assign(t, { stage: -1, age: 0, trouble: null }); continue; }
    if ((t.trouble === "asks" || t.trouble === "fails") && t.stage === 2 && t.age > 10) { t.held = 16; continue; }
    if (t.age <= LIFE[t.stage][2]) continue;
    t.stage++; t.age = 0;
    if (LIFE[t.stage]?.[0] === "done") { const part = parts.find((p) => p.id === t.part); if (part) { part.delivered++; part.recent++; } }
  }
  tasks = tasks.filter((t) => t.stage < LIFE.length);
  while (tasks.filter((t) => t.stage < 0).length < 4) tasks.push(task());
  const busy = tasks.filter((t) => t.stage >= 0 && t.stage < 5).length;
  if (busy >= set.tasks) again = 2; else if ((again -= dt) < 0) start();
}
const start = (which = tasks.find((t) => t.stage < 0)) => { if (which && which.stage < 0) { which.stage = 0; which.age = 0; again = 2; } };

// ---------------------------------------------------------------- the page
const canvas = one<HTMLCanvasElement>("#stage canvas"), words = one<HTMLElement>("#words"), tip = document.createElement("div");
tip.className = "part-tip"; tip.hidden = true; words.append(tip);
export const told: string[] = [];
let boxes = new Map<string | null, [HTMLElement, HTMLElement]>(), over: number | null = null, picked: number | null = null;
const saysOf = (t: Task) => (t.state === "waits" ? "espera por você" : t.state === "failed" ? "falhou" : t.stage < 0 ? "na fila; o clique começa" : SAYS[t.stage]);
const partName = (id: string | null) => parts.find((p) => p.id === id)?.name ?? "Sem lugar certo";
const nest = new PartsNest(canvas, words, {
  onTags: (tags) => { boxes = tags; write(); },
  onPick: (id) => pick(id),
  onOver: (id, x, y) => {
    const t = tasks.find((q) => q.id === id);
    if (over !== id) { over = id; write(); }
    tip.hidden = !t;
    if (t) { tip.replaceChildren(t.title, Object.assign(document.createElement("small"), { textContent: ` · ${partName(t.part)} · ${saysOf(t)}` })); tip.style.left = `${Math.max(150, Math.min(innerWidth - 150, x))}px`; tip.style.top = `${Math.max(34, y - 16)}px`; }
  },
  onFail: (message) => told.push(message),
}, new Helper());
nest.margin = { left: 0, top: 0, right: 0, bottom: 50 };
function pick(id: number): void { const t = tasks.find((q) => q.id === id); picked = id; if (t && t.stage < 0) start(t); tell(); }

let said = "";
function write(): void {
  const key = JSON.stringify([parts.map((p) => [p.name, nest.colony.shown(p.id)]), tasks.map((t) => [t.id, t.state, t.work, t.part]), over, [...boxes.keys()]]);
  if (key === said && boxes.values().next().value?.[0].firstChild) return;
  said = key;
  for (const [id, [name, below]] of boxes) {
    const part = parts.find((p) => p.id === id), pill = document.createElement("div"), number = document.createElement("b");
    pill.className = `part-pill${part ? "" : " lost"}`;
    number.append(document.createElement("i"), String(nest.colony.shown(id)));
    pill.append(partName(id), ...(part ? [number] : []));
    pill.title = part ? `${nest.colony.shown(id)} entregues em ${part.name}` : "Ninguém sabe a que parte pertencem";
    name.replaceChildren(pill);
    const rank = { waits: 0, failed: 1, runs: 2, done: 3, called: 4, queued: 5 };
    below.replaceChildren(...tasks.filter((t) => (parts.some((p) => p.id === t.part) ? t.part : null) === id && !["queued", "called", "done"].includes(t.state)).sort((a, b) => rank[a.state] - rank[b.state]).map((t) => {
      const chip = document.createElement("button");
      chip.className = `part-task ${t.state}${over === t.id ? " on" : ""}`;
      chip.append(signElement(t.state === "waits" ? "bell" : t.state === "failed" ? "alert" : signOf(t.work)), Object.assign(document.createElement("span"), { textContent: t.title }));
      chip.title = `${t.title}: ${saysOf(t)}`;
      chip.onpointerenter = () => nest.point(t.id, 0, -99);
      chip.onpointerleave = () => nest.point(null);
      chip.onclick = () => pick(t.id);
      return chip;
    }));
  }
  fit();
}
/** The names of tasks that would lie over another name are only signs, side by side. */
function fit(): void {
  const all = [...boxes.values()], rect = (el: HTMLElement) => el.getBoundingClientRect(), meet = (a: DOMRect, b: DOMRect) => a.width && b.width && a.left < b.right + 4 && b.left < a.right + 4 && a.top < b.bottom + 2 && b.top < a.bottom + 2;
  for (const [, below] of all) below.classList.remove("small");
  for (const [name, below] of all) { const at = rect(below); if (at.bottom > innerHeight - 52 || all.some(([n, b]) => (n !== name && meet(at, rect(n))) || (b !== below && meet(at, rect(b))))) below.classList.add("small"); }
}
function tell(): void {
  for (const t of tasks) place(t);
  const look: Look = { mode: set.mode, motion: set.motion, letter: 14.5, spacing: "normal" };
  nest.speed = set.pace;
  nest.show(parts, tasks.map(({ id, title, part, state, work, ai, cut }) => ({ id, title, part, state, work, ai, cut })), look, "terra-roxa");
  write();
  const t = tasks.find((q) => q.id === picked) ?? tasks.find((q) => q.stage >= 0);
  one<HTMLOutputElement>("#top output").textContent = t ? `${t.title} (${partName(t.part)}): ${saysOf(t)}` : "Nada em andamento";
}

// ---------------------------------------------------------------- the bar
const root = document.documentElement, bar = one<HTMLElement>("#bar");
const CHOICES: { key: string; name: string; of: keyof typeof set; values: [unknown, string][]; fresh?: true }[] = [
  { key: "p", name: "Partes", of: "parts", values: [[3, "3"], [7, "7"], [14, "14"]], fresh: true },
  { key: "t", name: "Tarefas", of: "tasks", values: [[0, "0"], [1, "1"], [4, "4"], [9, "9"]], fresh: true },
  { key: "r", name: "Ritmo", of: "pace", values: [[0.5, "lento"], [1, "normal"], [2, "rápido"]] },
  { key: "m", name: "Movimento", of: "motion", values: [["normal", "sim"], ["little", "pouco"]] },
  { key: "l", name: "Cor", of: "mode", values: [["dark", "escuro"], ["light", "claro"]] },
];
const running = () => tasks.filter((t) => t.stage > 0 && t.stage < 5 && t.held <= 0);
const ACTS: [key: string, name: string, act: () => void][] = [
  ["c", "Começar", () => start()],
  ["n", "Começar e ser recusada", () => { const t = tasks.find((q) => q.stage < 0); if (t) { t.trouble = "refused"; start(t); } }],
  ["x", "Parar", () => { const t = running().sort((a, b) => b.cut * +(b.stage === 2) - a.cut * +(a.stage === 2))[0]; if (t) { Object.assign(t, { stage: -1, age: 0 }); again = 12; } }],
  ["e", "Esperar por mim", () => { const t = running()[0]; if (t) { t.trouble = "asks"; t.held = 16; } }],
];
function choose(of: keyof typeof set, value: unknown, fresh?: true): void { Object.assign(set, { [of]: value }); draw(); if (fresh) begin(); else tell(); }
function draw(): void {
  Object.assign(root.dataset, { mode: set.mode, motion: set.motion, spacing: "normal" });
  root.style.fontSize = "13.6px";
  bar.replaceChildren(...CHOICES.map(({ key, name, of, values, fresh }) => {
    const field = document.createElement("fieldset");
    field.append(`${name} (${key.toUpperCase()})`, ...values.map(([value, text]) => Object.assign(document.createElement("button"), { textContent: text, ariaPressed: String(set[of] === value), onclick: () => choose(of, value, fresh) })));
    return field;
  }));
  one<HTMLElement>("#top .acts").replaceChildren(...ACTS.map(([key, name, act]) => Object.assign(document.createElement("button"), { textContent: `${name} (${key.toUpperCase()})`, onclick: () => { act(); tell(); } })));
}
addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const key = e.key.toLowerCase(), choice = CHOICES.find((o) => o.key === key), act = ACTS.find((o) => o[0] === key);
  if (choice) { const i = choice.values.findIndex(([v]) => v === set[choice.of]); choose(choice.of, choice.values[(i + 1) % choice.values.length][0], choice.fresh); }
  if (act) { act[2](); tell(); }
});
draw();
new ResizeObserver(() => { const { clientWidth: w, clientHeight: h } = one<HTMLElement>("#stage"); if (w && h) nest.size(w, h, Math.min(2, devicePixelRatio || 1)); }).observe(one("#stage"));
begin();
nest.loop.start();
let last = performance.now();
setInterval(() => { const now = performance.now(), dt = Math.min(0.5, (now - last) / 1000) * set.pace; last = now; live(dt); tell(); }, 200);
/** For a script that drives the page. */
Object.assign(window, { demo: { nest, set, told, choose, act: (key: string) => { ACTS.find((o) => o[0] === key)![2](); tell(); }, tasks: () => tasks, start } });
