/** The land from above. The helper paints the ground for where a move will end; while it goes on the last picture is
 * stretched, and the sharp one comes in over it with a short fade. */
import { Arrows } from "./arrows.ts";
import { Camera, NEAR, type Eye, type Rect } from "./camera.ts";
import { trace } from "./contours.ts";
import { crowdOf, drawCrowd, drawCrowdSide, sizeOf, type Crowd, type Seen } from "./crowd.ts";
import type { View } from "./ground.ts";
import type { Helper } from "./helper.ts";
import { placeHills, roadOf, type Seat } from "./hills.ts";
import { drawWords, noWords, type Words } from "./landWords.ts";
import { Loop } from "./loop.ts";
import { chance, clamp, lerp, nearing, seedOf, sheet, soft, TAU, type Point } from "./math.ts";
import type { Lent } from "./map.ts";
import { mouthOf } from "./earth.ts";
import { drift, hollow, spill, type Mouth } from "./mouths.ts";
import { LAND, placeLand } from "./places.ts";
import { Plates, stateOf } from "./plates.ts";
import { caveOf, flame, groundOf, INSIDE, LIT, soilAt, tones, triple } from "./soils.ts";
import type { LandEvents, LandView, Look, Margin, Plot } from "./types.ts";

type Hill = {
  plot: Plot; x: number; y: number; from: Point; to: Point;
  /** Its size grows to what goes on in it; `shown` goes from 0 to 1 when it is new. */
  size: number; shown: number; crowd: Crowd; rings: Path2D[]; words: Words;
  X: number; Y: number; mouth: number;
  /** Its place on the hills seen from the side. */
  seat?: Seat;
};
type Picture = Eye & { width: number; height: number; image: ImageBitmap; shown: number };
type Drag = { X: number; Y: number; x: number; y: number; moved: boolean; trace: [t: number, x: number, y: number][] };

const [, probe] = sheet(1, 1);
/** Seconds of the walk to another place. */
const WALK = 0.85;

