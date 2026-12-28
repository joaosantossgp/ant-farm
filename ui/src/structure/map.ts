/** The project from above, as fields: each folder has the ground its size asks for, and its color is how lately it changed. */
import { voronoiTreemap, type Cell } from "d3-voronoi-treemap";

import { drawAntAbove } from "../scene/antAbove.ts";
import { Loop } from "../scene/loop.ts";
import { chance, seedOf, sheet, TAU, type Point } from "../scene/math.ts";
import { glow, shine } from "../scene/nestGround.ts";
import { coatOf, HEATS, inkOn, INSIDE, readable, soilAt, tones, triple } from "../scene/soils.ts";
import type { Look, Soil } from "../scene/types.ts";
import { heatOf, rowsOf, type Folder, type Node, type Task } from "./tree.ts";
import { Zoom } from "./zoom.ts";

export type Field = { node: Node; polygon: Point[]; x: number; y: number; /** How far its middle is from its edge. */ room: number; path: Path2D; inner: Field[] };
type Made = Omit<Cell, "children"> & { node: Node; children?: Made[] };
type Ant = { task: Task; x: number; y: number; turn: number; walked: number };
type Events = { onPlaced(fields: Field[]): void; onOver(node: Node | null, x: number, y: number): void; onPick(node: Node): void };
/** Fields at one level, and the ones drawn inside each of them. */
const FIELDS = 15, INNER = 12, EDGE = 26;

