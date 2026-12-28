/** A nest from the side: the picture the helper dug, and over it who moves. */
import { drawAntSide } from "./antSide.ts";
import type { Helper } from "./helper.ts";
import { Loop } from "./loop.ts";
import { clamp, lerp, type Point } from "./math.ts";
import { glow, outline, shine, surface } from "./nestGround.ts";
import type { NestPlan, Room } from "./nestPlaces.ts";
import { NestTags } from "./nestTags.ts";
import { Road } from "./road.ts";
import { signElement } from "./signs.ts";
import { caveOf, coatOf, INSIDE, LEAF, tones } from "./soils.ts";
import type { Body, Chamber, Look, Margin, NestEvents, NestView, Plot } from "./types.ts";
import { Path, Walker } from "./walk.ts";
import { placeOf, Workers, type Post, type Worker } from "./workers.ts";

type Passer = { walker: Walker; path: Path; caste: NonNullable<Body>; ai: string; size: number; load: number; seed: number };
/** What is on the screen. It stays until the picture of what was asked last is ready. */
type Dug = {
  plot: Plot; chambers: Chamber[]; look: Look; plan: NestPlan; picture: ImageBitmap; scale: number;
  passers: Passer[]; calls: Room[];
  /** The way of each task, and what it was made from. */
  roads: Map<number, { key: string; road: Road }>;
};
type Order = { plot: Plot; chambers: Chamber[]; look: Look };
const LEAVES = 6;