export class Land implements LandView {
  readonly canvas: HTMLCanvasElement;
  readonly camera = new Camera();
  readonly loop = new Loop(() => this.#pace(), (dt) => { this.paint(dt); this.after?.(); this.onPaint?.(); });
  /** Drawn over each frame, by the cut. */
  after: (() => void) | null = null;
  /** Nobody can touch it: the cut goes on, or the person is inside. */
  away = false;
  /** Somebody clicked and waits for a nest: another one dug ahead would take its place. */
  waits: (() => boolean) | null = null;
  /** Told after every frame: what the map shows of the land may be another. */
  onPaint: (() => void) | null = null;
  /** When the wheel was last turned inside a nest: the same turn does not also move the land. */
  wheeled = -1e9;
  #words: HTMLElement;
  #events: LandEvents;
  #helper: Helper;
  #arrows: Arrows;
  #screen: CanvasRenderingContext2D;
  #c: CanvasRenderingContext2D;
  #look: Look = { mode: "dark", motion: "normal", letter: 12.8, spacing: "wide" };
  #plates = new Plates(this.#look, 1, "sans-serif");
  #scale = 1;
  #hills: Hill[] = [];
  /** The sharp ground, the one that comes in over it, and all of the land seen from afar, for what neither covers. */
  #near: Picture | null = null;
  #next: Picture | null = null;
  #far: Picture | null = null;
  #asked: (Eye & { width: number; height: number }) | null = null;
  #raise = false;
  /** How far the window could see when the land was last raised. */
  #reach: Rect | null = null;
  #farAgain = false;
  #walk = 1;
  #t = 0;
  /** Something of the last frame had not arrived yet. */
  #moves = false;
  #lit: string | null = null;
  #lastLit: string | null = null;
  #glow = 0;
  #drag: Drag | null = null;
  #speed: Point = [0, 0];
  #wheel = { at: 0, mouse: true };
  #cards = "[]";
  #listening = new AbortController();
  #sizes = new ResizeObserver(() => this.loop.wake());

  constructor(canvas: HTMLCanvasElement, words: HTMLElement, events: LandEvents, helper: Helper) {
    this.canvas = canvas; this.#words = words; this.#events = events; this.#helper = helper;
    this.#screen = this.#c = canvas.getContext("2d", { alpha: false })!;
    this.#arrows = new Arrows(words, (id) => this.focus(id));
    this.#listen();
  }
  get margin(): Margin { return this.camera.margin; }
  set margin(margin: Margin) {
    const whole = this.camera.isWhole;
    this.camera.margin = margin;
    if ((whole || this.camera.isTooFar) && this.#hills.length) this.camera.fly(this.camera.whole(), 420);
    if (this.#reach && this.camera.seesPast(this.#reach)) this.#raise = true;
    this.loop.wake();
  }
  /** Dust in the air: it alone keeps the clock going. */
  get #drifts(): boolean { return this.#look.land === "light" && !!this.#look.lights?.includes("dust"); }
  get #light(): boolean { return this.#look.mode === "light"; }

  #fit(): void { this.canvas.width = Math.round(this.camera.width * this.#scale); this.canvas.height = Math.round(this.camera.height * this.#scale); }
  /** Its canvas has no memory while nobody sees it: in a nest, but not on the way. */
  set seen(seen: boolean) { if (!seen) this.canvas.width = this.canvas.height = 0; else if (!this.canvas.width) this.#fit(); }

  // ---------------------------------------------------------------- what it shows
  size(width: number, height: number, scale: number): void {
    const whole = this.camera.width === 1 || this.camera.isWhole;
    Object.assign(this.camera, { width, height });
    this.#scale = scale;
    if (this.canvas.width) this.#fit();
    this.camera.jump(this.camera.back(whole ? null : this.camera.eye));
    this.again();
  }
  show(plots: Plot[], look: Look): void {
    const again = JSON.stringify(look) !== JSON.stringify(this.#look), seats = look.land === "hills" ? placeHills(plots, (i) => sizeOf(plots[i])) : null, places = seats ? new Map([...seats].map(([id, seat]) => [id, seat.at])) : placeLand(plots), had = new Map(this.#hills.map((h) => [h.plot.id, h])), first = !had.size, whole = first || this.camera.isWhole;
    const before = this.#hills.map(shape).join();
    this.#look = look;
    this.camera.still = look.motion === "little";
    let walks = false;
    this.#hills = plots.map((plot): Hill => {
      const to = places.get(plot.id)!, h = had.get(plot.id);
      had.delete(plot.id);
      if (!h) return { plot, x: to[0], y: to[1], from: to, to, size: first ? sizeOf(plot) : 4, shown: +first, crowd: { trails: [], ants: [] }, rings: [], words: noWords(), X: 0, Y: 0, mouth: 0, seat: seats?.get(plot.id) };
      if (to[0] !== h.to[0] || to[1] !== h.to[1]) walks = true;
      return Object.assign(h, { plot, from: [h.x, h.y] as Point, to, seat: seats?.get(plot.id) });
    });
    for (const h of had.values()) h.words.box?.remove();
    if (this.#lit !== null && had.has(this.#lit)) this.pick(null);
    if (walks) this.#walk = 0;
    const at = [...places.values()], xs = at.map((p) => p[0]), ys = at.map((p) => p[1]);
    // room for the card of the page (ProjectCard.tsx), less of it in two rows: not its tallest, and one that is taller stays closed.
    // Only the frame of few projects depends on it
    Object.assign(this.camera, { mouths: at.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [0, 0, LAND.width, LAND.height], count: at.length, card: { width: Math.min(268, look.letter * 18.6), height: look.letter * (at.length > 3 ? 16.5 : 19.5) } });
    if (first) this.camera.jump(this.camera.whole());
    else if (whole || this.camera.isTooFar) this.camera.fly(this.camera.whole(), 600);
    if (again) this.again();
    else {
      this.#arrows.set(plots, false);
      if (before !== this.#hills.map(shape).join()) this.#raise = true;
    }
    this.loop.wake();
  }
  /** Every picture is made again: another look or size, other letters, or a canvas that was lost. The old ground stays until the new one is ready. */
  again(): void {
    const { ink, plate, line, hot, need, sky } = tones(this.#look.mode);
    for (const [name, color] of Object.entries({ ink: `rgb(${ink})`, plate, line, hot, need, sky })) this.#words.style.setProperty(`--scene-${name}`, color);
    this.#plates = new Plates(this.#look, this.#scale, getComputedStyle(this.#words).fontFamily);
    this.#arrows.set(this.#hills.map((h) => h.plot), true);
    this.#raise = true;
    this.loop.wake();
  }
  focus(id: string): void {
    const h = this.#hills.find((q) => q.plot.id === id);
    if (h) this.camera.fly(this.camera.center(h.to[0], h.to[1], Math.max(this.camera.eye.z, 1.7)));
    this.loop.wake();
  }
  whole(): void { this.camera.fly(this.camera.whole(), 480); this.loop.wake(); }
  /** The ground on the screen is not the one of the last `show` or `size`. */
  get isStale(): boolean { return this.#raise; }
  stop(): void {
    this.#listening.abort();
    this.#sizes.disconnect();
    this.loop.stop();
    this.#arrows.clear();
    for (const h of this.#hills) h.words.box?.remove();
    for (const p of [this.#near, this.#next, this.#far]) p?.image.close();
    this.#near = this.#next = this.#far = null;
    this.canvas.width = this.canvas.height = 0;
  }
  /** Where a project is going to be on the land, and where it is in the window; null when there is none of that name. */
  placeOf(id: string): Point | null { return this.#hills.find((h) => h.plot.id === id)?.to ?? null; }
  where(id: string): Point | null { const h = this.#hills.find((q) => q.plot.id === id); return h ? this.camera.toWindow(h.x, h.y) : null; }

  zoom(factor: number): void { this.camera.zoom(factor); this.loop.wake(); }
  /** The land is the nest seen from farther away: the way in is only to come closer. */
  get isSide(): boolean { return this.#look.land === "hills"; }
  lend(): Lent { return { hills: this.#hills, camera: this.camera, look: this.#look, scale: this.#scale, plates: this.#plates, lit: this.#lit, ground: this.#far }; }

  // ---------------------------------------------------------------- the ground
  /** The heights, for the places and the sizes the hills are going to. */
  #raiseLand(): void {
    const hills = this.#hills, homes = hills.map((h) => ({ plot: h.plot, x: h.to[0], y: h.to[1] }));
    const kind = this.#look.land;
    hills.forEach((h, i) => { const { seat, plot } = h; h.crowd = crowdOf(homes[i], homes, seat && ([1, -1] as const).map((way) => roadOf(seat.at, seat.row, seat.s, hills.length, sizeOf(plot), way).flat())); });
    const heights = homes.map(({ plot, x, y }, i) => { const size = sizeOf(plot); return { x, y, size, turn: chance(seedOf(plot.id) + 5)() * TAU, height: 0.62 + 0.38 * soft(size, 34, 60), soil: plot.soil, row: hills[i].seat?.row, state: stateOf(plot), runs: plot.dim ? 0 : plot.running.length }; });
    const reach = (this.#reach = this.camera.reach);
    this.#helper.ask("raise", "raise", { hills: heights, trails: hills.flatMap((h) => h.crowd.trails.map((t) => t.points)), reach, kind, count: hills.length }, (rings) => {
      if (this.#hills.length === hills.length && this.#hills.every((h, i) => h === hills[i])) hills.forEach((h, i) => { h.rings = rings[i].map((ring) => { const path = new Path2D(); trace(path, ring); return path; }); });
      this.loop.wake();
    }, (message) => this.#events.onFail?.(message));
  }
  #ask(seat: "near" | "far", eye: Eye, width: number, height: number, done: (p: Picture) => void): void {
    const T = tones(this.#look.mode), light = this.#light, colors = Object.fromEntries([...new Set(this.#hills.map((h) => h.plot.soil))].map((s) => [s, groundOf(s, light)]));
    const view: View = { x: eye.x, y: eye.y, zoom: eye.z, width, height, scale: this.#scale, light, sky: T.ground, ink: T.ink, colors, kind: this.#look.land, lights: this.#look.land === "light" ? this.#look.lights : [] };
    this.#helper.ask(seat, "view", view, (image) => { done({ ...eye, width, height, image, shown: 1 }); this.loop.wake(); }, (message) => this.#events.onFail?.(message));
  }
  #paintGround(dt: number): void {
    const { width: W, height: H, eye } = this.camera;
    if (this.#raise) { this.#raise = false; this.#raiseLand(); this.#asked = null; this.#farAgain = true; }
    // while the hand drags, a little ahead of it
    const ahead = this.camera.ahead(), lead = this.#drag ? 0.16 : 0, q = { x: ahead.x + this.#speed[0] * lead, y: ahead.y + this.#speed[1] * lead, z: ahead.z }, u = this.#asked;
    const covers = u && Math.abs(q.x - u.x) * q.z + W * 0.54 < (u.width / 2) * (q.z / u.z) && Math.abs(q.y - u.y) * q.z + H * 0.54 < (u.height / 2) * (q.z / u.z);
    if (!covers || Math.abs(Math.log(q.z / u.z)) >= 0.002) {
      this.#asked = { ...q, width: Math.round(W * 1.3), height: Math.round(H * 1.3) };
      this.#ask("near", q, this.#asked.width, this.#asked.height, (picture) => {
        if (this.#next) { this.#near?.image.close(); this.#near = this.#next; }
        this.#next = Object.assign(picture, { shown: this.#near && !this.camera.still ? 0 : 1 });
      });
    }
    if (this.#farAgain) {
      this.#farAgain = false;
      const w = this.camera.whole();
      this.#ask("far", { ...w, z: w.z * 0.62 }, Math.round(W * 0.95), Math.round(H * 0.95), (picture) => { this.#far?.image.close(); this.#far = picture; this.onPaint?.(); });
    }
    if (this.#next && (this.#next.shown += dt / 0.14) >= 1) { this.#near?.image.close(); this.#near = this.#next; this.#next = null; }
    const c = this.#c, n = this.#near;
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (!n || Math.abs(n.x - eye.x) * eye.z + W / 2 > ((n.width / 2) * eye.z) / n.z || Math.abs(n.y - eye.y) * eye.z + H / 2 > ((n.height / 2) * eye.z) / n.z) {
      c.fillStyle = tones(this.#look.mode).ground;
      c.fillRect(0, 0, c.canvas.width, c.canvas.height);
      this.#lay(this.#far);
    }
    this.#lay(n);
    this.#lay(this.#next);
    c.setTransform(this.#scale, 0, 0, this.#scale, 0, 0);
  }
  #lay(p: Picture | null): void {
    if (!p) return;
    const { eye, width, height } = this.camera, c = this.#c, k = this.#scale, s = eye.z / p.z, x = (width / 2 + (p.x - eye.x) * eye.z - (p.width * s) / 2) * k, y = (height / 2 + (p.y - eye.y) * eye.z - (p.height * s) / 2) * k;
    c.globalAlpha = Math.min(1, p.shown);
    if (Math.abs(s - 1) < 1e-4) c.drawImage(p.image, Math.round(x), Math.round(y)); else c.drawImage(p.image, x, y, p.width * s * k, p.height * s * k);
    c.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- one frame
  #pace(): 0 | 1 | 2 {
    if (this.camera.moving || this.#next || this.#moves || this.#walk < 1) return 2;
    if (!this.camera.still && this.#drifts) return 1;
    return !this.camera.still && this.#hills.some((h) => stateOf(h.plot) === "need" || h.crowd.ants.length) ? 1 : 0;
  }
  /** Hills on their way to another place, and to another size. */
  #grow(dt: number): void {
    const still = this.camera.still;
    if (this.#walk < 1) {
      this.#walk = still ? 1 : Math.min(1, this.#walk + dt / WALK);
      const t = this.#walk, e = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
      for (const h of this.#hills) { h.x = lerp(h.from[0], h.to[0], e); h.y = lerp(h.from[1], h.to[1], e); }
    }
    for (const h of this.#hills) {
      const want = sizeOf(h.plot);
      if (h.shown < 1) { h.shown = still || h.shown > 0.995 ? 1 : h.shown + (1 - h.shown) * nearing(dt, 5); this.#moves = true; }
      if (h.size !== want) { h.size = still || Math.abs(want - h.size) < 0.15 ? want : h.size + (want - h.size) * nearing(dt, h.shown < 0.9 ? 6 : 1.5); this.#moves = true; }
    }
  }
  paint(dt: number): void {
    const camera = this.camera, { x, y } = camera.eye;
    if (camera.width === 1) return;
    this.#moves = false;
    if (!camera.still) this.#t += dt;
    camera.move(dt);
    this.#speed = this.#drag?.moved && dt ? [lerp(this.#speed[0], (camera.eye.x - x) / dt, 0.3), lerp(this.#speed[1], (camera.eye.y - y) / dt, 0.3)] : [0, 0];
    this.#grow(dt);
    this.#paintGround(dt);
    const c = this.#c, { width: W, height: H, eye, free } = camera, z = eye.z, T = tones(this.#look.mode), light = this.#light, seen: (Hill & Seen)[] = [], kind = this.#look.land ?? "today", side = kind === "hills", deep = kind === "earth" || kind === "light";
    for (const h of this.#hills) {
      [h.X, h.Y] = camera.toWindow(h.x, h.y);
      h.mouth = side ? 7 * h.seat!.s * z ** 0.82 : deep ? Math.max(5.5, mouthOf(h.size) * z ** 0.9) : h.size * 0.155 * z ** 0.82;
      if (h.X > -330 && h.X < W + 330 && h.Y > -260 && h.Y < H + 260) seen.push(Object.assign(h, { state: stateOf(h.plot), lit: (px: number, py: number) => !!h.rings[2] && probe.isPointInPath(h.rings[2], px, py) }));
      else Object.assign(h.words, { name: 0, line: 0, nameAt: null, starAt: null, cardAt: null });
    }
    this.#handBoxes(seen);
    const mouths = deep || side ? seen.map((h): Mouth => ({ X: h.X, Y: h.Y, m: h.mouth, turn: seedOf(h.plot.id) % 7, state: h.state, soil: h.plot.soil, light, ink: T.ink, beat: camera.still ? 0.5 : 0.5 + 0.5 * Math.sin(this.#t * 2.4 + (seedOf(h.plot.id) % 7)), shown: h.shown })) : [];
    for (const m of mouths) spill(c, m);
    if (!mouths.length) for (const h of seen) {
      if (h.state === "need") this.#shine(h, triple(T.need), (0.3 + 0.1 * Math.sin(this.#t * 2.4 + (seedOf(h.plot.id) % 7))) * h.shown);
      else if (h.state === "failed") this.#shine(h, INSIDE.failed, 0.2 * h.shown);
      else if (h.state === "runs") this.#shine(h, light ? LIT : triple(T.hot), (light ? 0.26 : 0.1) * h.shown);
    }
    const want = +(this.#lit !== null);
    if (this.#glow !== want) { this.#glow = camera.still || Math.abs(want - this.#glow) < 0.01 ? want : this.#glow + (want - this.#glow) * nearing(dt, 14); this.#moves = true; }
    const lit = this.#glow > 0.01 ? seen.find((h) => h.plot.id === this.#lastLit) : undefined;
    if (lit && !side) this.#shine(lit, T.ink, 0.09 * this.#glow);
    if (deep) for (const m of mouths) hollow(c, m); else if (!side) for (const h of seen) this.#mouth(h);
    if (lit) {
      const r = Math.max(lit.mouth, 6) + 8 + 3 * (1 - this.#glow);
      c.globalAlpha = this.#glow; c.strokeStyle = `rgb(${T.ink})`; c.lineWidth = 1.8; this.#ellipse(lit, r, r * 0.82); c.stroke(); c.globalAlpha = 1;
    }
    const sight = { toWindow: (px: number, py: number) => camera.toWindow(px, py), z, width: W, height: H, light, t: this.#t };
    if (side) drawCrowdSide(c, seen.map((h) => Object.assign(h, { s: h.seat!.s })), sight); else drawCrowd(c, seen, sight);
    if (this.#drifts) drift(c, camera.still ? 3 : this.#t, W, H, light);
    const room = z * Math.sqrt((LAND.width * LAND.height) / Math.max(1, this.#hills.length)), { left, top, right, bottom } = camera.margin;
    if (drawWords(c, seen, { plates: this.#plates, z, room, width: W, height: H, top: free.top, ink: T.ink, lit: this.#lit, stars: !!this.#events.onStar, still: camera.still, dt, above: side })) this.#moves = true;
    const edge: Rect = [left - 4, top + 2, W - right + 4, H - bottom - 2];
    if (this.#arrows.place(edge, (id) => { const h = this.#hills.find((q) => q.plot.id === id)!; return [h.X, h.Y]; }, dt, camera.still)) this.#moves = true;
  }
  #ellipse({ X, Y }: Hill, a: number, b: number): void { this.#c.beginPath(); this.#c.ellipse(X, Y, Math.max(0, a), Math.max(0, b), 0.3, 0, TAU); }
  /** Light in steps, like the ground itself: the level lines around a mouth, filled with the color of what goes on there. */
  #shine(h: Hill, color: string, alpha: number): void {
    const { eye, width, height } = this.camera, c = this.#c, k = this.#scale;
    if (alpha < 0.01) return;
    c.setTransform(k * eye.z, 0, 0, k * eye.z, (width / 2 - eye.x * eye.z) * k, (height / 2 - eye.y * eye.z) * k);
    c.fillStyle = `rgba(${color},${alpha})`;
    for (const ring of h.rings) c.fill(ring);
    c.setTransform(k, 0, 0, k, 0, 0); // and no `save`: see antSide.ts
  }
  /** The way in: dark, with the light of who works inside. */
  #mouth(h: Hill & Seen): void {
    const c = this.#c, m = h.mouth, b = m * 0.77, color = { need: INSIDE.need, failed: INSIDE.failed, runs: INSIDE.hot, quiet: "" }[h.state], { ink } = tones(this.#look.mode);
    c.globalAlpha = h.shown;
    if (h.state === "need" || h.state === "failed") { const d = 3 + m * 0.06; this.#ellipse(h, m + d, b + d); c.fillStyle = flame(soilAt(h.plot.soil, this.#light, 0)); c.fill(); }
    this.#ellipse(h, m, b); c.fillStyle = caveOf(h.plot.soil); c.fill();
    if (color) {
      const g = c.createRadialGradient(h.X, h.Y, 0, h.X, h.Y, m), d = Math.min(1.5, m * 0.12);
      g.addColorStop(0, `rgba(${color},1)`); g.addColorStop(1, `rgba(${color},${h.state === "need" ? 0.8 : 0.4})`);
      this.#ellipse(h, m - d, b - d); c.fillStyle = g; c.fill();
    }
    this.#ellipse(h, m, b); c.strokeStyle = `rgba(${ink},${color ? 1 : 0.85})`; c.lineWidth = 1.3; c.stroke(); c.globalAlpha = 1;
  }
  /** A ring that beats around a mouth whose nest is still being dug. */
  ring(id: string, t: number): void {
    const h = this.#hills.find((q) => q.plot.id === id), c = this.#c, u = this.camera.still ? 0.4 : (t * 1.6) % 1;
    if (!h) return;
    const r = h.mouth + 6 + u * 12;
    this.#ellipse(h, r, r * 0.82); c.strokeStyle = `rgba(${tones(this.#look.mode).ink},${0.9 * (1 - u)})`; c.lineWidth = 1.6; c.stroke();
  }
  /** The land as it is now, on another canvas. */
  portrait(onto: HTMLCanvasElement, dt: number): void {
    onto.width = Math.round(this.camera.width * this.#scale);
    onto.height = Math.round(this.camera.height * this.#scale);
    this.#c = onto.getContext("2d", { alpha: false })!;
    try { this.paint(dt); } finally { this.#c = this.#screen; }
  }
  /** A box for the card of each project near enough, told only when they are others. */
  #handBoxes(seen: Hill[]): void {
    const { eye, width, height } = this.camera, near = eye.z > NEAR[0] && this.#events.onNear ? seen.filter((h) => h.X > 0 && h.X < width && h.Y > 0 && h.Y < height) : [], key = JSON.stringify(near.map((h) => h.plot.id));
    if (key === this.#cards) return;
    this.#cards = key;
    for (const h of this.#hills) {
      const { words } = h, box = words.box;
      if (near.includes(h)) {
        if (box) continue;
        words.box = document.createElement("div");
        words.box.className = "scene-card";
        this.#words.append(words.box);
        this.#sizes.observe(words.box);
      } else if (box) {
        this.#sizes.unobserve(box);
        box.remove();
        Object.assign(words, { box: null, card: 0, cardAt: null });
      }
    }
    this.#events.onNear!(new Map(near.map((h) => [h.plot.id, h.words.box!])));
  }

  // ---------------------------------------------------------------- the hand and the keys
  /** The project under the pointer: by its name, its card or its mouth. */
  #find(X: number, Y: number): string | null {
    const { z } = this.camera.eye, inside = (r: Rect | null) => r && X > r[0] && X < r[2] && Y > r[1] && Y < r[3];
    let best: string | null = null, least = 1;
    for (const { plot, words, mouth, ...h } of this.#hills) {
      if (inside(words.nameAt) || inside(words.cardAt)) return plot.id;
      const d = Math.hypot(X - h.X, Y - h.Y) / (z > NEAR[0] ? mouth + 26 : Math.max(20, Math.min(mouth + 14, 30 * z)));
      if (d < least) [least, best] = [d, plot.id];
    }
    return best;
  }
  #findStar(X: number, Y: number): string | null { return this.#hills.find(({ words: { starAt: r } }) => r && X > r[0] && X < r[2] && Y > r[1] && Y < r[3])?.plot.id ?? null; }
  /** While the person is inside only the light moves: a nest dug ahead would take the place of the open one. */
  pick(id: string | null): void {
    if (id === this.#lit) return;
    this.#lit = id;
    if (id !== null) this.#lastLit = id;
    if (!this.away && (id === null || !this.waits?.())) this.#events.onPick?.(id);
    this.loop.wake();
  }
  /** The person goes in: whatever the hand was doing ends. */
  letGo(): void { this.#drag = null; this.camera.held = false; this.canvas.style.cursor = ""; this.pick(null); }
  #listen(): void {
    const { signal } = this.#listening, { canvas, camera } = this, at = (e: MouseEvent): Point => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const on = <K extends keyof HTMLElementEventMap>(what: K, act: (e: HTMLElementEventMap[K]) => void) => canvas.addEventListener(what, (e) => { if (!this.away) { act(e); this.loop.wake(); } }, { signal });
    const turn = (e: WheelEvent) => { e.preventDefault(); if (!this.away) { this.#turn(e, ...at(e)); this.loop.wake(); } };
    for (const layer of [canvas, this.#words]) layer.addEventListener("wheel", turn, { signal, passive: false });
    on("pointerdown", (e) => {
      if (e.button > 1) return;
      const [X, Y] = at(e);
      this.#drag = { X, Y, x: X, y: Y, moved: false, trace: [[e.timeStamp, X, Y]] };
      camera.halt();
      camera.held = true;
      canvas.setPointerCapture(e.pointerId);
      (document.activeElement as HTMLElement | null)?.blur?.();
    });
    on("pointermove", (e) => {
      const [X, Y] = at(e), d = this.#drag;
      if (!d) { const star = this.#findStar(X, Y), id = star === null ? this.#find(X, Y) : null; this.pick(id); canvas.style.cursor = (id ?? star) === null ? "" : "pointer"; return; }
      if (!d.moved) { if (Math.hypot(X - d.X, Y - d.Y) < 5) return; Object.assign(d, { moved: true, x: X, y: Y }); this.pick(null); canvas.style.cursor = "grabbing"; }
      camera.push(X - d.x, Y - d.y);
      d.x = X; d.y = Y;
      d.trace.push([e.timeStamp, X, Y]);
      while (d.trace.length > 2 && e.timeStamp - d.trace[0][0] > 90) d.trace.shift();
    });
    const release = (e: PointerEvent) => {
      const d = this.#drag;
      if (!d) return;
      this.#drag = null;
      camera.held = false;
      canvas.style.cursor = "";
      if (e.type === "pointercancel") return;
      if (d.moved) {
        const a = d.trace[0], b = d.trace.at(-1)!, dt = (b[0] - a[0]) / 1000, pace = (i: 1 | 2) => (dt > 0.01 && e.timeStamp - b[0] < 60 ? clamp((b[i] - a[i]) / dt, -3500, 3500) : 0);
        return camera.glide(pace(1), pace(2));
      }
      const star = this.#findStar(d.X, d.Y), id = star === null ? this.#find(d.X, d.Y) : null;
      if (star !== null) this.#events.onStar?.(star); else if (id !== null) this.#events.onEnter?.(id);
    };
    on("pointerup", release);
    on("pointercancel", release);
    on("pointerleave", () => { if (!this.#drag) this.pick(null); });
    on("dblclick", (e) => { if (this.#find(...at(e)) === null) this.whole(); });
    addEventListener("keydown", (e) => this.#key(e), { signal });
    document.fonts.addEventListener("loadingdone", () => this.again(), { signal });
  }
  #turn(e: WheelEvent, X: number, Y: number): void {
    const now = performance.now(), pause = now - this.#wheel.at;
    this.#wheel.at = now;
    if (now - this.wheeled < 260) { this.wheeled = now; return; }
    if (e.ctrlKey) return this.camera.zoom(Math.exp(-clamp(e.deltaY, -60, 60) * 0.011), X, Y);
    // a wheel turns in whole steps; two fingers on a trackpad send small ones, and those move the land
    const steps = (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY || -e.deltaY * 1.2;
    if (pause > 220) this.#wheel.mouse = e.deltaMode !== 0 || (!e.deltaX && Math.abs(steps) >= 120 && steps % 120 === 0);
    if (this.#wheel.mouse) this.camera.zoom(1.3 ** clamp((e.deltaMode ? -Math.sign(e.deltaY) * 120 : steps) / 120, -3, 3), X, Y);
    else this.camera.push(-e.deltaX, -e.deltaY);
  }
  /** Only while the land is what the person sees, and never from a field, a button or an open panel. */
  #key(e: KeyboardEvent): void {
    const { camera } = this, way = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, Point>)[e.key];
    if (this.away || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest?.("input,textarea,select,button,a,[role=dialog],[role=listbox],[contenteditable]")) return;
    if (e.key === "0") this.whole();
    else if (e.key === "+" || e.key === "=") camera.zoom(1.5);
    else if (e.key === "-" || e.key === "_") camera.zoom(1 / 1.5);
    else if (e.key === "Enter") {
      const off = (h: Hill) => Math.hypot(h.X - camera.width / 2, h.Y - camera.height / 2), middle = camera.eye.z > NEAR[0] ? [...this.#hills].sort((a, b) => off(a) - off(b))[0] : undefined, id = this.#lit ?? middle?.plot.id;
      if (id !== undefined) this.#events.onEnter?.(id);
    } else if (way) {
      const q = camera.ahead();
      camera.fly(camera.within({ x: q.x + (way[0] * camera.width * 0.24) / q.z, y: q.y + (way[1] * camera.height * 0.24) / q.z, z: q.z }), 280);
    } else return;
    e.preventDefault();
    this.loop.wake();
  }
}
/** What of a hill the ground depends on. */
const shape = ({ plot, to }: Hill) => [plot.id, plot.soil, to, sizeOf(plot), plot.dim, ...plot.running.map((r) => `${r.work} ${r.ai}`)].join();