const middle = (p: Point[]): Point => {
  let a = 0, x = 0, y = 0;
  p.forEach(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length], k = ax * by - bx * ay; a += k; x += (ax + bx) * k; y += (ay + by) * k; });
  return a ? [x / (3 * a), y / (3 * a)] : p[0];
};
const roomOf = (p: Point[], [x, y]: Point) => Math.min(...p.map(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; return Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / (Math.hypot(bx - ax, by - ay) || 1); }));
/** The same outline, `by` pixels smaller, with soft corners. */
function soften(p: Point[], [x, y]: Point, room: number, by: number): Path2D {
  const k = Math.max(0.2, 1 - by / Math.max(1, room)), path = new Path2D(), all: Point[] = [], bend = Math.min(13, room * 0.35);
  const corner = p.map(([a, b]): Point => [x + (a - x) * k, y + (b - y) * k]);
  corner.forEach(([a, b], i) => { const [c, d] = corner[(i + 1) % corner.length], long = Math.hypot(c - a, d - b), cut = Math.min(0.5, bend / (long || 1)); all.push([a + (c - a) * cut, b + (d - b) * cut], [c - (c - a) * cut, d - (d - b) * cut]); });
  path.moveTo(...all[0]);
  for (let i = 0; i < corner.length; i++) { path.lineTo(...all[i * 2 + 1]); path.quadraticCurveTo(...corner[(i + 1) % corner.length], ...all[(i * 2 + 2) % all.length]); }
  path.closePath();
  return path;
}
const inside = (p: Point[], x: number, y: number) => p.reduce((yes, [ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !yes : yes; }, false);

/** Where the words of a field go: over its widest part, and not over who works in it. The middle of the words, and how wide they may be. */
export function wordsAt({ polygon, x, y, room, node, inner }: Field): [x: number, y: number, wide: number] {
  const busy = node.tasks.length ? inner.filter((f) => f.node.tasks.length) : [], tall = room > 72 ? 30 : 13;
  const across = (Y: number): [number, number] => { let a = Infinity, b = -Infinity; polygon.forEach(([ax, ay], i) => { const [bx, by] = polygon[(i + 1) % polygon.length]; if (ay > Y !== by > Y) { const X = ax + ((bx - ax) * (Y - ay)) / (by - ay); a = Math.min(a, X); b = Math.max(b, X); } }); return [a, b]; };
  let best: [number, number, number] = [x, y, room * 1.8], most = -Infinity;
  for (const off of [0, -0.22, 0.22, -0.45, 0.45, -0.68, 0.68]) {
    const Y = y + off * room, edges = [Y - tall, Y, Y + tall].map(across), a = Math.max(...edges.map((e) => e[0])), b = Math.min(...edges.map((e) => e[1])), wide = b - a, half = Math.min(150, wide / 2), X = (a + b) / 2;
    const value = Math.min(wide, 240) - Math.abs(off) * 30 - busy.filter((f) => Math.abs(f.x - X) < half + 24 && Math.abs(f.y - Y) < tall + 30).length * 400;
    if (wide > 20 && value > most) { most = value; best = [X, Y, wide]; }
  }
  return best;
}

/** Pure: the fields of a folder in a round piece of ground. */
export function fieldsOf(folder: Folder, width: number, height: number): Field[] {
  const cell = (node: Node, deep: number, least: number): Made => {
    const rows = deep && node.kind === "folder" ? rowsOf(node, deep === 2 ? FIELDS : INNER) : [], value = Math.max(node.lines, least);
    const children = rows.length > 1 ? rows.map((n) => cell(n, deep - 1, node.lines * 0.018)) : undefined;
    return { node, value, children, height: children ? 1 + Math.max(...children.map((c) => c.height)) : 0 };
  };
  const root = cell(folder, 2, 1), n = 40, W = width / 2 - EDGE, H = height / 2 - EDGE;
  const clip = Array.from({ length: n }, (_, i): Point => { const a = -(i / n) * TAU, c = Math.cos(a), s = Math.sin(a), q = 0.62; return [width / 2 + W * Math.sign(c) * Math.abs(c) ** q, height / 2 + H * Math.sign(s) * Math.abs(s) ** q]; });
  if (!root.children) root.polygon = clip;
  // it breaks now and then on a start it does not like: another start serves
  else for (let turn = 0; turn < 6; turn++) try { voronoiTreemap().prng(chance(seedOf(folder.path) + turn)).convergenceRatio(0.02).maxIterationCount(36).clip(clip)(root); break; } catch (error) { if (turn === 5) throw error; }
  const field = (made: Made): Field => {
    const polygon = [...made.polygon!].map(([x, y]): Point => [x, y]), at = middle(polygon), room = roomOf(polygon, at);
    return { node: made.node, polygon, x: at[0], y: at[1], room, path: soften(polygon, at, room, 2.6), inner: (made.children ?? []).filter((c) => c.polygon).map(field) };
  };
  return root.children ? root.children.map(field) : [field({ ...root, node: rowsOf(folder, 2)[0] ?? folder })];
}

export class FieldMap {
  readonly canvas: HTMLCanvasElement;
  readonly loop = new Loop(() => (this.#zoom.on ? 2 : this.#ants.length && this.#look?.motion === "normal" ? 1 : 0), (dt) => this.paint(dt));
  /** Milliseconds the last fields took to be laid out and painted. */
  took = 0;
  #c: CanvasRenderingContext2D;
  #zoom = new Zoom();
  #events: Events;
  #width = 0; #height = 0; #scale = 1;
  #folder: Folder | null = null;
  #look: Look | null = null;
  #soil: Soil = "terra-roxa";
  #key = "";
  #fields: Field[] = [];
  #laid = new Map<string, Field[]>();
  #still: OffscreenCanvas | null = null;
  #ants: Ant[] = [];
  #over: Node | null = null;
  #marked = new Set<string>();
  #lamp = glow(INSIDE.hot);
  #t = 0;
  constructor(canvas: HTMLCanvasElement, events: Events) {
    this.canvas = canvas; this.#events = events; this.#c = canvas.getContext("2d", { alpha: false })!;
    const at = (e: MouseEvent) => { const r = canvas.getBoundingClientRect(); return this.#fields.find((f) => inside(f.polygon, e.clientX - r.left, e.clientY - r.top))?.node ?? null; };
    canvas.addEventListener("pointermove", (e) => { const n = at(e); canvas.style.cursor = n ? "pointer" : ""; this.point(n); events.onOver(n, e.clientX, e.clientY); });
    canvas.addEventListener("pointerleave", () => { this.point(null); events.onOver(null, 0, 0); });
    canvas.addEventListener("click", (e) => { const n = at(e); if (n) events.onPick(n); });
  }
  size(width: number, height: number, scale: number): void {
    this.#width = width; this.#height = height; this.#scale = scale; this.#laid.clear();
    this.canvas.width = Math.round(width * scale); this.canvas.height = Math.round(height * scale);
    this.#make();
  }
  show(folder: Folder, look: Look, soil: Soil): void {
    const before = this.#folder;
    if (before && before !== folder && look.motion === "normal" && this.#still) {
      const k = this.#scale, into = this.#fields.find((f) => f.node.path === folder.path), closer = !!into || folder.path.length > before.path.length;
      this.#zoom.start(this.canvas, (into?.x ?? this.#width / 2) * k, (into?.y ?? this.#height / 2) * k, closer);
    }
    this.#folder = folder; this.#look = look; this.#soil = soil; this.#over = null;
    this.#make();
  }
  mark(paths: Set<string>): void { this.#marked = paths; this.loop.wake(); }
  point(node: Node | null): void { if (node !== this.#over) { this.#over = node; this.loop.wake(); } }

  #make(): void {
    const folder = this.#folder, look = this.#look, W = this.#width, H = this.#height, k = this.#scale;
    if (!folder || !look || !W) return;
    const place = `${folder.path}|${folder.lines}`, key = [place, W, H, k, look.mode].join("|");
    if (key === this.#key) return;
    const start = performance.now();
    this.#key = key;
    let fields = this.#laid.get(place);
    if (!fields) this.#laid.set(place, (fields = fieldsOf(folder, W, H)));
    this.#fields = fields;
    this.#ants = fields.flatMap((f) => f.node.tasks.map((task, i) => { const at = f.inner.find((q) => q.node.tasks.includes(task)) ?? f; return { task, x: at.x + i * 8, y: at.y + (at === f ? f.room * 0.55 : 0), turn: task.id * 2, walked: 0 }; }));
    this.#freeze();
    this.took = performance.now() - start;
    this.#events.onPlaced(fields);
    this.loop.wake();
  }
  #freeze(): void {
    const k = this.#scale, W = this.#width, H = this.#height, light = this.#look!.mode === "light", [still, c] = this.#still?.width === this.canvas.width && this.#still.height === this.canvas.height ? [this.#still, this.#still.getContext("2d")!] : sheet(this.canvas.width, this.canvas.height);
    this.#still = still;
    const ground = soilAt(this.#soil, light, 0.32), ink = triple(inkOn(ground)), heat = HEATS[light ? "light" : "dark"];
    c.setTransform(k, 0, 0, k, 0, 0); c.lineCap = c.lineJoin = "round";
    c.fillStyle = ground; c.fillRect(0, 0, W, H);
    // the level lines of the land around it
    for (let i = 9; i >= 0; i--) {
      const more = i * 13, q = 0.62 + i * 0.02;
      c.beginPath();
      for (let j = 0; j <= 90; j++) { const a = (j / 90) * TAU, x = Math.cos(a), y = Math.sin(a), wave = more ? Math.sin(a * 3 + i * 0.4) * i * 0.9 : 0; c.lineTo(W / 2 + (W / 2 - EDGE + 7 + more + wave) * Math.sign(x) * Math.abs(x) ** q, H / 2 + (H / 2 - EDGE + 7 + more + wave) * Math.sign(y) * Math.abs(y) ** q); }
      if (!i) { c.fillStyle = tones(light ? "light" : "dark").plate; c.fill(); }
      c.strokeStyle = `rgba(${ink},${i ? 0.3 * (1 - i / 11) : 0.8})`; c.lineWidth = i ? 1 : 1.4; c.stroke();
    }
    for (const f of this.#fields) {
      c.fillStyle = heat[heatOf(f.node)]; c.fill(f.path);
      c.save(); c.clip(f.path);
      for (const q of f.inner) { c.fillStyle = heat[heatOf(q.node)]; c.fill(q.path); c.strokeStyle = `rgba(${ink},.34)`; c.lineWidth = 1; c.stroke(q.path); if (q.node.kind === "file" && q.node.grew) { c.setLineDash([4, 4]); c.strokeStyle = `rgba(${ink},.95)`; c.lineWidth = 1.7; c.stroke(soften(q.polygon, [q.x, q.y], q.room, 7)); c.setLineDash([]); } }
      if (!f.inner.length) for (let i = 1; i * 15 < f.room && i < 5; i++) { c.strokeStyle = `rgba(${ink},${0.3 - i * 0.05})`; c.lineWidth = 1; c.stroke(soften(f.polygon, [f.x, f.y], f.room, 2.6 + i * 13)); }
      c.restore();
      if (f.node.kind === "file" && f.node.grew) { c.setLineDash([5, 5]); c.strokeStyle = `rgba(${ink},.95)`; c.lineWidth = 2; c.stroke(soften(f.polygon, [f.x, f.y], f.room, 8)); c.setLineDash([]); }
      c.strokeStyle = `rgba(${ink},.8)`; c.lineWidth = 1.3; c.stroke(f.path);
    }
    for (const f of this.#fields) if (f.node.tasks.length) {
      const hot = tones(light ? "light" : "dark").hot;
      c.strokeStyle = hot; c.lineWidth = 3.4; c.stroke(f.path);
      for (const q of f.inner) if (q.node.tasks.length) { shine(c, this.#lamp, q.x, q.y, Math.max(40, q.room * 1.7), light ? 0.8 : 0.5, light); c.lineWidth = 2; c.stroke(q.path); }
    }
  }
  paint(dt: number): void {
    const c = this.#c, still = this.#still, k = this.#scale, look = this.#look;
    if (!still || !look) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (this.#zoom.on) return this.#zoom.paint(c, dt, () => c.drawImage(still, 0, 0));
    c.drawImage(still, 0, 0);
    c.setTransform(k, 0, 0, k, 0, 0);
    const light = look.mode === "light", T = tones(look.mode), moves = look.motion === "normal", heat = HEATS[light ? "light" : "dark"];
    if (moves) this.#t += dt;
    for (const f of this.#fields) {
      if (f.node === this.#over) { c.strokeStyle = T.line; c.lineWidth = 3; c.stroke(f.path); }
      for (const one of [f, ...f.inner]) if (this.#marked.has(one.node.path)) { shine(c, this.#lamp, one.x, one.y, Math.max(40, one.room * 1.6), 1, light); c.strokeStyle = T.hot; c.lineWidth = 4; c.stroke(one.path); }
    }
    for (const a of this.#ants) {
      // round and round the place it works at; the ground walked moves its feet
      const reach = 13, speed = 12 * (0.6 + 0.4 * Math.sin(this.#t * 0.7 + a.task.id));
      if (moves) { a.turn += (speed * dt) / reach; a.walked += speed * dt; }
      const x = a.x + Math.cos(a.turn) * reach, y = a.y + Math.sin(a.turn) * reach;
      shine(c, this.#lamp, x, y, 34, light ? 0.8 : 0.45, light);
      drawAntAbove(c, { x, y, angle: a.turn + Math.PI / 2, size: 0.34, color: coatOf(a.task.ai).color, thread: readable(coatOf(a.task.ai).color, this.#soil, light), cut: heat[0], sharp: 1, leaf: null, walked: a.walked, still: 0, t: this.#t, seed: a.task.id, head: 1, alpha: 1 });
    }
  }
}
