/** A nest from the side, by the parts of its project: a chamber for each with its garden, and the tasks as leaves that the ants cut outside
 * and carry there. The helper digs the picture; here is what lives over it. */
import { build, Parts } from "./body.ts";
import { add, dayAt, dot, lampAt, RIB, RISE, seen, sub, SUN, TO_EYE, unit, type Lamp, type V3 } from "./cave.ts";
import { Colony, FIRST, GLOWS, largerIn, PITCH, sizeIn, SPOTS, type Ant, type Home, type Job } from "./colony.ts";
import { drawBody, drawParts } from "./draw.ts";
import { drawLeaf, grain, grainAt, grains, greenOf, grownBy, moundOf, pile } from "./garden.ts";
import type { Helper } from "./helper.ts";
import type { Jobs } from "./helper.worker.ts";
import { Loop } from "./loop.ts";
import { chance, clamp, lerp, nearing, sheet, soft, type Pen, type Point } from "./math.ts";
import { lampOf, PEAK } from "./nestCave.ts";
import { glow, shine, surface, type View } from "./nestGround.ts";
import type { NestPlan } from "./nestPlaces.ts";
import { placeWords, type Rect, type Size } from "./nestTags.ts";
import { dirOf, GROUND, waysOf, type Bed, type Road, type Ways } from "./road.ts";
import { drawSign } from "./signs.ts";
import { coatOf, colorsOf, GARDEN, INSIDE, rgb, tones } from "./soils.ts";
import type { Inside, Look, Margin, NestEvents, NestView, Plot } from "./types.ts";

type Lights = { runs: number; waits: number; failed: number };
/** A chamber on the screen. `lights`: how much each of its lights shows, and they come and go slowly. */
type Hall = { home: Home; path: Path2D | null; lamp: Lamp; name: HTMLElement; tasks: HTMLElement; lights: Lights };
type Order = { plot: Plot; inside: Inside; look: Look };
/** The pictures of a view, and the light of each chamber in it. `scale`: of their points. */
type Made = Omit<Jobs["nest"][1], "plan"> & { view: View; scale: number };
/** What is on the screen. It stays until the pictures of what was asked last are ready. `made`: of all of it, null while it is
 * dug again. `close`: of the chamber that is near. */
type Dug = Order & { key: string; plan: NestPlan; made: Made | null; close: Made | null; halls: Hall[]; dir: 1 | -1 };
/** One thing that is drawn over the pictures: again only where it changes. `key`: how it looks; null changes at every frame. `box`: the middle and
 * half the size of it, in points of the plan. */
type Actor = { id: string; key: string | null; box: [x: number, y: number, rx: number, ry: number]; deep: number; draw: (c: Pen) => void };
/** Points of the canvas in a side of what is drawn again at once. */
const TILE = 32;
const WHOLE: View = { k: 1, x: 0, y: 0 };
const same = (a: View, b: View) => a.k === b.k && a.x === b.x && a.y === b.y;
/** Seconds from all of the nest to one chamber. */
const WAY = 0.55;
/** The most points of a picture of the helper: those of a window of 1920 x 1080. In a larger one they are drawn larger, or they would take the memory of the app. */
const POINTS = 2.1e6;
/** How the tasks of a chamber are written, as classes of `scene.css`: all of them, the first one and how many more, their signs. */
const FORMS = ["whole", "few", "alone"];
/** The most of the queue that lies outside: the list of the page has all of it. */
const LEAVES = 8;
const box = (name: string) => { const el = document.createElement("div"); el.className = name; return el; };

