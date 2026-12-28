/** What a chamber is made of: the same drawing as the nest, one level deeper. Its folders are smaller hollows, its files are grains. */
import { drawAntSide } from "../scene/antSide.ts";
import type { Helper } from "../scene/helper.ts";
import { Loop } from "../scene/loop.ts";
import { chance, clamp, lerp, seedOf, sheet, TAU, type Pen } from "../scene/math.ts";
import { glow, outline, shine } from "../scene/nestGround.ts";
import type { NestPlan, Room } from "../scene/nestPlaces.ts";
import { drawSign } from "../scene/signs.ts";
import { caveOf, coatOf, GARDEN, HEATS, INSIDE } from "../scene/soils.ts";
import type { Look, Soil } from "../scene/types.ts";
import { Walker } from "../scene/walk.ts";
import { heap, radiusOf, scaleFor } from "./heap.ts";
import { filesOf, foldersOf, heatOf, looseOf, plain, type File, type Folder, type Node, type Task } from "./tree.ts";
import { Zoom } from "./zoom.ts";

type Grain = { file: File; x: number; y: number; r: number };
/** `opens`: its grains are clicked one by one; the grains of a folder only show how much is in it. */
export type Hollow = { node: Folder; room: Room; path: Path2D; grains: Grain[]; opens: boolean; hidden: number };
type Ant = { task: Task; walker: Walker; x: number; y: number; size: number };
type Events = { onPlaced(hollows: Hollow[]): void; onOver(node: Node | null, x: number, y: number): void; onPick(node: Node, x: number, y: number): void; onFail(message: string): void };
/** Hollows at one level, and grains in one of them, before the rest becomes a number. */
const HOLLOWS = 9, GRAINS = 150;
/** How much of what was dug lies over the window: no hollow is there. */
const ABOVE = 58;