export class Nest implements NestView {
  readonly canvas: HTMLCanvasElement;
  readonly loop = new Loop(() => (this.#dug && this.#dug.look.motion === "normal" ? 1 : 0), (dt) => this.paint(dt));
  /** The picture of the project asked last is ready, or cannot be made. Both belong to the cut. */
  onReady: (() => void) | null = null;
  onBroken: (() => void) | null = null;
  #c: CanvasRenderingContext2D;
  #words: HTMLElement;
  #events: NestEvents;
  #helper: Helper;
  #tags: NestTags;
  #entrance = document.createElement("div");
  #width = 0;
  #height = 0;
  #scale = 1;
  #margin: Margin = { left: 0, top: 0, right: 0, bottom: 0 };
  #want: Order | null = null;
  #key = "";
  #dug: Dug | null = null;
  #open = false;
  #t = 0;
  #moved = false;
  #over: number | null = null;
  #ringed: number | null = null;
  /** What the names and the leaves were made from. */
  #said: { key: string; plan: NestPlan } | null = null;
  #leaves = new Map<number, HTMLButtonElement>();
  #call = glow(INSIDE.need);
  #lamp = glow(INSIDE.hot);
  #workers = new Workers();
  #turned = { at: 0, sum: 0 };
  #listening = new AbortController();

  constructor(canvas: HTMLCanvasElement, words: HTMLElement, events: NestEvents, helper: Helper) {
    this.canvas = canvas; this.#words = words; this.#events = events; this.#helper = helper;
    this.#c = canvas.getContext("2d", { alpha: false })!;
    this.#entrance.className = "scene-entrance";
    words.append(this.#entrance);
    this.#tags = new NestTags(words, (tags) => events.onTags?.(tags));
    const { signal } = this.#listening, at = (e: MouseEvent): number | null => {
      const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      return this.#antAt(x, y) ?? this.#dug?.plan.rooms.find((o) => Math.abs(x - o.x) < o.half && y > o.y - o.tall && y < o.floor + 4)?.id ?? null;
    };
    const point = (id: number | null) => { if (id === this.#over) return; this.#over = id; canvas.style.cursor = id === null ? "" : "pointer"; this.#tags.show([id, this.#ringed]); this.loop.wake(); };
    canvas.addEventListener("pointermove", (e) => point(at(e)), { signal });
    canvas.addEventListener("pointerleave", () => point(null), { signal });
    canvas.addEventListener("click", (e) => { const id = at(e); if (id !== null && e.detail < 2) events.onPick?.(id); }, { signal });
  }
  get margin(): Margin { return this.#margin; }
  set margin(margin: Margin) { this.#margin = margin; this.#ask(); }

  size(width: number, height: number, scale: number): void {
    this.#width = width; this.#height = height; this.#scale = scale;
    if (this.#open) this.#fit();
    this.#ask();
  }
  show(plot: Plot, chambers: Chamber[], look: Look): void { this.#want = { plot, chambers, look }; this.#ask(); }
  /** Is this project the one on the screen, or ready to be? */
  isReady(id: string): boolean { return this.#dug?.plot.id === id; }
  /** The colors, the letters or the canvas itself are others. */
  again(): void { this.#key = ""; this.#ask(); }
  focus(id: number | null): void { this.#ringed = id; this.#tags.show([id, this.#over]); this.loop.wake(); }
  stop(): void { this.#listening.abort(); this.close(); this.#entrance.remove(); }

  // ---------------------------------------------------------------- in and out
  #fit(): void { this.canvas.width = Math.round(this.#width * this.#scale); this.canvas.height = Math.round(this.#height * this.#scale); }
  open(): void { if (this.#open) return; this.#open = true; this.#fit(); this.#furnish(); this.paint(0); }
  /** Nobody is inside: its canvas and its picture are let go. */
  close(): void {
    this.#open = false;
    this.loop.stop();
    this.canvas.width = this.canvas.height = 0;
    this.#dug?.picture.close();
    this.#dug = this.#want = null;
    this.#key = "";
    this.#over = this.#ringed = null;
    this.#tags.clear();
    this.#said = null;
    this.#leaves.clear();
    this.#entrance.replaceChildren();
  }
  /** The wheel turned while the person is inside: back is the way out. */
  turn(deltaY: number): void {
    const now = performance.now(), turned = this.#turned;
    if (now - turned.at > 220) turned.sum = 0;
    turned.at = now;
    turned.sum += deltaY;
    if (turned.sum > 60) { turned.sum = -1e4; this.#events.onLeave?.(); }
  }

  // ---------------------------------------------------------------- digging
  #ask(): void {
    const want = this.#want;
    if (!want || !this.#width) return;
    const { plot, chambers, look } = want, inside = chambers.filter((c) => c.state !== "queued"), light = look.mode === "light", { right, bottom } = this.#margin;
    const planWidth = Math.max(320, this.#width - right), planHeight = Math.max(260, this.#height - bottom);
    const key = JSON.stringify([plot.id, plot.soil, light, this.#width, this.#height, planWidth, planHeight, this.#scale, inside.map((c) => [c.id, c.state])]);
    if (key === this.#key) { // the same picture; only words, ants or the queue are others
      if (this.#dug?.plot.id === plot.id) { Object.assign(this.#dug, want); this.#people(this.#dug); this.#furnish(); this.loop.wake(); }
      return;
    }
    this.#key = key;
    const states = Object.fromEntries(inside.map((c) => [c.id, c.state])), before = this.#dug?.plot.id === plot.id ? this.#dug.plan : undefined, scale = this.#scale;
    this.#helper.ask("nest", "nest", { rooms: inside.map(({ id }) => ({ id })), planWidth, planHeight, before, width: this.#width, height: this.#height, scale, soil: plot.soil, light, states }, ({ plan, picture }) => {
      if (key !== this.#key || !this.#want) return picture.close();
      const old = this.#dug;
      old?.picture.close();
      this.#dug = { ...this.#want, plan, picture, scale, passers: [], calls: [], roads: old?.plot.id === plot.id ? old.roads : new Map() };
      this.#people(this.#dug);
      this.#furnish();
      this.loop.wake();
      this.onReady?.();
    }, (message) => { this.#key = ""; this.#events.onFail?.(message); this.onBroken?.(); });
  }

  // ---------------------------------------------------------------- who lives there
  #people(dug: Dug): void {
    const { plan, chambers } = dug, { rooms, spots, tunnels, mouth, width, height } = plan, tasks = new Map(chambers.map((c) => [c.id, c])), few = spots.length <= 4, moves = dug.look.motion === "normal";
    const old = dug.roads;
    dug.roads = new Map(rooms.map((room) => {
      const key = [room.x, room.y, mouth, width, height, this.#margin.top].join(), had = old.get(room.id);
      return [room.id, had?.key === key ? had : { key, road: new Road(plan, room, this.#margin.top) }];
    }));
    const same = moves === this.#moved && rooms.some(({ id }) => old.has(id)) && rooms.every(({ id }) => !old.has(id) || old.get(id)!.key === dug.roads.get(id)!.key);
    this.#moved = moves;
    const posts = rooms.flatMap((room): Post[] => { const place = placeOf(tasks.get(room.id)!); return place ? [{ ...place, room, road: dug.roads.get(room.id)!.road }] : []; });
    this.#workers.set(posts, rooms, this.#open && same, moves);
    dug.calls = rooms.filter((r) => tasks.get(r.id)?.state === "waits");
    if (!moves) return void (dug.passers = []);
    if (dug.passers.length) return;
    // the feet of who passes go along the floor of the tunnels
    const roads = tunnels.map((t) => {
      const back = t.line.at(-1)![0] < t.line[0][0], line = back ? [...t.line].reverse() : t.line, n = line.length - 1;
      const path = new Path(line.map((p, i): Point => {
        const a = line[Math.max(0, i - 2)], b = line[Math.min(n, i + 2)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, r = lerp(t.from, t.to, back ? 1 - i / n : i / n) * 0.84;
        return [p[0] - ((b[1] - a[1]) / L) * r, p[1] + ((b[0] - a[0]) / L) * r];
      }));
      return { path, size: clamp((t.from + t.to) * 0.0125, 0.12, 0.27) };
    }).filter((r) => r.path.length > 90).sort((a, b) => b.path.length - a.path.length).slice(0, spots.length > 20 ? 7 : 4);
    dug.passers = roads.flatMap(({ path, size }, i) => (few || path.length > 700 ? [0.25, 0.7] : [0.3 + ((i * 0.37) % 0.4)]).map((q, j): Passer => {
      const seed = 11 + i * 3 + j, load = (i + j) % 3 === 1 ? 0.6 : 0, L = path.length;
      return { path, size, load, seed, caste: load ? "carrier" : (["scout", "carrier", "gardener"] as const)[seed % 3], ai: ["claude", "codex", "google", "local"][seed % 4], walker: new Walker({ from: L * Math.max(0.04, q - 0.2), to: L * Math.min(0.96, q + 0.22), size, speed: 15, seed, way: i % 2 ? 1 : -1 }) };
    }));
  }
  /** Whose ant is there. One in its chamber is found by the chamber. */
  #antAt(x: number, y: number): number | null {
    const near = (w: Worker) => { const s = w.stand; return Math.hypot(x - s.x - Math.sin(s.angle) * w.reach * 0.4 * s.roll, y - s.y + Math.cos(s.angle) * w.reach * 0.4 * s.roll) / Math.max(13, w.reach * 0.9); };
    return this.#dug ? this.#workers.all.filter((w) => !w.hidden && near(w) < 1).sort((a, b) => near(a) - near(b))[0]?.post.room.id ?? null : null;
  }
  /** The names and the leaves of the queue. */
  #furnish(): void {
    const dug = this.#dug;
    if (!dug || !this.#open) return;
    const { plan, chambers, look } = dug, key = JSON.stringify([chambers, look, this.#margin]);
    if (this.#said?.plan === plan && this.#said.key === key) return; // the page tells the same every few seconds
    this.#said = { key, plan };
    const step = Math.max(30, look.letter * 2.5), queue = chambers.filter((c) => c.state === "queued").slice(0, LEAVES), { line, hot, plate } = tones(look.mode);
    for (const [name, color] of Object.entries({ line, hot, plate, leaf: LEAF })) this.#words.style.setProperty(`--scene-${name}`, color);
    const spots = queue.map((_, i) => plan.mouth - look.letter * 2.6 - step * (i + 0.5));
    const held = document.activeElement, old = this.#leaves;
    this.#leaves = new Map(queue.filter((_, i) => spots[i] > 20).map(({ id, title }, i) => {
      const leaf = old.get(id) ?? this.#leaf(id);
      leaf.lastElementChild!.textContent = title;
      leaf.style.left = `${spots[i]}px`;
      leaf.style.top = `${surface(plan, spots[i]) + 2}px`;
      return [id, leaf];
    }));
    this.#entrance.replaceChildren(...this.#leaves.values());
    if (held !== document.activeElement && this.#entrance.contains(held)) (held as HTMLElement).focus({ preventScroll: true }); // moved in the page, a leaf loses the keyboard
    const { left, top } = this.#margin, taken: [number, number, number, number][] = [[left, 0, this.#width, top], ...spots.map((x): [number, number, number, number] => [x - 19, surface(plan, x) - 34, x + 19, surface(plan, x) + 6])];
    this.#tags.set(plan, chambers, taken, look);
    this.#tags.show([this.#over, this.#ringed]);
  }
  #leaf(id: number): HTMLButtonElement {
    const leaf = document.createElement("button");
    leaf.type = "button";
    leaf.className = "scene-leaf";
    leaf.append(signElement("leaf"), document.createElement("span"));
    leaf.addEventListener("click", ({ detail }) => { if (detail < 2) this.#events.onPick?.(id); }); // it acts, and the leaves change places
    return leaf;
  }

  // ---------------------------------------------------------------- one frame
  /** The line of the surface, for the cut. */
  get ground(): { mouth: number; at(x: number): number } | null { const plan = this.#dug?.plan; return plan ? { mouth: plan.mouth, at: (x) => surface(plan, x) } : null; }
  paint(dt: number): void {
    const c = this.#c, dug = this.#dug, k = this.#scale;
    if (!dug || !this.#open) return;
    const { plan, picture, plot, look, passers, calls } = dug, light = look.mode === "light", cave = caveOf(plot.soil), moves = look.motion === "normal";
    if (moves) this.#t += dt;
    const t = this.#t, facing = (dir: number) => (Math.abs(dir) < 0.12 ? 0.12 : dir);
    if (moves) for (const { walker } of passers) walker.step(dt, t);
    const steps = passers.map(({ path, walker }) => path.at(walker.at, 9));
    if (moves) this.#workers.step(dt, steps.map(([x, y]) => [x, y]));
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (picture.width < c.canvas.width || picture.height < c.canvas.height) { c.fillStyle = tones(look.mode).sky; c.fillRect(0, 0, c.canvas.width, c.canvas.height); }
    c.drawImage(picture, 0, 0);
    c.setTransform(k, 0, 0, k, 0, 0);
    c.lineCap = c.lineJoin = "round";
    passers.forEach(({ walker: w, caste, ai, size, load, seed }, i) => {
      const [x, y, angle] = steps[i];
      drawAntSide(c, { caste, coat: coatOf(ai), x, y, angle, size, phase: w.phase, still: w.still, dir: facing(w.dir), t, seed, load, line: 0.8, alpha: 0.75 }, cave);
    });
    const beat = moves ? 0.5 + 0.5 * Math.sin(t * 2.6) : 0.5, strength = (0.75 + beat * 0.25) * (light ? 0.64 : 0.93);
    for (const room of calls) {
      const R = Math.max(96, room.half * 3) * (1 + beat * 0.12);
      shine(c, this.#call, room.x, room.y, R, strength, light);
    }
    for (const worker of this.#workers.all) if (!worker.hidden) this.#ant(worker, dug, cave);
    for (const room of plan.rooms) {
      if (room.id !== this.#ringed && room.id !== this.#over) continue;
      c.strokeStyle = tones(look.mode).line; c.lineWidth = 2.4; c.stroke(outline(room));
    }
  }
  /** One at work: larger than who passes, and out of its chamber with a light of its own. */
  #ant(w: Worker, { plan, look }: Dug, cave: string): void {
    const c = this.#c, { room, road, caste, ai, state } = w.post, { x, y, angle, roll } = w.stand, { size, calls } = w, light = look.mode === "light", moves = look.motion === "normal", whole = plan.spots.length > 20 ? 0.9 : 1.15;
    const inside = clamp(size / (room.half * 0.0104), 0, 1), up = w.reach * 0.45, lit = 1 - inside, over = this.#over === room.id;
    const behind = w.d < road.scouts.at(-1)![0]; // the brow of the hill hides it from the feet up
    if (behind) {
      c.save(); c.beginPath(); c.moveTo(plan.mouth, 0);
      for (let X = plan.mouth; X <= plan.mouth + 400; X += 8) c.lineTo(X, surface(plan, X));
      c.lineTo(plan.mouth + 400, 0); c.clip();
    }
    if (lit > 0.05) shine(c, this.#lamp, x + Math.sin(angle) * up * Math.sign(roll), y - Math.cos(angle) * up, w.reach * (over ? 3 : 2.3), lit * (over ? 1 : 0.7), light);
    const flat = Math.max(0.3, Math.abs(roll)), place = c.getTransform();
    c.translate(x, y); c.rotate(angle); c.scale(1, flat);
    const yaw = roll < 0 ? Math.PI - w.yaw : w.yaw;
    drawAntSide(c, { caste, coat: coatOf(ai), x: 0, y: 0, size, phase: w.phase, still: w.still, bow: w.bow, dir: Math.cos(yaw) < 0 ? -1 : 1, yaw: calls || !moves ? undefined : yaw, t: calls ? this.#t * 1.5 : this.#t, seed: state === "waits" ? 5 : w.seed, load: w.load, line: state === "waits" ? 1 : 0.9 + (whole - 0.9) * inside }, cave);
    c.setTransform(place);
    if (behind) c.restore();
  }
}