export class Nest implements NestView {
  readonly canvas: HTMLCanvasElement;
  tree = false;
  readonly loop = new Loop(() => (this.#dug?.look.motion === "normal" ? 2 : 0), (dt) => this.paint(dt));
  /** The picture of the project asked last is ready, or cannot be made. Both belong to the cut. */
  onReady: (() => void) | null = null;
  onBroken: (() => void) | null = null;
  #c: CanvasRenderingContext2D;
  #words: HTMLElement;
  #events: NestEvents;
  #helper: Helper;
  #width = 0; #height = 0; #scale = 1;
  #margin: Margin = { left: 0, top: 0, right: 0, bottom: 0 };
  #want: Order | null = null;
  /** Last order of `show`: kept across `close` so `enter` can dig again without keeping pictures. */
  #kept: Order | null = null;
  #dug: Dug | null = null;
  #key = "";
  /** The parts were still being read when the picture that is on its way was asked for. */
  #late = false;
  #open = false;
  #colony = new Colony();
  #t = 0;
  /** Where the person looks at it from, on the way or at rest, the chamber they are near, and what the page has at the right meanwhile. */
  #eye = WHOLE; #way: { from: View; to: View; t: number } | null = null; #part: string | null | undefined = undefined; #beside = 0;
  /** The view that lies in `#under` and `#front`, and whether all of the screen is drawn again. */
  #base: View | null = null; #anew = false;
  #over: number | null = null;
  #ringed: number | null = null;
  #lamp = glow(INSIDE.hot);
  #call = glow(INSIDE.need);
  /** Behind the ants, and before them: each is put together again only when something in it changes. */
  #under = new OffscreenCanvas(1, 1); #front = new OffscreenCanvas(1, 1); #tint = new OffscreenCanvas(1, 1);
  #behind = ""; #glass = ""; #were = new Map<string, { key: string | null; tiles: number[] }>();
  #parts = new Parts();
  #shade = shadeDisc();
  #hues = colorsOf(false);
  /** Over the leaves that wait outside. */
  #leaves = new Map<number, HTMLElement>();
  #told = "";
  #turned = { at: 0, sum: 0 };
  /** What was asked last of the helper, but the view. */
  #last: Omit<Jobs["nest"][0], "view" | "scale"> | null = null;
  #listening = new AbortController();

  constructor(canvas: HTMLCanvasElement, words: HTMLElement, events: NestEvents, helper: Helper) {
    this.canvas = canvas; this.#words = words; this.#events = events; this.#helper = helper;
    this.#c = canvas.getContext("2d", { alpha: false })!;
    const { signal } = this.#listening, at = (e: MouseEvent) => { const r = canvas.getBoundingClientRect(); return this.#leafAt(...this.#plan(e.clientX - r.left, e.clientY - r.top)); };
    const over = (id: number | null, x: number, y: number) => { if (id !== null || this.#over !== null) events.onOver?.(id, x, y); this.point(id); };
    canvas.addEventListener("pointermove", (e) => { const id = at(e); canvas.style.cursor = id !== null || this.#hallAt(e) ? "pointer" : ""; over(id, e.clientX, e.clientY); }, { signal });
    canvas.addEventListener("pointerleave", () => over(null, 0, 0), { signal });
    canvas.addEventListener("click", (e) => {
      const id = at(e), hall = this.#hallAt(e);
      if (e.detail > 1) return;
      if (id !== null) events.onPick?.(id); else if (hall) events.onPart?.(hall.home.part);
    }, { signal });
  }
  get margin(): Margin { return this.#margin; }
  set margin(margin: Margin) { this.#margin = margin; if (this.#open) { this.#ask(); this.#aim(true); } }

  size(width: number, height: number, scale: number): void {
    this.#width = width; this.#height = height; this.#scale = scale;
    if (this.#open) this.#fit();
    this.#ask();
  }
  show(plot: Plot, inside: Inside, look: Look): void { this.#kept = this.#want = { plot, inside, look }; this.#ask(); }
  /** Is this project the one on the screen, or ready to be? */
  isReady(id: string): boolean { return this.#dug?.plot.id === id; }
  /** True when this project is being dug, or asked again from the last `show`. */
  dig(id: string, look?: Look): boolean {
    const order = this.#want?.plot.id === id ? this.#want : this.#kept?.plot.id === id ? this.#kept : null;
    if (!order) return false;
    this.#want = look && look !== order.look ? { ...order, look } : order;
    this.#ask();
    return true;
  }
  /** The canvas was lost and is back. */
  again(): void { this.#key = ""; this.#ask(); }
  focus(id: number | null): void { this.#ringed = id; this.loop.wake(); }
  point(id: number | null): void { if (id !== this.#over) { this.#over = id; this.loop.wake(); } }
  stop(): void { this.#listening.abort(); this.close(); this.#kept = null; }

  // ---------------------------------------------------------------- in and out
  #fit(): void {
    if (this.#dug?.made) this.#base = null; // while it is dug again, what was put together before is all there is
    this.#anew = true;
    this.canvas.width = Math.round(this.#width * this.#scale); this.canvas.height = Math.round(this.#height * this.#scale);
  }
  open(): void { if (this.#open) return; this.#open = true; this.#fit(); this.#live(false); this.paint(0); this.#ask(); }
  #let(made: Made | null | undefined): void { for (const picture of made ? [made.front, made.back, ...made.shines.map((s) => s.picture)] : []) picture.close(); }
  /** Nobody is inside: its canvas and its pictures are let go. */
  close(): void {
    if (this.#over !== null) this.#events.onOver?.(null, 0, 0); // with little motion the page is still there, and its words with it
    this.#open = false;
    this.loop.stop();
    this.canvas.width = this.canvas.height = 0;
    this.#let(this.#dug?.made); this.#let(this.#dug?.close);
    this.#part = undefined; this.#look(WHOLE); this.#base = null;
    for (const canvas of [this.#under, this.#front, this.#tint]) canvas.width = canvas.height = 1;
    this.#were.clear();
    this.#dug = this.#want = null;
    this.#key = this.#told = this.#behind = this.#glass = "";
    this.#late = false;
    this.#over = this.#ringed = null;
    this.#colony = new Colony();
    this.#leaves.clear();
    this.#words.replaceChildren();
    this.#events.onTags?.({ parts: new Map(), leaves: new Map() });
  }
  /** The wheel turned while the person is inside: forward goes near the chamber under it, and back is the way out, first of the chamber. */
  turn(e: WheelEvent): void {
    const now = performance.now(), turned = this.#turned;
    if (now - turned.at > 220) turned.sum = 0;
    turned.at = now;
    if (Math.abs(turned.sum) >= 60) return; // once for each turn
    turned.sum += e.deltaY;
    if (Math.abs(turned.sum) < 60) return;
    const back = turned.sum > 0, hall = back ? undefined : this.#hallAt(e);
    if (back && this.#part === undefined) this.#events.onLeave?.();
    else if (back) this.#events.onPart?.(this.#part!);
    else if (hall && hall.home.part !== this.#part) this.#events.onPart?.(hall.home.part);
  }

  // ---------------------------------------------------------------- near and far
  near(part?: string | null, right = 0): void { if (part === this.#part && right === this.#beside) return; this.#part = part; this.#beside = right; this.#aim(true); }
  /** All of it, at once: the ground is about to close over it. */
  whole(): void { this.#part = undefined; this.#look(WHOLE); }
  /** The view it is at, or goes to. */
  get #to(): View { return this.#way?.to ?? this.#eye; }
  #look(view: View): void { this.#way = null; this.#eye = view; this.#words.classList.remove("moving"); }
  /** `goes`: the person sees the way there. */
  #aim(goes: boolean): void {
    const dug = this.#dug, room = this.#part === undefined ? undefined : dug?.halls.find(({ home }) => home.part === this.#part)?.home.room;
    if (!dug || !this.#open) return;
    const [left, right, bottom] = this.#seen, { top } = this.#margin, k = room && clamp(Math.min(((right - left) * 0.68) / (room.half * 2), ((bottom - top) * 0.55) / (room.tall * 2)), 1.5, dug.plan.tree ? 5 : 3.4);
    const to = room && k !== undefined ? { k, x: Math.round((left + right) / 2 - room.x * k), y: Math.round(top + (bottom - top) * 0.46 - room.y * k) } : WHOLE;
    if (same(to, this.#to)) return;
    if (goes && this.loop.on && dug.look.motion === "normal") { this.#way = { from: this.#eye, to, t: 0 }; this.#words.classList.add("moving"); }
    else { this.#look(to); this.fit(); }
    if (dug.close && !same(dug.close.view, to)) { this.#let(dug.close); dug.close = null; }
    this.#sharpen();
    this.loop.wake();
  }
  #travel(dt: number): void {
    const way = this.#way;
    if (!way) return;
    way.t += dt / WAY;
    if (way.t >= 1) { this.#look(way.to); return this.fit(); }
    // one point of the nest stays where it is, so nothing swings
    const { from, to } = way, e = way.t * way.t * (3 - 2 * way.t), k = from.k * (to.k / from.k) ** e, q = from.k === to.k ? e : (k - from.k) / (to.k - from.k);
    this.#eye = { k, x: lerp(from.x, to.x, q), y: lerp(from.y, to.y, q) };
  }
  /** Points of the pictures in a pixel. */
  get #fine(): number { return Math.min(this.#scale, Math.sqrt(POINTS / (this.#width * this.#height))); }
  /** The pictures of where the person looks, as fine as the window, when they are not there yet. Never while another nest is to be dug: it would lose its place. */
  #sharpen(): void {
    const dug = this.#dug, view = this.#to, key = this.#key, scale = this.#fine, want = this.#last;
    if (!dug || !want || dug.key !== key || !dug.made || (same(view, WHOLE) ? dug.made.scale === scale : dug.close)) return;
    this.#helper.ask("nest", "nest", { ...want, plan: dug.plan, view, scale }, ({ plan: _, ...pictures }) => {
      const made: Made = { ...pictures, view, scale }, now = this.#dug, all = same(view, WHOLE);
      if (!now || key !== this.#key || (!all && !same(view, this.#to))) return this.#let(made);
      this.#let(all ? now.made : now.close);
      if (all) now.made = made; else now.close = made;
      this.#behind = this.#glass = "";
      this.loop.wake();
    }, (message) => this.#events.onFail?.(message));
  }

  // ---------------------------------------------------------------- digging, only when the parts or the window are others
  /** Where the chambers may be: between what the page has at both sides, and over its bar. */
  get #free(): [left: number, right: number, bottom: number] { const { left, right, bottom } = this.#margin; return [left, Math.max(left + 320, this.#width - right), Math.max(260, this.#height - bottom)]; }
  /** Where one looks at it: from near, what the page opened with the chamber lies over the others, and nothing is dug again for it. */
  get #seen(): [left: number, right: number, bottom: number] { const [left, right, bottom] = this.#free; return [left, this.#part === undefined ? right : Math.max(left + 260, this.#width - this.#beside), bottom]; }
  #ask(): void {
    const want = this.#want;
    if (!want || !this.#width) return;
    const { plot, inside: { parts, lost, leaves }, look } = want, light = look.mode === "light", [planLeft, right, planHeight] = this.#free, planWidth = right - planLeft, most = Math.max(1, ...parts.map(({ size }) => size ?? 0));
    const grown = (delivered: number | null) => (delivered === null ? null : grownBy(delivered)), some = lost.delivered || leaves.some(({ part }) => part === null);
    // In steps, so that one file more moves nothing. The place of what belongs nowhere is kept from the start, so that nobody moves when it is
    // needed, and it is a large one: what waits for the person is often there, and one size for few and for many digs nothing again in sight.
    const { tree } = this, rooms = [...parts.map(({ size, kin }, id) => ({ id, kin, share: size === null ? 0.85 : Math.round(lerp(0.66, 1, Math.sqrt(size / most)) * 20) / 20, grown: grown(parts[id].delivered) })), { id: parts.length, lost: true, share: +!!(some || !parts.length), grown: grown(lost.delivered) }];
    const key = JSON.stringify([plot.id, plot.soil, light, this.#width, this.#height, planLeft, planWidth, planHeight, this.#scale, this.#margin.top, rooms, parts.map(({ id }) => id)]);
    if (key === this.#key) { if (this.#dug?.plot.id === plot.id) { const { reading } = this.#dug.inside; Object.assign(this.#dug, want); this.#live(true, reading); } return; }
    this.#key = key;
    this.#late ||= this.#dug?.inside.reading ?? false;
    const width = this.#width, height = this.#height, scale = this.#fine;
    // first as half of its points, for that is there in a quarter of the time; nobody waits for the others
    const ask = { rooms, tree, planLeft, planWidth, planHeight, width, height, soil: plot.soil, light }, there = this.#dug?.plot.id === plot.id ? this.#dug.plan : undefined, first = there ? scale : scale / 2;
    this.#last = ask;
    if (there) this.#clear();
    this.#helper.ask("nest", "nest", { ...ask, before: there, view: WHOLE, scale: first }, ({ plan, ...pictures }) => {
      const made: Made = { ...pictures, view: WHOLE, scale: first };
      if (key !== this.#key || !this.#want) return this.#let(made);
      const old = this.#dug, dir = dirOf(plan), kept = old?.plot.id === plot.id && old.dir === dir && old.plan.mouth === plan.mouth && old.plan.width === plan.width && old.plan.height === plan.height ? old : null;
      const halls = plan.rooms.map((room): Hall => {
        const part = parts[room.id]?.id ?? null, size = rooms[room.id].grown, mound = size === null ? null : moundOf(room, size), had = kept?.halls.find(({ home: { part: of, room: { x, y, half } } }) => of === part && x === room.x && y === room.y && half === room.half);
        if (had) { had.home.bed.mound = mound; return had; }
        let ways: Ways | undefined; // most chambers have nobody on their way
        const far = FIRST + PITCH * (LEAVES + 8), bed: Bed = { mound };
        return { home: { part, room, seed: room.seat, bed, get ways() { return (ways ??= waysOf(plan, room, { dir, far }, bed)); } }, path: null, lamp: lampOf(room), name: box("scene-name"), tasks: box("scene-tasks"), lights: { runs: 0, waits: 0, failed: 0 } };
      });
      for (const { name, tasks } of old?.halls ?? []) if (!halls.some((hall) => hall.name === name)) { name.remove(); tasks.remove(); }
      this.#let(old?.made); this.#let(old?.close);
      this.#behind = this.#glass = "";
      this.#hues = colorsOf(light);
      this.#dug = { ...this.#want, key, plan, made, close: null, halls, dir };
      this.#aim(false);
      this.#sharpen();
      this.#live(kept !== null && [...this.#colony.jobs.values()].every((job) => halls.some(({ home }) => home === job.home)), this.#late);
      this.#late = false;
      this.onReady?.();
    }, (message) => { this.#key = ""; this.#events.onFail?.(message); this.onBroken?.(); });
  }
  /** Dug again in sight: what is put together already is enough until the others come, and the pictures of now would only take the memory of those. */
  #clear(): void {
    const dug = this.#dug!;
    if (!this.#open || !dug.made) return;
    this.#lie(dug, WHOLE);
    this.#let(dug.made); this.#let(dug.close);
    dug.made = dug.close = null;
  }
  /** Tells the ants what is so now. `seen`: the person looks at this very nest, so what changed is played. `read`: what is new was only
   * read now, and is found at work. */
  #live(seen: boolean, read = false): void {
    if (!this.#open) return;
    const { halls, plan, dir, inside: { parts, lost, leaves }, look } = this.#dug!, colony = this.#colony, moves = look.motion === "normal";
    const room = (dir > 0 ? this.#free[1] - plan.mouth : plan.mouth - this.#free[0]) - FIRST - 44, lies = leaves.filter(({ state, cut }) => state === "called" || (state !== "queued" && state !== "done" && cut < 1)).length;
    let waiting = Math.min(LEAVES, Math.floor(room / PITCH) + 1 - lies);
    colony.whole = sizeIn(plan); colony.larger = largerIn(plan);
    colony.pitch = clamp(room / Math.max(1, lies - 1), 22, PITCH);
    colony.set(leaves.filter(({ state }) => state !== "queued" || waiting-- > 0), halls.map(({ home }) => home), new Map([...parts, { id: null, ...lost }].map(({ id, delivered }) => [id, delivered])), seen, moves, read);
    if (!seen || !moves) for (const hall of halls) hall.lights = this.#lightsOf(hall);
    this.#furnish();
    this.loop.wake();
  }
  #lightsOf({ home }: Hall): Hall["lights"] {
    const states = [...this.#colony.jobs.values()].filter((j) => j.home === home && !j.laid && !j.untold).map((j) => j.leaf.state);
    return { runs: +states.some((s) => s === "runs" || s === "done"), waits: +states.includes("waits"), failed: +states.includes("failed") };
  }

  // ---------------------------------------------------------------- the words, which the page writes
  /** An empty box for each name, for the tasks of each chamber and for each leaf that waits outside. */
  #furnish(): void {
    const { halls } = this.#dug!, old = this.#leaves, held = document.activeElement, outside = [...this.#colony.jobs.values()].filter(({ leaf, next, untold }) => ["queued", "called"].includes((next ?? leaf).state) && !untold);
    this.#leaves = new Map(outside.sort((a, b) => a.at - b.at).map(({ leaf: { id } }) => [id, old.get(id) ?? box("scene-leaf")]));
    const key = JSON.stringify([this.#dug!.plot.id, halls.map(({ home: { part, room: { x, y } } }) => [part, x, y]), [...this.#leaves.keys()]]);
    if (key === this.#told) return;
    this.#told = key;
    this.#words.replaceChildren(...halls.flatMap(({ name, tasks }) => [name, tasks]), ...this.#leaves.values());
    if (held !== document.activeElement && this.#words.contains(held)) (held as HTMLElement).focus({ preventScroll: true }); // moved in the page, it loses the keyboard
    this.#lay();
    this.#events.onTags?.({ parts: new Map(halls.map(({ home: { part }, name, tasks }) => [part, { name, tasks }])), leaves: new Map(this.#leaves) });
  }
  /** The boxes of the leaves go with them. */
  #lay(): void {
    for (const [id, el] of this.#leaves) {
      const job = this.#colony.jobs.get(id);
      if (!job) continue;
      const [x, y] = this.#screen(this.#place(job)), left = `${Math.round(x)}px`, top = `${Math.round(y)}px`;
      if (el.style.left !== left || el.style.top !== top) Object.assign(el.style, { left, top, visibility: x < 0 || y < 0 || x > this.#width ? "hidden" : "" });
    }
  }
  fit(): void {
    const dug = this.#dug;
    if (!dug || !this.#open || this.#way) return;
    const { plan, dir } = dug, { k, x: X, y: Y } = this.#eye, waits = (hall: Hall) => +this.#lightsOf(hall).waits, halls = [...dug.halls].sort((a, b) => waits(b) - waits(a)), size = (el: HTMLElement): Size => { const { width, height } = el.getBoundingClientRect(); return { width: Math.ceil(width) + 1, height: Math.ceil(height) }; };
    // as wide as it is written, and the tasks in both ways, all of them at once: each change of the page before a size is read costs a layout
    for (const { name } of halls) name.style.maxWidth = "";
    const forms = FORMS.map((form) => { for (const { tasks } of halls) tasks.className = `scene-tasks ${form}`; return halls.map(({ tasks }) => size(tasks)); });
    const names = halls.map(({ name }) => size(name)), [left, right, bottom] = this.#seen;
    const end = plan.mouth + dir * (this.#colony.last + 40), at = ([l, t, r, b]: Rect): Rect => [l * k + X, t * k + Y, r * k + X, b * k + Y], ground = at([Math.min(plan.mouth - dir * 24, end), plan.base - 54, Math.max(plan.mouth - dir * 24, end), plan.base + 10]);
    const rooms = halls.map(({ home: { room: r } }) => ({ ...r, x: r.x * k + X, y: r.y * k + Y, half: r.half * k, tall: r.tall * k, floor: r.floor * k + Y })), shown = rooms.map(({ x, y, half, tall }) => x + half > left && x - half < right && y + tall > this.#margin.top && y - tall < bottom);
    const ways = [...plan.tunnels, ...plan.rooms.map(({ branch }) => branch)].flatMap(({ line, from }) => squares(line, from)).map(at), seenOnes = halls.flatMap((_, i) => (shown[i] ? [i] : []));
    const marks = [...this.#colony.jobs.values()].filter((job) => this.#marked(job) && !job.quiet).map((job): Rect => { const [x, y] = this.#sign(job); return [x - 12, y - 12, x + 12, y + 12]; });
    const spots = new Map(placeWords(seenOnes.map((i) => ({ room: rooms[i], calls: waits(halls[i]) > 0, name: names[i], tasks: forms[0][i].height ? forms.map((sizes) => sizes[i]) : null })), [left + 6, this.#margin.top, right - 6, bottom], [ground, ...marks], ways).map((spot, n) => [seenOnes[n], spot]));
    halls.forEach(({ name, tasks }, i) => {
      const spot = spots.get(i);
      if (!spot) { name.style.visibility = tasks.style.visibility = "hidden"; return; } // out of the window
      const { x, y } = rooms[i], [from, top, end] = spot.name ?? [x - names[i].width / 2, y, x + names[i].width / 2];
      Object.assign(name.style, { left: `${Math.round(from)}px`, top: `${Math.round(top)}px`, maxWidth: `${Math.ceil(end - from)}px`, visibility: "inherit" }); // never more than the layer it is in
      name.classList.toggle("none", !spot.name);
      tasks.className = `scene-tasks ${FORMS[spot.form]}`;
      if (spot.tasks) Object.assign(tasks.style, { left: `${Math.round(spot.tasks[0])}px`, top: `${Math.round(spot.tasks[1])}px`, visibility: "inherit" });
    });
  }

  // ---------------------------------------------------------------- what lies where
  get #view(): View { return this.#eye; }
  /** From the window to the plan, and back. */
  #plan(x: number, y: number): [number, number] { const { k, x: X, y: Y } = this.#view; return [(x - X) / k, (y - Y) / k]; }
  #screen(p: V3): [number, number] { const { k, x: X, y: Y } = this.#view, [x, y] = seen(p); return [x * k + X, y * k + Y]; }
  #place(job: Job): V3 { const { plan, dir } = this.#dug!, x = plan.mouth + dir * job.at; return [x, surface(plan, x), 0]; }
  /** Where its leaf touches the ground, a little behind the glass. */
  #foot(job: Job): V3 { const [x, y] = this.#place(job); return [x, y, -GROUND * 0.36]; }
  #heap(job: Job): V3 { const { room, ways } = job.home; return [room.x + SPOTS[job.spot % SPOTS.length] * room.half * ways.ground.side, room.floor - 1, -room.half * 0.11]; }
  /** Of what waits or failed: over its pile, in points of the window, as large from near as from afar. */
  #sign(job: Job): [number, number] { const [x, y] = this.#screen(this.#heap(job)); return [x, y - 42]; }
  #hallAt(e: MouseEvent): Hall | undefined { const r = this.canvas.getBoundingClientRect(), [x, y] = this.#plan(e.clientX - r.left, e.clientY - r.top); return this.#dug?.halls.find(({ home: { room: o } }) => Math.abs(x - o.x) < o.half && y > o.y - o.tall && y < o.floor + 4); }
  /** Whose leaf, pieces or ant is there. */
  #leafAt(x: number, y: number): number | null {
    if (!this.#dug) return null;
    let best: number | null = null, least = 1;
    const { k } = this.#view, near = (id: number, p: V3, up: number, reach: number) => { const [X, Y] = seen(p), d = Math.hypot(X - x, Y - up - y) / Math.max(reach, 13 / k); if (d < least) { least = d; best = id; } };
    for (const ant of this.#colony.ants) if (ant.job && !ant.waits) near(ant.job.leaf.id, ant.at, 0, ant.size * 42);
    for (const job of this.#colony.jobs.values()) {
      if (job.left > 0.03) near(job.leaf.id, this.#foot(job), 13, 26);
      if (job.pile || this.#marked(job)) near(job.leaf.id, this.#heap(job), 9, 22);
    }
    return best;
  }
  #marked({ leaf: { state }, untold }: Job): boolean { return !untold && (state === "waits" || state === "failed"); }
  #lit(job: Job | null): boolean { return job !== null && (job.leaf.id === this.#over || job.leaf.id === this.#ringed); }

  // ---------------------------------------------------------------- one frame
  /** The line of the surface in the window, for the cut. */
  get ground(): { mouth: number; at(x: number): number } | null {
    const plan = this.#dug?.plan, { k, x: X, y: Y } = this.#view;
    return plan ? { mouth: plan.mouth * k + X, at: (x) => surface(plan, (x - X) / k) * k + Y } : null;
  }
  paint(dt: number): void {
    const dug = this.#dug, c = this.#c, colony = this.#colony;
    if (!dug || !this.#open) return;
    if (dug.look.motion === "normal") {
      this.#t += dt;
      if (dt) colony.step(dt); // the first frame has no time in it
      for (const hall of dug.halls) {
        const to = this.#lightsOf(hall);
        for (const key of ["runs", "waits", "failed"] as const) hall.lights[key] += (to[key] - hall.lights[key]) * nearing(dt, 2.4);
      }
    }
    this.#travel(dt);
    this.#lay();
    // On the way to a chamber, and while it is dug again, what was put together before is drawn as it is, only larger.
    const goes = this.#way !== null, to = goes ? WHOLE : this.#eye, lies = this.#base !== null && same(this.#base, to), base = lies || !this.#lie(dug, to) ? this.#base ?? to : to;
    if (lies && !goes && this.loop.on) this.#lie(dug, to);
    const scaled = !same(base, this.#eye), all = this.#anew || scaled;
    this.#anew = scaled; // after a frame drawn larger, none of it can stay
    const { width: W, height: H } = c.canvas, view = this.#view, k = view.k * this.#scale, X0 = view.x * this.#scale, Y0 = view.y * this.#scale, larger = view.k / base.k, moved = [(view.x - base.x * larger) * this.#scale, (view.y - base.y * larger) * this.#scale];
    const place = (pen: Pen) => { pen.setTransform(k, 0, 0, k, X0, Y0); pen.lineCap = pen.lineJoin = "round"; };

    // only where something changes is anything drawn again
    const under = this.#actors(dug).sort((a, b) => a.deep - b.deep), over = this.#signs(dug), columns = Math.ceil(W / TILE), rows = Math.ceil(H / TILE), dirty = new Uint8Array(columns * rows), were = this.#were;
    this.#were = new Map();
    for (const { id, key, box: [x, y, rx, ry] } of [...under, ...over]) {
      const tiles: number[] = [], had = were.get(id);
      for (let j = Math.max(0, Math.floor(((y - ry) * k + Y0) / TILE)); j <= Math.min(rows - 1, Math.floor(((y + ry) * k + Y0) / TILE)); j++) for (let i = Math.max(0, Math.floor(((x - rx) * k + X0) / TILE)); i <= Math.min(columns - 1, Math.floor(((x + rx) * k + X0) / TILE)); i++) tiles.push(j * columns + i);
      if (key === null || !had || had.key !== key) for (const at of had ? [...tiles, ...had.tiles] : tiles) dirty[at] = 1;
      were.delete(id);
      this.#were.set(id, { key, tiles });
    }
    for (const { tiles } of were.values()) for (const at of tiles) dirty[at] = 1;
    const runs: [number, number, number, number][] = [], again = new Path2D();
    if (all) runs.push([0, 0, W, H]);
    else for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) { if (!dirty[j * columns + i]) continue; const from = i; while (i < columns && dirty[j * columns + i]) i++; runs.push([from * TILE, j * TILE, Math.min(W, i * TILE) - from * TILE, Math.min(H, (j + 1) * TILE) - j * TILE]); }
    if (!runs.length) return;
    for (const [x, y, w, h] of runs) again.rect((x - X0) / k, (y - Y0) / k, w / k, h / k);
    const lay = (picture: OffscreenCanvas) => { c.setTransform(larger, 0, 0, larger, moved[0], moved[1]); if (scaled) c.drawImage(picture, 0, 0); else for (const [x, y, w, h] of runs) c.drawImage(picture, x, y, w, h, x, y, w, h); place(c); };
    // who walks is whole inside of what is drawn again; what lies still may not be, and is cut there
    const draw = (actor: Actor) => { const seen = all || this.#were.get(actor.id)!.tiles.some((at) => dirty[at]); if (!seen) return; if (actor.key === null) return actor.draw(c); c.save(); c.clip(again); actor.draw(c); c.restore(); };
    lay(this.#under);
    under.forEach(draw);
    lay(this.#front);
    over.forEach(draw);
  }
  /** As steps, so that what comes and goes slowly is not put together again at every frame. */
  #steps({ lights: { runs, waits, failed } }: Hall): Lights { const step = (v: number) => Math.round(v * 12) / 12, calls = Math.max(waits, failed); return { runs: step(runs * (1 - 0.75 * calls)), waits: step(waits), failed: step(failed * (1 - 0.5 * waits)) }; }
  /** Puts together what lies still in a view, where it changed. False without pictures. */
  #lie(dug: Dug, view: View): boolean {
    const { made } = dug;
    if (!made) return false;
    if (!this.#base || !same(this.#base, view)) this.#behind = this.#glass = "";
    this.#base = view;
    const other = [this.#compose({ ...dug, made }, view), this.#glaze({ ...dug, made }, view)].some(Boolean);
    this.#anew ||= other;
    return true;
  }
  /** The best picture there is of a view, and how it is laid there. */
  #picture({ made, close }: Dug & { made: Made }, view: View): { made: Made; put: [number, number, number, number, number, number] } {
    const of = close && same(close.view, view) ? close : made, k = view.k / of.view.k, f = (k * this.#scale) / of.scale;
    return { made: of, put: [f, 0, 0, f, (view.x - of.view.x * k) * this.#scale, (view.y - of.view.y * k) * this.#scale] };
  }
  /** All behind the ants: the picture, the light of each chamber, the way of each task and the grains. True when it is another one. */
  #compose(dug: Dug & { made: Made }, view: View): boolean {
    const { halls, look, inside: { parts, lost } } = dug, { made, put } = this.#picture(dug, view);
    const jobs = [...this.#colony.jobs.values()].filter(({ leaf: { state } }) => state !== "queued" && state !== "called"), light = look.mode === "light";
    const told = halls.map(({ home: { part } }) => { const { recent } = parts.find(({ id }) => id === part) ?? lost, shown = this.#colony.shown(part), glows = this.#colony.glows.filter(({ home }) => home.part === part).length; return shown === null ? null : [Math.max(0, shown - glows), recent ?? 0]; });
    const key = JSON.stringify([halls.map((hall) => Object.values(this.#steps(hall))), told, jobs.map((job) => [job.leaf.id, job.home.part, this.#lit(job), Math.round(job.lit * 6), Math.round(job.at / 6), job.left > 0.03])]);
    if (key === this.#behind) return false;
    this.#behind = key;
    const { width, height } = this.canvas, canvas = this.#under;
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    const c = canvas.getContext("2d", { alpha: false })!, k = view.k * this.#scale;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = tones(look.mode).sky; c.fillRect(0, 0, width, height); // the picture may be of the window as it was
    c.setTransform(...put);
    c.drawImage(made.back, 0, 0);
    c.globalCompositeOperation = "lighter";
    for (const hall of halls) {
      const lights = this.#steps(hall), shine = made.shines.find(({ id }) => id === hall.home.room.id);
      if (shine) for (const which of ["runs", "waits", "failed"] as const) if (lights[which]) { c.globalAlpha = lights[which]; c.drawImage(this.#tinted(shine.picture, this.#hues[which]), 0, 0, shine.picture.width, shine.picture.height, shine.x, shine.y, shine.picture.width, shine.picture.height); }
    }
    c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
    c.setTransform(k, 0, 0, k, view.x * this.#scale, view.y * this.#scale); c.lineCap = "round";
    for (const job of jobs) this.#trail(c, job, light);
    const parts3 = this.#parts;
    halls.forEach(({ home }, i) => { const mine = told[i], { mound } = home.bed; if (!mine || !mound) return; parts3.clear(); grains(parts3, mound, home.seed, this.#grain, mine[0], mine[1]); drawParts(c, parts3, this.#light(halls), 1 / k); });
    return true;
  }
  /** The light of a chamber in its color. */
  #tinted(picture: ImageBitmap, hue: number[]): OffscreenCanvas {
    const canvas = this.#tint, { width, height } = picture;
    if (canvas.width < width || canvas.height < height) { canvas.width = Math.max(canvas.width, width); canvas.height = Math.max(canvas.height, height); }
    const c = canvas.getContext("2d")!;
    c.globalCompositeOperation = "copy"; c.drawImage(picture, 0, 0);
    c.globalCompositeOperation = "multiply"; c.fillStyle = `rgb(${hue.map((v) => Math.round((v / PEAK) * 255))})`; c.fillRect(0, 0, width, height);
    c.globalCompositeOperation = "destination-in"; c.drawImage(picture, 0, 0);
    return canvas;
  }
  /** All before the ants: the soil at the glass, and round a chamber the line that says what goes on in it. */
  #glaze(dug: Dug & { made: Made }, view: View): boolean {
    const { halls, look } = dug, { made, put } = this.#picture(dug, view);
    const key = JSON.stringify(halls.map((hall) => Object.values(this.#steps(hall))));
    if (key === this.#glass) return false;
    this.#glass = key;
    const { width, height } = this.canvas, canvas = this.#front, light = look.mode === "light", k = view.k * this.#scale;
    canvas.width = width; canvas.height = height;
    const c = canvas.getContext("2d")!;
    c.setTransform(...put); c.drawImage(made.front, 0, 0);
    c.setTransform(k, 0, 0, k, view.x * this.#scale, view.y * this.#scale); c.lineCap = c.lineJoin = "round";
    const wide = 1 / Math.sqrt(view.k);
    for (const hall of halls) {
      const { home: { room, part, ways } } = hall, { runs, waits, failed } = this.#steps(hall);
      if (runs) shine(c, this.#lamp, room.x, room.y + room.tall * 0.2, room.half * 1.7, runs * 0.3, light);
      if (waits) shine(c, this.#call, room.x, room.y + room.tall * 0.2, room.half * 2, waits * 0.55, light);
      if (!runs && !waits && !failed && part !== null) continue;
      hall.path ??= edgeOf(ways.ground);
      for (const [much, color, w] of [[runs, INSIDE.hot, 3], [waits, INSIDE.need, 4.5], [failed, INSIDE.failed, 3.5]] as const) if (much) { c.strokeStyle = `rgba(${color},${much})`; c.lineWidth = w * wide; c.stroke(hall.path); }
      if (part === null) { c.setLineDash([6 * wide, 7 * wide]); c.strokeStyle = INSIDE.cut; c.lineWidth = 3.4 * wide; c.stroke(hall.path); c.setLineDash([]); } // breaks the line that is there
    }
    return true;
  }

  // ---------------------------------------------------------------- what is drawn over the pictures
  /** Half the size of a grain. */
  get #grain(): number { return this.#colony.whole * 3.6; }
  /** Of a place in the nest: of the day, and of the lamps that are lit near it. A little more on who moves than on the soil: they are what one looks for. */
  #light(halls: Hall[]): (p: V3, up: V3) => number[] {
    const { plan } = this.#dug!, hues = this.#hues, on = halls.filter(({ lights: { runs, waits, failed } }) => runs + waits + failed > 0.04).map((hall) => ({ ...hall, lights: this.#steps(hall) }));
    return (p, up) => {
      const day = dayAt(plan, p, up) * 1.1, out = [0.42 + day * hues.day[0], 0.42 + day * hues.day[1], 0.42 + day * hues.day[2]];
      for (const { home: { room }, lamp, lights } of on) {
        if (Math.abs(p[0] - room.x) > room.half * 1.9 || Math.abs(p[1] - room.y) > room.half * 1.3) continue;
        const l = lampAt(lamp, p, up) * 1.05;
        for (const which of ["runs", "waits", "failed"] as const) for (let i = 0; i < 3; i++) out[i] += l * lights[which] * hues[which][i];
      }
      return [Math.min(1.16, out[0]), Math.min(1.16, out[1]), Math.min(1.16, out[2])];
    };
  }
  #actors({ halls, look, dir, plan: { tree } }: Dug): Actor[] {
    const colony = this.#colony, light = this.#light(halls), pale = look.mode === "light" && !tree, parts = this.#parts, px = 1 / (this.#view.k * this.#scale), fine = this.#view.k * this.#scale * colony.whole > 0.5, T = tones(pale ? "light" : "dark"), actors: Actor[] = [], jobs = [...colony.jobs.values()];
    const deepOf = (p: V3) => dot(p, TO_EYE), first = jobs.filter((j) => j.leaf.state === "queued" && !j.next).sort((a, b) => a.at - b.at)[0];
    for (const ant of colony.ants) {
      if (ant.waits) continue;
      const { at, front, left, up, size, job } = ant, [x, y] = seen(at), high = ant.load === "leaf" ? 84 : 34, over = this.#lit(job), wide = (of: (v: V3) => number) => (70 * Math.abs(of(front)) + 56 * Math.abs(of(left)) + high * Math.abs(of(up))) * size * (over ? 1.5 : 1);
      actors.push({
        id: `ant ${ant.duty} ${job?.leaf.id ?? ant.home.part} ${ant.index}`, key: null, deep: deepOf(at), box: [x, y, wide((v) => v[0]), wide((v) => v[1] + v[2] * RISE)],
        draw: (c) => {
          if (over) shine(c, this.#lamp, x, y, size * 100, 0.9, pale && ant.onGround);
          this.#shadow(c, ant);
          parts.clear();
          build(ant.pose(rgb(coatOf(ant.ai).color), greenOf(job?.leaf.id ?? 0, false).split(",").map(Number), fine), parts);
          drawBody(c, parts, light(at, up), px, at);
        },
      });
    }
    for (const job of jobs) {
      const { id, state } = job.leaf, over = this.#lit(job), marked = this.#marked(job);
      if (job.left > 0.03) {
        const p = this.#foot(job), [x, y] = seen(p), fall = job.falls ** 2, size = lerp(0.7, 1, job.lit), lit = Math.max(job.lit, over ? 0.8 : 0, job === first ? 0.45 : 0), beat = state === "called" ? 0.6 + 0.4 * Math.sin(this.#t * 4) : 0.45;
        actors.push({
          id: `leaf ${id}`, key: job.falls || state === "called" ? null : [Math.round(job.left * 30), Math.round(job.lit * 16), Math.round(x * 2), over, marked, lit > 0.4].join(), deep: deepOf(p), box: [x, y - 20 - fall * 60, 52, 48 + fall * 90],
          draw: (c) => {
            if (marked) shine(c, this.#call, x, y - 12, 40, 0.8, pale);
            else if (job.lit > 0.02 || over) shine(c, this.#lamp, x, y - 12, 44, Math.max(job.lit * beat, over ? 1 : 0), pale);
            drawLeaf(c, { x: x + dir * 26 * size + Math.sin(job.falls * 9) * 16 * job.falls, y: y + 1 - fall * 120, dir: dir > 0 ? -1 : 1, size, left: job.left, green: greenOf(id, pale), lit, turn: Math.sin(job.falls * 9) * 0.7 * job.falls, back: T.plate });
          },
        });
      }
      if (job.pile > 0.02 || marked) {
        const p = this.#heap(job), [x, y] = seen(p), much = Math.max(job.pile, marked ? 0.15 : 0);
        actors.push({
          id: `pile ${id}`, key: [Math.round(much * 14), Math.round(job.chewed * 20), over, state, job.untold > 0, JSON.stringify(this.#steps(halls.find(({ home }) => home === job.home) ?? halls[0]))].join(), deep: deepOf(p), box: [x, y - 8, 46, 46],
          draw: (c) => {
            if (over) shine(c, this.#lamp, x, y - 8, 42, 1, false);
            parts.clear(); pile(parts, p, colony.whole * 1.05, much, job.chewed, greenOf(id, false));
            drawParts(c, parts, light, px);
          },
        });
      }
    }
    for (const { home, n, age } of colony.glows) {
      if (!home.bed.mound) continue;
      const at = grainAt(home.bed.mound, home.seed, n), [x, y] = seen(at.p), glows = soft(age, 0, 0.3) * (1 - soft(age, 0.8, GLOWS));
      actors.push({ id: `grain ${home.part} ${n}`, key: null, deep: deepOf(at.p), box: [x, y, 44, 44], draw: (c) => { shine(c, this.#lamp, x, y, 14 + 28 * glows, glows, false); parts.clear(); grain(parts, at, this.#grain, 1 + glows); drawParts(c, parts, light, px); } });
    }
    return actors;
  }
  /** The marks of what waits for the person or failed, as large from near as from afar. */
  #signs({ look }: Dug): Actor[] {
    const { k, x: X0, y: Y0 } = this.#view, T = tones("dark");
    return [...this.#colony.jobs.values()].filter((job) => this.#marked(job) && !job.quiet).map((job): Actor => {
      const [sx, sy] = this.#sign(job), waits = job.leaf.state === "waits", color = waits ? T.need : T.failed, x = (sx - X0) / k, y = (sy - Y0) / k;
      return {
        id: `sign ${job.leaf.id}`, key: [waits, look.mode].join(), deep: 0, box: [x, y, 13 / k, 13 / k],
        draw: (c) => {
          c.translate(x, y); c.scale(1 / k, 1 / k);
          c.fillStyle = waits ? color : T.plate; c.strokeStyle = waits ? T.plate : color; c.lineWidth = 1.4;
          c.beginPath(); c.arc(0, 0, 10.5, 0, 7); c.fill(); c.stroke();
          drawSign(c as CanvasRenderingContext2D, waits ? "bell" : "alert", -7, -7, 14, waits ? T.onNeed : color);
        },
      };
    });
  }
  /** The shade of an ant on what it stands on, away from the light that is nearest. */
  #shadow(c: Pen, a: Ant): void {
    const S = a.size, lamp = a.inRoom ? lampOf(a.home.room).at : null, away = lamp ? unit(sub(a.at, lamp)) : unit([-SUN[0], -SUN[1], -SUN[2]]), flat = add(away, a.up, -dot(away, a.up)), wide = a.load === "leaf" ? 34 : 27, [X, Y] = seen(add(add(a.at, a.up, -13.4 * S), flat, 11 * S)), at = c.getTransform();
    const [m, n] = seen(a.front).map((v) => (v * 50 * S) / 32), [p, q] = seen(a.left).map((v) => (v * wide * S) / 32);
    c.transform(m, n, p, q, X, Y); c.drawImage(this.#shade, -32, -32); c.setTransform(at);
  }
  /** What the ants of a task drop on their way: from its leaf to its chamber, in its green. */
  #trail(c: Pen, job: Job, light: boolean): void {
    const road = job.home.ways.ground, over = this.#lit(job), next = chance(job.leaf.id * 13 + 7), out = this.#light(this.#dug!.halls), strong = (over ? 1 : 0.62) * job.lit, green = greenOf(job.leaf.id, false).split(",").map(Number);
    for (let d = road.onGround(FIRST - 40) - (job.left > 0.03 ? job.at - 34 - FIRST + 40 : 0); d < road.inside + 14; d += 4 + next() * 7) {
      const v = road.lane(Math.max(0, d), 0.06 + next() ** 1.5 * 0.3), { p, along, over: side, up } = road.place(Math.max(0, d), v), r = (over ? 1.6 : 1) + next() * 0.9, lit = out(p, up), t = c.getTransform(), [x, y] = seen(p), [a, b] = seen(along), [e, f] = seen(side);
      c.fillStyle = `rgba(${green.map((g, i) => Math.round(Math.min(255, g * Math.max(0.72, lit[i]))))},${strong})`;
      c.transform(a * r * 1.5, b * r * 1.5, e * r, f * r, x, y); c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.setTransform(t);
      if (light && d < road.onGround(0)) { c.fillStyle = `rgba(${GARDEN.vein},.12)`; c.fillRect(x - 1, y + 1, 2, 0.6); }
    }
  }
}
/** A tunnel as squares, one after the other. */
const squares = (line: Point[], thick: number): Rect[] => { const out: Rect[] = []; let gone = thick; for (let i = 1; i < line.length; i++) { gone += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]); if (gone >= thick) { gone = 0; const [x, y] = line[i]; out.push([x - thick / 2, y - thick / 2, x + thick / 2, y + thick / 2]); } } return out; };
/** Round a chamber from one side of its door to the other. */
function edgeOf(road: Road): Path2D {
  const path = new Path2D(), ribs = road.ribs.slice(Math.floor(road.inside / RIB) + 1);
  for (const { a } of ribs) path.lineTo(...a);
  for (const { b } of ribs.reverse()) path.lineTo(...b);
  return path;
}
function shadeDisc(): OffscreenCanvas {
  const [canvas, c] = sheet(64, 64), g = c.createRadialGradient(32, 32, 4, 32, 32, 32);
  for (const [at, a] of [[0, 0.62], [0.45, 0.42], [1, 0]]) g.addColorStop(at, `rgba(12,5,2,${a})`);
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  return canvas;
}
