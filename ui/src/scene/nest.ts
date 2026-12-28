/** A nest from the side, by the parts of its project: a chamber for each with its garden, and the tasks as leaves that the ants cut outside
 * and carry there. The helper digs the picture; here is what lives over it. */
import { drawAntSide } from "./antSide.ts";
import { casteOf, Colony, FIRST, GLOWS, PITCH, SPOTS, type Ant, type Home, type Job } from "./colony.ts";
import { backOf, drawGrain, drawLeaf, drawPile, gardenSize, grainAt, greenOf, paintGarden } from "./garden.ts";
import type { Helper } from "./helper.ts";
import { Loop } from "./loop.ts";
import { clamp, lerp, nearing, soft, type Point } from "./math.ts";
import { glow, outline, shine, surface } from "./nestGround.ts";
import type { NestPlan } from "./nestPlaces.ts";
import { placeWords, type Rect, type Size } from "./nestTags.ts";
import { waysOf, type Stand, type Ways } from "./road.ts";
import { drawSign } from "./signs.ts";
import { caveOf, coatOf, GARDEN, INSIDE, tones } from "./soils.ts";
import type { Inside, Look, Margin, NestEvents, NestView, Plot } from "./types.ts";
import { Path, Walker } from "./walk.ts";

/** A chamber on the screen. `lights`: how much each of its lights shows, and they come and go slowly. `garden` null: nobody knows what was
 * delivered there, so nothing is drawn as if it were little. */
type Hall = {
  home: Home; path: Path2D; name: HTMLElement; tasks: HTMLElement; lights: { runs: number; waits: number; failed: number };
  garden: { key: string; image: OffscreenCanvas; tends: { path: Path; walker: Walker } } | null;
};
type Order = { plot: Plot; inside: Inside; look: Look };
/** What is on the screen. It stays until the picture of what was asked last is ready. */
type Dug = Order & { plan: NestPlan; picture: ImageBitmap; halls: Hall[]; dir: 1 | -1 };
/** How the tasks of a chamber are written, as classes of `scene.css`: all of them, the first one and how many more, their signs. */
const FORMS = ["whole", "few", "alone"];
/** The most of the queue that lies outside: the list of the page has all of it. */
const LEAVES = 8;
const box = (name: string) => { const el = document.createElement("div"); el.className = name; return el; };