export class Inside {
  readonly canvas: HTMLCanvasElement;
  readonly loop = new Loop(() => (this.#zoom.on ? 2 : this.#ants.length && this.#look?.motion === "normal" ? 1 : 0), (dt) => this.paint(dt));
  #c: CanvasRenderingContext2D;
  #zoom = new Zoom();
  #helper: Helper;
  #events: Events;
  #width = 0; #height = 0; #scale = 1;
  #node: Folder | null = null;
  #look: Look | null = null;
  #soil: Soil = "terra-roxa";
  #key = "";
  #hollows: Hollow[] = [];
  #still: OffscreenCanvas | null = null;
  #ants: Ant[] = [];
  #over: Node | null = null;
  #marked = new Set<string>();
  #font = "";
  #lamp = glow(INSIDE.hot);
  #t = 0;
  #plans = new Map<string, NestPlan>();

  constructor(canvas: HTMLCanvasElement, events: Events, helper: Helper) {
    this.canvas = canvas; this.#events = events; this.#helper = helper;
    this.#c = canvas.getContext("2d", { alpha: false })!;
    const at = (e: MouseEvent) => { const r = canvas.getBoundingClientRect(); return this.#at(e.clientX - r.left, e.clientY - r.top); };
    canvas.addEventListener("pointermove", (e) => { const n = at(e); canvas.style.cursor = n ? "pointer" : ""; this.point(n); events.onOver(n, e.clientX, e.clientY); });
    canvas.addEventListener("pointerleave", () => { this.point(null); events.onOver(null, 0, 0); });
    canvas.addEventListener("click", (e) => { const n = at(e); if (n) events.onPick(n, e.clientX, e.clientY); });
  }
  size(width: number, height: number, scale: number): void {
    this.#width = width; this.#height = height; this.#scale = scale;
    this.canvas.width = Math.round(width * scale); this.canvas.height = Math.round(height * scale);
    this.#ask();
  }
  /** `from`: the picture the person leaves, and where in it they clicked. */
  show(node: Folder, look: Look, soil: Soil, from?: { canvas: HTMLCanvasElement; x: number; y: number }): void {
    const before = this.#node;
    if (before !== node && look.motion === "normal" && this.#width) {
      const room = before && this.#hollows.find((h) => h.node === node || h.node.path === node.path)?.room, k = this.#scale;
      if (from) this.#zoom.start(from.canvas, from.x * k, from.y * k, true);
      else if (before && this.#still) this.#zoom.start(this.canvas, (room?.x ?? this.#width / 2) * k, (room?.y ?? this.#height / 2) * k, before.path.length <= node.path.length);
    }
    this.#node = node; this.#look = look; this.#soil = soil; this.#over = null;
    this.#ask();
  }
  /** The side of the window where a file does not lie: null when it is not in sight. */
  freeSide(path: string): "left" | "right" | null { const g = this.#hollows.flatMap((h) => h.grains).find((one) => one.file.path === path); return g ? (g.x > this.#width / 2 ? "left" : "right") : null; }
  /** Rings the files that a search found, or the one that is open. */
  mark(paths: Set<string>): void { this.#marked = paths; this.loop.wake(); }
  point(node: Node | null): void { if (node !== this.#over) { this.#over = node; this.loop.wake(); } }
  /** The person left: nothing of it is kept. */
  clear(): void { this.#node = null; this.#key = ""; this.#hollows = []; this.#ants = []; this.#zoom.drop(); if (this.#still) this.#still.width = this.#still.height = 0; this.#still = null; }

  #ask(): void {
    const node = this.#node, look = this.#look, W = this.#width, H = this.#height, scale = this.#scale, light = look?.mode === "light";
    if (!node || !look || !W) return;
    const key = [node.path, W, H, scale, look.mode, this.#soil].join("|");
    if (key === this.#key) return;
    this.#key = key;
    const loose = looseOf(node), folders = foldersOf(node, HOLLOWS - +!!loose), nodes = folders.length ? [...folders, ...(loose ? [loose] : [])] : loose ? [loose] : [], most = Math.max(1, ...nodes.map((n) => n.lines));
    const alone = nodes.length === 1, planHeight = H + ABOVE, half = nodes.length <= 3 ? 158 : nodes.length <= 5 ? 138 : nodes.length <= 7 ? 112 : 96, dug = [node.path, W, H].join("|");
    this.#helper.ask("nest", "nest", {
      rooms: nodes.map((n, id) => ({ id, share: Math.round(lerp(n === loose ? 0.45 : 0.6, 1, Math.sqrt(n.lines / most)) * 100) / 100 })), planWidth: W, planHeight, big: { half, wide: 1.5, below: 90, under: 58 }, deep: true,
      width: W, height: planHeight, scale, soil: this.#soil, light, states: {}, ready: alone ? this.#one(W, planHeight) : this.#plans.get(dug),
    }, ({ plan, picture }) => {
      if (key !== this.#key) return picture.close();
      this.#plans.set(dug, plan);
      this.#hollows = plan.rooms.map((r): Hollow => { const room = { ...r, y: r.y - ABOVE, floor: r.floor - ABOVE }; return { node: nodes[r.id], room, path: outline(room), grains: [], opens: nodes[r.id].gathered && !nodes[r.id].folders.length, hidden: 0 }; });
      this.#fill();
      this.#freeze(picture);
      picture.close();
      this.#events.onPlaced(this.#hollows);
      this.loop.wake();
    }, (message) => { this.#key = ""; this.#events.onFail(message); });
  }
  /** One chamber as large as the window allows, under a tunnel that comes from above. */
  #one(width: number, height: number): NestPlan {
    const half = Math.min(width * 0.41, (height - ABOVE - 112) / 0.95), tall = half * 0.61, x = width / 2, y = ABOVE + 58 + tall, from = 24;
    const line = Array.from({ length: 24 }, (_, i): [number, number] => { const t = i / 23; return [x - half * 0.34 + Math.sin(t * 2.4) * 34, lerp(-90, y - tall * 0.8, t)]; });
    return { width, height, base: -90, mouth: line[0][0], tunnels: [{ line, from, to: from * 0.8 }], spots: [], rooms: [{ id: 0, seat: 3, x, y, half, tall, floor: y + half * 0.34, branch: { line: line.slice(-2), from, to: from * 0.8 } }] };
  }
  /** Puts the grains in. One scale for all the hollows, so that sizes can be compared; one that is too full has its own. */
  #fill(): void {
    const all = this.#hollows.map((h) => ({ h, files: [...filesOf(h.node)].sort((a, b) => +!!b.tasks.length - +!!a.tasks.length || b.lines - a.lines).slice(0, GRAINS).sort((a, b) => +!!b.tasks.length - +!!a.tasks.length || b.lines - a.lines), dome: { half: h.room.half * 0.93, tall: h.room.tall * 0.93, floor: h.room.floor - h.room.y } }));
    const scales = all.map(({ files, dome }) => scaleFor(files.map((f) => f.lines), dome)), middle = [...scales].sort((a, b) => a - b)[Math.floor(scales.length / 3)] ?? 1;
    this.#ants = [];
    all.forEach(({ h, files, dome }, i) => {
      const seats = heap(files.map((f) => radiusOf(f.lines, Math.min(scales[i], middle), dome)), dome) ?? [];
      h.grains = seats.map((s, j) => ({ file: files[j], x: h.room.x + s.x, y: h.room.floor - 1 - s.y, r: s.r }));
      h.hidden = h.node.count - h.grains.length;
      h.node.tasks.forEach((task, n) => {
        const grain = h.grains.find((g) => g.file.tasks.includes(task)), size = clamp(h.room.half * 0.0042, 0.36, 0.72), mid = grain?.x ?? h.room.x, way = Math.max(24, (grain?.r ?? 0) + 60 * size), wall = h.room.half * 0.7;
        this.#ants.push({ task, size, x: 0, y: h.room.floor + 1, walker: new Walker({ from: clamp(mid - way, h.room.x - wall, h.room.x + wall - 20), to: clamp(mid + way, h.room.x - wall + 20, h.room.x + wall), size, speed: 13, seed: task.id * 7 + n, way: 1 }) });
      });
    });
  }
  /** All that does not move, in one picture. */
  #freeze(picture: ImageBitmap): void {
    const k = this.#scale, [still, c] = this.#still && this.#still.width === this.canvas.width && this.#still.height === this.canvas.height ? [this.#still, this.#still.getContext("2d")!] : sheet(this.canvas.width, this.canvas.height);
    this.#still = still;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(picture, 0, -ABOVE * k);
    c.setTransform(k, 0, 0, k, 0, 0);
    c.lineCap = c.lineJoin = "round";
    const light = this.#look!.mode === "light", font = this.#font = getComputedStyle(this.canvas).fontFamily;
    for (const { node, room, path } of this.#hollows) if (node.tasks.length) {
      shine(c, this.#lamp, room.x, room.y + room.tall * 0.3, room.half * 1.7, light ? 0.4 : 0.55, light);
      c.strokeStyle = `rgb(${INSIDE.hot})`; c.lineWidth = 3; c.stroke(path);
    }
    for (const { grains, opens } of this.#hollows) for (const g of grains) drawFile(c, g, opens ? font : null, this.#lamp);
  }

  #at(x: number, y: number): Node | null {
    const hollow = this.#hollows.find(({ room: r }) => Math.abs(x - r.x) < r.half + 4 && y > r.y - r.tall - 4 && y < r.floor + 8);
    if (!hollow) return null;
    let best: Grain | null = null, least = 1;
    if (hollow.opens) for (const g of hollow.grains) { const d = Math.hypot(g.x - x, g.y - y) / Math.max(9, g.r + 1); if (d < least) { least = d; best = g; } }
    return best?.file ?? (this.#hollows.length > 1 ? hollow.node : null);
  }
  paint(dt: number): void {
    const c = this.#c, still = this.#still, k = this.#scale, look = this.#look;
    if (!still || !look) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (this.#zoom.on) return this.#zoom.paint(c, dt, () => c.drawImage(still, 0, 0));
    c.drawImage(still, 0, 0);
    c.setTransform(k, 0, 0, k, 0, 0);
    c.lineCap = c.lineJoin = "round";
    if (look.motion === "normal") this.#t += dt;
    const light = look.mode === "light", ring = (g: Grain, color: string, width: number) => { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.arc(g.x, g.y, g.r + 3.5, 0, TAU); c.stroke(); };
    for (const { node, path, grains, opens } of this.#hollows) {
      if (node === this.#over) { c.strokeStyle = `rgb(${INSIDE.line})`; c.lineWidth = 3; c.stroke(path); }
      for (const g of grains) {
        if (g.file === this.#over) ring(g, `rgb(${INSIDE.line})`, 2.5);
        if (this.#marked.has(g.file.path)) { shine(c, this.#lamp, g.x, g.y, g.r + 26, 0.9, light); drawFile(c, g, opens ? this.#font : null, this.#lamp); ring(g, `rgb(${INSIDE.hot})`, 3); }
      }
    }
    for (const a of this.#ants) {
      const w = a.walker;
      if (look.motion === "normal") w.step(dt, this.#t);
      shine(c, this.#lamp, w.at, a.y - 14, 60 * a.size + 16, 0.7, light);
      drawAntSide(c, { caste: a.task.work, coat: coatOf(a.task.ai), x: w.at, y: a.y, size: a.size, phase: w.phase, still: w.still, bow: w.still * 0.8, dir: Math.abs(w.dir) < 0.12 ? 0.12 : w.dir, t: this.#t, seed: a.task.id, line: 1, load: a.task.work === "carrier" ? 0.7 : undefined }, caveOf(this.#soil));
    }
  }
}

/** One file. Its color is how lately it changed, as in the garden: pale is fresh and brown is old. */
export function drawFile(c: Pen, { file, x, y, r }: { file: File; x: number; y: number; r: number }, font: string | null, lamp?: OffscreenCanvas): void {
  const next = chance(seedOf(file.path)), lean = next() * TAU, path = new Path2D(), n = 9;
  if (file.tasks.length && lamp) shine(c, lamp, x, y, r + 34, 1, false);
  const at = (i: number) => { const a = (i / n) * TAU + lean, e = r * (1 - 0.05 * ((i * 7 + Math.floor(lean * 10)) % 3)); return [x + Math.cos(a) * e, y + Math.sin(a) * e]; };
  for (let i = 0; i <= n; i++) { const [ax, ay] = at(i % n), [bx, by] = at((i + 1) % n); if (i) path.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2); else path.moveTo((ax + bx) / 2, (ay + by) / 2); }
  c.fillStyle = HEATS.grains[file.made ? 0 : heatOf(file)]; c.fill(path);
  if (r > 7) { const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.2, x, y, r * 1.05); g.addColorStop(0, "rgba(255,255,255,.2)"); g.addColorStop(0.55, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(74,40,14,.42)"); c.fillStyle = g; c.fill(path); }
  c.strokeStyle = file.tasks.length ? `rgb(${INSIDE.hot})` : GARDEN.rim; c.lineWidth = file.tasks.length ? 3 : r > 12 ? 1.3 : 0.9; c.stroke(path);
  if (r > 9) { c.strokeStyle = "rgba(60,38,20,.22)"; c.lineWidth = 1; c.beginPath(); c.arc(x, y, r * 0.78, lean, lean + 2.2); c.stroke(); }
  if (file.grew) { if (r > 8) { c.save(); c.translate(x, y); c.scale(0.9, 0.9); c.translate(-x, -y); c.setLineDash([5, 5]); c.strokeStyle = HEATS.word; c.lineWidth = 1.6; c.stroke(path); c.restore(); } if (r > 32) drawSign(c, "grew", x - 7, y - r * 0.66, 14, HEATS.word); }
  if (!font || r < 21) return;
  const size = clamp(r * 0.36, 10.5, 15), room = r * 1.6;
  c.font = `650 ${size}px ${font}`; c.fillStyle = HEATS.word; c.textAlign = "center";
  let words = plain(file);
  while (words.length > 3 && c.measureText(words).width > room) words = `${words.replace("…", "").slice(0, -1)}…`;
  c.fillText(words, x, y + size * 0.36);
  c.textAlign = "start";
}