export class Nest implements NestView {
  readonly canvas: HTMLCanvasElement;
  readonly loop = new Loop(() => (this.#dug?.look.motion === "normal" ? 1 : 0), (dt) => this.paint(dt));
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
  #dug: Dug | null = null;
  #key = "";
  /** The parts were still being read when the picture that is on its way was asked for. */
  #late = false;
  #open = false;
  #colony = new Colony();
  #t = 0;
  #over: number | null = null;
  #ringed: number | null = null;
  #lamp = glow(INSIDE.hot);
  #call = glow(INSIDE.need);
  /** The way of each task, as crumbs. */
  #crumbs = new Map<string, Point[]>();
  /** Over the leaves that wait outside. */
  #leaves = new Map<number, HTMLElement>();
  #told = "";
  #turned = { at: 0, sum: 0 };
  #listening = new AbortController();

  constructor(canvas: HTMLCanvasElement, words: HTMLElement, events: NestEvents, helper: Helper) {
    this.canvas = canvas; this.#words = words; this.#events = events; this.#helper = helper;
    this.#c = canvas.getContext("2d", { alpha: false })!;
    const { signal } = this.#listening, at = (e: MouseEvent) => { const r = canvas.getBoundingClientRect(); return this.#leafAt(e.clientX - r.left, e.clientY - r.top); };
    const hallAt = (e: MouseEvent) => { const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; return this.#dug?.halls.find(({ home: { room: o } }) => Math.abs(x - o.x) < o.half && y > o.y - o.tall && y < o.floor + 4); };
    const over = (id: number | null, x: number, y: number) => { if (id !== null || this.#over !== null) events.onOver?.(id, x, y); this.point(id); };
    canvas.addEventListener("pointermove", (e) => { const id = at(e); canvas.style.cursor = id !== null || hallAt(e) ? "pointer" : ""; over(id, e.clientX, e.clientY); }, { signal });
    canvas.addEventListener("pointerleave", () => over(null, 0, 0), { signal });
    canvas.addEventListener("click", (e) => {
      const id = at(e), hall = hallAt(e);
      if (e.detail > 1) return;
      if (id !== null) events.onPick?.(id); else if (hall) events.onPart?.(hall.home.part);
    }, { signal });
  }
  get margin(): Margin { return this.#margin; }
  set margin(margin: Margin) { this.#margin = margin; this.#ask(); }

  size(width: number, height: number, scale: number): void {
    this.#width = width; this.#height = height; this.#scale = scale;
    if (this.#open) this.#fit();
    this.#ask();
  }
  show(plot: Plot, inside: Inside, look: Look): void { this.#want = { plot, inside, look }; this.#ask(); }
  /** Is this project the one on the screen, or ready to be? */
  isReady(id: string): boolean { return this.#dug?.plot.id === id; }
  /** The canvas was lost and is back. */
  again(): void { this.#key = ""; this.#ask(); }
  focus(id: number | null): void { this.#ringed = id; this.loop.wake(); }
  point(id: number | null): void { if (id !== this.#over) { this.#over = id; this.loop.wake(); } }
  stop(): void { this.#listening.abort(); this.close(); }

  // ---------------------------------------------------------------- in and out
  #fit(): void { this.canvas.width = Math.round(this.#width * this.#scale); this.canvas.height = Math.round(this.#height * this.#scale); }
  open(): void { if (this.#open) return; this.#open = true; this.#fit(); this.#live(false); this.paint(0); }
  /** Nobody is inside: its canvas and its pictures are let go. */
  close(): void {
    if (this.#over !== null) this.#events.onOver?.(null, 0, 0); // with little motion the page is still there, and its words with it
    this.#open = false;
    this.loop.stop();
    this.canvas.width = this.canvas.height = 0;
    this.#dug?.picture.close();
    this.#dug = this.#want = null;
    this.#key = this.#told = "";
    this.#late = false;
    this.#over = this.#ringed = null;
    this.#colony = new Colony();
    this.#crumbs.clear();
    this.#leaves.clear();
    this.#words.replaceChildren();
    this.#events.onTags?.({ parts: new Map(), leaves: new Map() });
  }
  /** The wheel turned while the person is inside: back is the way out. */
  turn(deltaY: number): void {
    const now = performance.now(), turned = this.#turned;
    if (now - turned.at > 220) turned.sum = 0;
    turned.at = now;
    turned.sum += deltaY;
    if (turned.sum > 60) { turned.sum = -1e4; this.#events.onLeave?.(); }
  }

  // ---------------------------------------------------------------- digging, only when the parts or the window are others
  /** Where the chambers may be: beside and over what the page has there. */
  get #free(): [width: number, height: number] { return [Math.max(320, this.#width - this.#margin.right), Math.max(260, this.#height - this.#margin.bottom)]; }
  #ask(): void {
    const want = this.#want;
    if (!want || !this.#width) return;
    const { plot, inside: { parts, lost, leaves }, look } = want, light = look.mode === "light", [planWidth, planHeight] = this.#free, most = Math.max(1, ...parts.map(({ size }) => size ?? 0));
    const some = lost.delivered || leaves.some(({ part }) => part === null);
    // In steps, so that one file more moves nothing. The place of what belongs nowhere is kept from the start, so that nobody moves when it is
    // needed, and it is a large one: what waits for the person is often there, and one size for few and for many digs nothing again in sight.
    const rooms = [...parts.map(({ size }, id) => ({ id, share: size === null ? 0.85 : Math.round(lerp(0.66, 1, Math.sqrt(size / most)) * 20) / 20 })), { id: parts.length, share: +!!(some || !parts.length) }];
    const key = JSON.stringify([plot.id, plot.soil, light, this.#width, this.#height, planWidth, planHeight, this.#scale, this.#margin.top, rooms, parts.map(({ id }) => id)]);
    if (key === this.#key) { if (this.#dug?.plot.id === plot.id) { const { reading } = this.#dug.inside; Object.assign(this.#dug, want); this.#live(true, reading); } return; }
    this.#key = key;
    this.#late ||= this.#dug?.inside.reading ?? false;
    const width = this.#width, height = this.#height, scale = this.#scale;
    this.#helper.ask("nest", "nest", { rooms, planWidth, planHeight, before: this.#dug?.plot.id === plot.id ? this.#dug.plan : undefined, width, height, scale, soil: plot.soil, light }, ({ plan, picture }) => {
      if (key !== this.#key || !this.#want) return picture.close();
      const old = this.#dug, dir = plan.mouth < planWidth / 2 ? 1 : -1, same = old?.plot.id === plot.id && old.dir === dir && old.plan.mouth === plan.mouth && old.plan.width === plan.width && old.plan.height === plan.height ? old : null;
      const halls = plan.rooms.map((room): Hall => {
        const part = parts[room.id]?.id ?? null, had = same?.halls.find(({ home: { part: of, room: { x, y, half } } }) => of === part && x === room.x && y === room.y && half === room.half);
        if (had) return had;
        let ways: Ways | undefined; // most chambers have nobody on their way
        const far = FIRST + PITCH * (LEAVES + 8), sky = this.#margin.top;
        return {
          home: { part, room, seed: room.seat, garden: gardenSize(room.half, 0), get ways() { return (ways ??= waysOf(plan, room, sky, { dir, far })); } },
          path: outline(room), name: box("scene-name"), tasks: box("scene-tasks"), lights: { runs: 0, waits: 0, failed: 0 }, garden: null,
        };
      });
      for (const { name, tasks } of old?.halls ?? []) if (!halls.some((hall) => hall.name === name)) { name.remove(); tasks.remove(); }
      old?.picture.close();
      this.#crumbs.clear();
      this.#dug = { ...this.#want, plan, picture, halls, dir };
      this.#live(same !== null && [...this.#colony.jobs.values()].every((job) => halls.some(({ home }) => home === job.home)), this.#late);
      this.#late = false;
      this.onReady?.();
    }, (message) => { this.#key = ""; this.#events.onFail?.(message); this.onBroken?.(); });
  }
  /** Tells the ants what is so now. `seen`: the person looks at this very nest, so what changed is played. `read`: what is new was only
   * read now, and is found at work. */
  #live(seen: boolean, read = false): void {
    if (!this.#open) return;
    const { halls, plan, dir, inside: { parts, lost, leaves }, look } = this.#dug!, colony = this.#colony, moves = look.motion === "normal";
    const room = (dir > 0 ? this.#free[0] - plan.mouth : plan.mouth) - FIRST - 44, lies = leaves.filter(({ state, cut }) => state === "called" || (state !== "queued" && state !== "done" && cut < 1)).length;
    let waiting = Math.min(LEAVES, Math.floor(room / PITCH) + 1 - lies);
    colony.whole = clamp(plan.rooms[0].half * 0.0062, 0.4, 0.5);
    colony.pitch = clamp(room / Math.max(1, lies - 1), 22, PITCH);
    colony.set(leaves.filter(({ state }) => state !== "queued" || waiting-- > 0), halls.map(({ home }) => home), new Map([...parts, { id: null, ...lost }].map(({ id, delivered }) => [id, delivered])), seen, moves, read);
    if (!seen || !moves) for (const hall of halls) hall.lights = this.#lightsOf(hall);
    this.#garden();
    this.#furnish();
    this.loop.wake();
  }
  /** Paints again the gardens that grew. */
  #garden(): void {
    const { halls, inside: { parts, lost } } = this.#dug!;
    for (const hall of halls) {
      const { home } = hall, { delivered, recent } = parts.find(({ id }) => id === home.part) ?? lost, shown = this.#colony.shown(home.part);
      if (shown === null) { hall.garden = null; continue; }
      const fresh = Math.max(0, (recent ?? 0) - (delivered! - shown)), key = [shown, fresh, this.#scale].join();
      if (hall.garden?.key === key) continue;
      home.garden = gardenSize(home.room.half, shown);
      const back = new Path(backOf(home.garden, home.seed)), L = back.length, at = hall.garden?.tends.walker.at, walker = new Walker({ from: L * 0.12, to: L * 0.88, size: 0.24, speed: 7, seed: home.seed * 5 + 2, way: home.seed % 2 ? 1 : -1 });
      if (at) walker.at = clamp(at, L * 0.12, L * 0.88);
      hall.garden = { key, image: paintGarden(home.garden, shown, fresh, home.seed, this.#scale), tends: { path: back, walker } };
    }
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
      const { x, y } = this.#place(job), left = `${Math.round(x)}px`;
      if (el.style.left !== left) { el.style.left = left; el.style.top = `${Math.round(y)}px`; }
    }
  }
  fit(): void {
    const dug = this.#dug;
    if (!dug || !this.#open) return;
    const { plan, dir } = dug, waits = (hall: Hall) => +this.#lightsOf(hall).waits, halls = [...dug.halls].sort((a, b) => waits(b) - waits(a)), size = (el: HTMLElement): Size => { const { width, height } = el.getBoundingClientRect(); return { width: Math.ceil(width) + 1, height: Math.ceil(height) }; };
    // as wide as it is written, and the tasks in both ways, all of them at once: each change of the page before a size is read costs a layout
    for (const { name } of halls) name.style.maxWidth = "";
    const forms = FORMS.map((form) => { for (const { tasks } of halls) tasks.className = `scene-tasks ${form}`; return halls.map(({ tasks }) => size(tasks)); });
    const names = halls.map(({ name }) => size(name)), [right, bottom] = this.#free;
    const end = plan.mouth + dir * (this.#colony.last + 40), ground: Rect = [Math.min(plan.mouth - dir * 24, end), plan.base - 54, Math.max(plan.mouth - dir * 24, end), plan.base + 10];
    const marks = [...this.#colony.jobs.values()].filter((job) => this.#marked(job) && !job.quiet).map((job): Rect => { const { x, y } = this.#heap(job); return [x - 12, y - 57, x + 12, y - 33]; });
    const spots = placeWords(halls.map((hall, i) => ({ room: hall.home.room, calls: waits(hall) > 0, name: names[i], tasks: forms[0][i].height ? forms.map((sizes) => sizes[i]) : null })), [this.#margin.left + 6, this.#margin.top, right - 6, bottom], [ground, ...marks]);
    halls.forEach(({ name, tasks }, i) => {
      const spot = spots[i];
      const { x, y } = halls[i].home.room, [left, top, end] = spot.name ?? [x - names[i].width / 2, y, x + names[i].width / 2];
      Object.assign(name.style, { left: `${Math.round(left)}px`, top: `${Math.round(top)}px`, maxWidth: `${Math.ceil(end - left)}px`, visibility: "inherit" }); // never more than the layer it is in
      name.classList.toggle("none", !spot.name);
      tasks.className = `scene-tasks ${FORMS[spot.form]}`;
      if (spot.tasks) Object.assign(tasks.style, { left: `${Math.round(spot.tasks[0])}px`, top: `${Math.round(spot.tasks[1])}px`, visibility: "inherit" });
    });
  }

  // ---------------------------------------------------------------- what lies where
  #place(job: Job): { x: number; y: number } { const { plan, dir } = this.#dug!, x = plan.mouth + dir * job.at; return { x, y: surface(plan, x) }; }
  #heap(job: Job): { x: number; y: number } { const { room, ways } = job.home; return { x: room.x + SPOTS[job.spot % SPOTS.length] * room.half * ways.ground.side, y: room.floor - 1 }; }
  /** Whose leaf, pieces or ant is there. */
  #leafAt(x: number, y: number): number | null {
    if (!this.#dug) return null;
    let best: number | null = null, least = 1;
    const near = (id: number, X: number, Y: number, reach: number) => { const d = Math.hypot(X - x, Y - y) / reach; if (d < least) { least = d; best = id; } };
    for (const ant of this.#colony.ants) if (ant.job) { const s = ant.stand; near(ant.job.leaf.id, s.x + Math.sin(s.angle) * ant.reach * 0.4, s.y - Math.cos(s.angle) * ant.reach * 0.4, Math.max(13, ant.reach * 0.8)); }
    for (const job of this.#colony.jobs.values()) {
      if (job.left > 0.03) { const p = this.#place(job); near(job.leaf.id, p.x, p.y - 13, 26); }
      if (job.pile || this.#marked(job)) { const p = this.#heap(job); near(job.leaf.id, p.x, p.y - 9, 22); }
    }
    return best;
  }
  #marked({ leaf: { state }, untold }: Job): boolean { return !untold && (state === "waits" || state === "failed"); }
  #lit(job: Job | null): boolean { return job !== null && (job.leaf.id === this.#over || job.leaf.id === this.#ringed); }

  // ---------------------------------------------------------------- one frame
  /** The line of the surface, for the cut. */
  get ground(): { mouth: number; at(x: number): number } | null { const plan = this.#dug?.plan; return plan ? { mouth: plan.mouth, at: (x) => surface(plan, x) } : null; }
  paint(dt: number): void {
    const dug = this.#dug, c = this.#c, k = this.#scale, colony = this.#colony;
    if (!dug || !this.#open) return;
    const { picture, halls, look, plot: { soil } } = dug, light = look.mode === "light", moves = look.motion === "normal", cave = caveOf(soil), T = tones(look.mode);
    if (moves) {
      this.#t += dt;
      const shown = colony.glows.length;
      colony.step(dt);
      if (colony.glows.length > shown) this.#garden();
      for (const hall of halls) {
        hall.garden?.tends.walker.step(dt, this.#t);
        const to = this.#lightsOf(hall);
        for (const key of ["runs", "waits", "failed"] as const) hall.lights[key] += (to[key] - hall.lights[key]) * nearing(dt, 2.4);
      }
    }
    this.#lay();
    const t = this.#t, ants = colony.ants.map((ant) => ({ ant, stand: ant.stand })), jobs = [...colony.jobs.values()];
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (picture.width < c.canvas.width || picture.height < c.canvas.height) { c.fillStyle = T.sky; c.fillRect(0, 0, c.canvas.width, c.canvas.height); } // of the window as it was
    c.drawImage(picture, 0, 0);
    c.setTransform(k, 0, 0, k, 0, 0);
    c.lineCap = c.lineJoin = "round";

    for (const job of jobs) if (job.leaf.state !== "queued" && job.leaf.state !== "called") this.#trail(job, light);
    // the light of a chamber first, so that all in it is lit
    const beat = moves ? 0.5 + 0.5 * Math.sin(t * 2.6) : 0.5;
    for (const { home: { room, part }, path, lights } of halls) {
      if (lights.runs > 0.01) {
        shine(c, this.#lamp, room.x, room.y + room.tall * 0.3, room.half * 1.9, lights.runs * (light ? 0.5 : 0.62), light);
        c.strokeStyle = `rgba(${INSIDE.hot},${lights.runs})`; c.lineWidth = 3; c.stroke(path);
      }
      if (lights.waits > 0.01) {
        shine(c, this.#call, room.x, room.y, Math.max(96, room.half * 2.3) * (1 + beat * 0.1), lights.waits * (0.75 + beat * 0.25) * (light ? 0.6 : 0.85), light);
        c.strokeStyle = `rgba(${INSIDE.need},${lights.waits})`; c.lineWidth = 5; c.stroke(path);
      }
      if (lights.failed > 0.01) { c.strokeStyle = `rgba(${INSIDE.failed},${lights.failed})`; c.lineWidth = 3; c.stroke(path); }
      if (part === null) { c.setLineDash([7, 7]); c.strokeStyle = `rgba(${INSIDE.line},.9)`; c.lineWidth = 2; c.stroke(path); c.setLineDash([]); }
    }
    for (const { ant, stand } of ants) if (!ant.inRoom && !ant.onGround) this.#ant(ant, stand, cave, light);
    for (const hall of halls) this.#hall(hall, ants, jobs, cave, light);
    this.#outside(jobs, light, T.plate);
    for (const { ant, stand } of ants) if (ant.onGround) this.#ant(ant, stand, cave, light);
  }
  /** What the ants of a task drop on their way: from its leaf to its chamber, in its green. */
  #trail(job: Job, light: boolean): void {
    const c = this.#c, road = job.home.ways.ground, from = road.onGround(job.at - 34), key = [job.leaf.id, job.home.part].join(), over = this.#lit(job);
    let crumbs = this.#crumbs.get(key);
    if (!crumbs) {
      crumbs = [];
      for (let d = road.onGround(FIRST - 40), i = 0; d < road.door[1] + 8; d += 15 + ((i * 7 + job.leaf.id * 3) % 9), i++) { const p = road.at(d, 1, 6), up = 1.5 + ((i * 5 + job.leaf.id) % 4); crumbs.push([p.x + Math.sin(p.angle) * up, p.y - Math.cos(p.angle) * up]); }
      this.#crumbs.set(key, crumbs);
    }
    c.fillStyle = `rgba(${greenOf(job.leaf.id, false)},${(over ? 1 : 0.62) * job.lit})`;
    c.beginPath();
    for (const [x, y] of crumbs) { c.moveTo(x + 2, y); c.arc(x, y, over ? 2.4 : 1.5, 0, 7); }
    if (job.left > 0.03) for (let d = from; d < road.onGround(FIRST - 40); d += 17) { const p = road.at(d, 1, 6); c.moveTo(p.x + 2, p.y - 2); c.arc(p.x, p.y - 2, over ? 2.4 : 1.5, 0, 7); }
    if (light) { c.strokeStyle = `rgba(${GARDEN.vein},.5)`; c.lineWidth = 0.7; c.stroke(); }
    c.fill();
  }
  /** A chamber from the back to the front: who passes behind the garden, the garden and who lives on it, the piles and who works at them. */
  #hall({ home, garden }: Hall, ants: { ant: Ant; stand: Stand }[], jobs: Job[], cave: string, light: boolean): void {
    const c = this.#c, k = this.#scale, { room } = home, t = this.#t, mine = jobs.filter((j) => j.home === home), here = ants.filter(({ ant }) => ant.home === home && ant.inRoom && ant.job), foot = room.floor - 0.5;
    for (const { ant, stand } of here) if (!ant.inFront) this.#ant(ant, stand, cave, light);
    if (garden) {
      const { image, tends: { walker: w, path } } = garden, [x, y, angle] = path.at(w.at, 5);
      c.drawImage(image, room.x - image.width / k / 2, foot + 8 - image.height / k, image.width / k, image.height / k);
      drawAntSide(c, { caste: "gardener", coat: coatOf(null), x: room.x + x, y: foot + y, angle, size: 0.27, phase: w.phase, still: w.still, bow: w.still * 0.9, dir: Math.abs(w.dir) < 0.12 ? 0.12 : w.dir, t, seed: home.seed + 1, line: 0.8 }, cave);
    }
    for (const { home: h, n, age } of this.#colony.glows) if (h === home) {
      const [x, y] = grainAt(home.garden, home.seed, n), glows = soft(age, 0, 0.3) * (1 - soft(age, 0.8, GLOWS));
      shine(c, this.#lamp, room.x + x, foot + y, 16 + 26 * glows, glows, light);
      drawGrain(c, room.x + x, foot + y, 1, glows);
    }
    for (const job of mine) {
      const { x, y } = this.#heap(job), { state } = job.leaf, over = this.#lit(job), marked = this.#marked(job);
      if (job.pile < 0.02 && !marked) continue;
      if (over || (!job.untold && (state === "runs" || state === "done"))) shine(c, this.#lamp, x, y - 8, over ? 40 : 30, over ? 1 : 0.7, light);
      if (marked && state === "waits") shine(c, this.#call, x, y - 8, 46, 1, light);
      drawPile(c, x, y, 1, Math.max(job.pile, marked ? 0.15 : 0), job.chewed, greenOf(job.leaf.id, false), state === "failed" ? 0.6 : 1);
    }
    for (const { ant, stand } of here) if (ant.inFront) this.#ant(ant, stand, cave, light);
    for (const job of mine) {
      if (!this.#marked(job) || job.quiet) continue;
      const { x, y } = this.#heap(job), waits = job.leaf.state === "waits", T = tones("dark"), Y = y - 45, color = waits ? T.need : T.failed;
      c.fillStyle = waits ? color : T.plate; c.strokeStyle = waits ? T.plate : color; c.lineWidth = 1.4;
      c.beginPath(); c.arc(x, Y, 10.5, 0, 7); c.fill(); c.stroke();
      drawSign(c, waits ? "bell" : "alert", x - 7, Y - 7, 14, waits ? T.onNeed : color);
    }
  }
  /** The leaves on the ground, in their order. */
  #outside(jobs: Job[], light: boolean, back: string): void {
    const c = this.#c, { dir } = this.#dug!, first = jobs.filter((j) => j.leaf.state === "queued" && !j.next).sort((a, b) => a.at - b.at)[0];
    for (const job of jobs) {
      if (job.left < 0.03) continue;
      const { x, y } = this.#place(job), { state } = job.leaf, over = this.#lit(job), fall = job.falls * job.falls, size = lerp(0.66, 0.94, job.lit);
      const lit = Math.max(job.lit, over ? 0.8 : 0, job === first ? 0.45 : 0);
      if (this.#marked(job)) shine(c, this.#call, x, y - 12, 40, 0.8, light);
      else if (job.lit > 0.02 || over) shine(c, this.#lamp, x, y - 12, 44, Math.max(job.lit * (state === "called" ? 0.6 + 0.4 * Math.sin(this.#t * 4) : 0.75), over ? 1 : 0), light);
      drawLeaf(c, { x: x + dir * 24 * size + Math.sin(job.falls * 9) * 16 * job.falls, y: y - 2 - fall * 120, dir: dir > 0 ? -1 : 1, size, left: job.left, green: greenOf(job.leaf.id, light), lit, turn: Math.sin(job.falls * 9) * 0.7 * job.falls, back });
    }
  }
  #ant(ant: Ant, { x, y, angle, roll }: Stand, cave: string, light: boolean): void {
    const c = this.#c, { size, reach, duty, job } = ant, over = this.#lit(job), up = reach * 0.45, moves = this.#dug!.look.motion === "normal", place = c.getTransform();
    if (over) shine(c, this.#lamp, x + Math.sin(angle) * up, y - Math.cos(angle) * up, reach * 2.6, 0.9, light);
    c.translate(x, y); c.rotate(angle); c.scale(1, Math.max(0.3, Math.abs(roll)));
    const yaw = roll < 0 ? Math.PI - ant.yaw : ant.yaw, green = job ? greenOf(job.leaf.id, light && ant.onGround) : undefined;
    drawAntSide(c, { caste: casteOf(duty), coat: coatOf(ant.ai), x: 0, y: 0, size, phase: ant.phase, still: ant.still, bow: ant.bow, dir: Math.cos(yaw) < 0 ? -1 : 1, yaw: moves ? yaw : undefined, t: this.#t * (duty === "caller" ? 1.5 : 1), seed: ant.seed, load: ant.load, leaf: green, line: 1 }, cave);
    c.setTransform(place);
  }
}
