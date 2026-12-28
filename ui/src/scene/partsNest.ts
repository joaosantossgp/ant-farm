/** A nest seen by the parts of its project: a chamber for each, its garden, and the leaves on their way. Something to look at:
 * the app still shows `nest.ts`, and only `parts.html` makes this one. */
import { drawAntSide } from "./antSide.ts";
import { casteOf, Colony, FIRST, GLOWS, PITCH, SPOTS, type Ant, type Home, type Job } from "./colony.ts";
import { backOf, drawGrain, drawLeaf, drawPile, gardenSize, grainAt, greenOf, paintGarden } from "./garden.ts";
import type { Helper } from "./helper.ts";
import { Loop } from "./loop.ts";
import { clamp, lerp, nearing, soft, type Point } from "./math.ts";
import { glow, outline, shine, surface } from "./nestGround.ts";
import type { NestPlan, Room } from "./nestPlaces.ts";
import { waysOf, type Stand } from "./road.ts";
import { drawSign } from "./signs.ts";
import { caveOf, coatOf, GARDEN, INSIDE, tones } from "./soils.ts";
import type { Leaf, Look, Margin, Part, PartsEvents, Soil } from "./types.ts";
import { Path, Walker } from "./walk.ts";

/** A chamber on the screen. `lights`: how much each of its lights shows, and they come and go slowly. */
type Hall = {
  home: Home; path: Path2D; box: HTMLElement; below: HTMLElement; tends: { path: Path; walker: Walker }; lights: { runs: number; waits: number; failed: number };
  garden: { key: string; image: OffscreenCanvas } | null;
};
type Dug = { plan: NestPlan; picture: ImageBitmap; halls: Hall[]; dir: 1 | -1 };
type Order = { parts: Part[]; leaves: Leaf[]; look: Look; soil: Soil };
/** Leaves that can lie outside before the ground ends. */
const LYING = 14;

export class PartsNest {
  readonly canvas: HTMLCanvasElement;
  readonly loop = new Loop(() => (this.#dug && this.#want?.look.motion === "normal" ? 1 : 0), (dt) => this.paint(dt * this.speed));
  /** Times the pace of life, for who only looks. */
  speed = 1;
  margin: Margin = { left: 0, top: 0, right: 0, bottom: 0 };
  readonly colony = new Colony();
  /** The chamber the page speaks of: `part`, or undefined for none. */
  ring: string | null | undefined;
  #c: CanvasRenderingContext2D;
  #words: HTMLElement;
  #events: PartsEvents;
  #helper: Helper;
  #width = 0; #height = 0; #scale = 1;
  #want: Order | null = null;
  #dug: Dug | null = null;
  #key = "";
  #fresh = false;
  #t = 0;
  #over: number | null = null;
  #lamp = glow(INSIDE.hot);
  #call = glow(INSIDE.need);
  #crumbs = new Map<string, Point[]>();

  constructor(canvas: HTMLCanvasElement, words: HTMLElement, events: PartsEvents, helper: Helper) {
    this.canvas = canvas; this.#words = words; this.#events = events; this.#helper = helper;
    this.#c = canvas.getContext("2d", { alpha: false })!;
    const at = (e: MouseEvent) => { const r = canvas.getBoundingClientRect(); return this.#leafAt(e.clientX - r.left, e.clientY - r.top); };
    const hall = (e: MouseEvent) => { const r = canvas.getBoundingClientRect(); return this.#hallAt(e.clientX - r.left, e.clientY - r.top); };
    canvas.addEventListener("pointermove", (e) => { const id = at(e); canvas.style.cursor = id === null && !(events.onEnter && hall(e)) ? "" : "pointer"; this.point(id, e.clientX, e.clientY); });
    canvas.addEventListener("pointerleave", () => this.point(null));
    canvas.addEventListener("click", (e) => { const id = at(e), into = hall(e); if (id !== null) events.onPick?.(id); else if (into) events.onEnter?.(into.home.part); });
  }
  size(width: number, height: number, scale: number): void {
    this.#width = width; this.#height = height; this.#scale = scale;
    this.canvas.width = Math.round(width * scale); this.canvas.height = Math.round(height * scale);
    this.#ask();
  }
  show(parts: Part[], leaves: Leaf[], look: Look, soil: Soil): void { this.#want = { parts, leaves, look, soil }; this.#ask(); }
  /** What comes next is another project: everybody is in place at once. */
  restart(): void { this.#fresh = true; }
  /** Lights one task everywhere it is: its leaf, its trail, its pieces and its ants. */
  point(id: number | null, x = 0, y = 0): void {
    if (id !== this.#over || id !== null) this.#events.onOver?.(id, x, y);
    if (id !== this.#over) { this.#over = id; this.loop.wake(); }
  }

  // ---------------------------------------------------------------- digging, only when the parts or the window are others
  #ask(): void {
    const want = this.#want;
    if (!want || !this.#width) return;
    const { parts, leaves, look, soil } = want, light = look.mode === "light", planHeight = this.#height - this.margin.bottom, most = Math.max(1, ...parts.map((p) => p.size));
    const lost = leaves.some((l) => !parts.some((p) => p.id === l.part) && l.state !== "queued" && l.state !== "called");
    // the place of what belongs nowhere is kept from the start, so that nobody moves when it is needed
    const rooms = [...parts.map((p, id) => ({ id, share: Math.round(lerp(0.66, 1, Math.sqrt(p.size / most)) * 100) / 100 })), { id: parts.length, share: lost ? 0.66 : 0 }];
    const key = JSON.stringify([this.#width, this.#height, this.#scale, planHeight, soil, light, rooms]);
    if (key === this.#key) return void (this.#dug && this.#live(true));
    this.#key = key;
    const before = this.#fresh ? undefined : this.#dug?.plan, half = parts.length <= 4 ? 118 : parts.length <= 8 ? 88 : 70;
    this.#helper.ask("nest", "nest", { rooms, planWidth: this.#width, planHeight, before, big: { half, wide: 1.36, below: this.#height - planHeight + 90, under: 27 }, width: this.#width, height: this.#height, scale: this.#scale, soil, light, states: {} }, ({ plan, picture }) => {
      if (key !== this.#key) return picture.close();
      const old = this.#dug, dir = plan.mouth < this.#width / 2 ? 1 : -1, far = FIRST + PITCH * LYING, same = old && old.dir === dir && old.plan.mouth === plan.mouth;
      this.colony.whole = clamp(plan.rooms[0].half * 0.0062, 0.4, 0.5);
      const halls = plan.rooms.map((room): Hall => {
        const part = parts[room.id]?.id ?? null, had = same && old.halls.find((h) => h.home.room.x === room.x && h.home.room.y === room.y && h.home.part === part);
        if (had) return had;
        return { home: { part, room, seed: room.seat, ways: waysOf(plan, room, this.margin.top, { dir, far }), garden: gardenSize(room.half, 0) }, path: outline(room), box: this.#box("part-name", room.x, room.y - room.tall - 7), below: this.#box("part-tasks", room.x, room.floor + 7), tends: null!, lights: { runs: 0, waits: 0, failed: 0 }, garden: null };
      });
      for (const hall of old?.halls ?? []) if (!halls.includes(hall)) { hall.box.remove(); hall.below.remove(); }
      old?.picture.close();
      this.#crumbs.clear();
      this.#dug = { plan, picture, halls, dir };
      this.#live(!!same && halls.some((h) => old.halls.includes(h)));
      this.#events.onTags?.(new Map(halls.map((h) => [h.home.part, [h.box, h.below]])));
    }, (message) => { this.#key = ""; this.#events.onFail?.(message); });
  }
  #box(name: string, x: number, y: number): HTMLElement {
    const box = document.createElement("div");
    box.className = name;
    box.style.left = `${x}px`;
    box.style.top = `${y}px`;
    this.#words.append(box);
    return box;
  }
  #live(seen: boolean): void {
    const { halls } = this.#dug!, { parts, leaves, look } = this.#want!;
    if (this.#fresh) seen = false;
    this.#fresh = false;
    this.colony.set(leaves, halls.map((h) => h.home), new Map(parts.map((p) => [p.id, p.delivered])), seen, look.motion === "normal");
    if (!seen || look.motion === "little") for (const hall of halls) hall.lights = this.#lightsOf(hall);
    this.#garden();
    this.loop.wake();
  }
  /** Paints again the gardens that grew. */
  #garden(): void {
    const { parts } = this.#want!;
    for (const hall of this.#dug!.halls) {
      const { home } = hall, part = parts.find((p) => p.id === home.part), shown = this.colony.shown(home.part), recent = Math.max(0, (part?.recent ?? 0) - ((part?.delivered ?? 0) - shown)), key = [shown, recent, this.#scale].join();
      if (hall.garden?.key === key) continue;
      home.garden = gardenSize(home.room.half, shown);
      hall.garden = { key, image: paintGarden(home.garden, shown, recent, home.seed, this.#scale) };
      const back = new Path(backOf(home.garden, home.seed)), L = back.length, at = hall.tends?.walker.at;
      hall.tends = { path: back, walker: new Walker({ from: L * 0.12, to: L * 0.88, size: 0.24, speed: 7, seed: home.seed * 5 + 2, way: home.seed % 2 ? 1 : -1 }) };
      if (at) hall.tends.walker.at = clamp(at, L * 0.12, L * 0.88);
    }
  }
  #lightsOf({ home }: Hall): Hall["lights"] {
    const states = [...this.colony.jobs.values()].filter((j) => j.home === home && !j.laid).map((j) => j.leaf.state);
    return { runs: +states.some((s) => s === "runs" || s === "done"), waits: +states.includes("waits"), failed: +states.includes("failed") };
  }

  // ---------------------------------------------------------------- what lies where
  #place(job: Job): { x: number; y: number } { const { plan, dir } = this.#dug!, x = plan.mouth + dir * job.at; return { x, y: surface(plan, x) }; }
  #heap(job: Job): { x: number; y: number } { const { room, ways } = job.home; return { x: room.x + SPOTS[job.spot % SPOTS.length] * room.half * ways.ground.side, y: room.floor - 1 }; }
  #hallAt(x: number, y: number): Hall | undefined { return this.#dug?.halls.find(({ home: { room: r } }) => Math.abs(x - r.x) < r.half && y > r.y - r.tall && y < r.floor + 6); }
  /** Where the chamber of a part is, for who goes closer to it. */
  where(part: string | null): Room | undefined { return this.#dug?.halls.find((h) => h.home.part === part)?.home.room; }
  /** Whose leaf, pieces or ant is there. */
  #leafAt(x: number, y: number): number | null {
    if (!this.#dug) return null;
    let best: number | null = null, least = 1;
    const near = (id: number, X: number, Y: number, reach: number) => { const d = Math.hypot(X - x, Y - y) / reach; if (d < least) { least = d; best = id; } };
    for (const ant of this.colony.ants) if (ant.job) { const s = ant.stand; near(ant.job.leaf.id, s.x + Math.sin(s.angle) * ant.reach * 0.4, s.y - Math.cos(s.angle) * ant.reach * 0.4, Math.max(13, ant.reach * 0.8)); }
    for (const job of this.colony.jobs.values()) {
      if (job.left > 0.03) { const p = this.#place(job); near(job.leaf.id, p.x, p.y - 13, 26); }
      if (job.pile || job.leaf.state === "waits" || job.leaf.state === "failed") { const p = this.#heap(job); near(job.leaf.id, p.x, p.y - 9, 22); }
    }
    return best;
  }

  // ---------------------------------------------------------------- one frame
  paint(dt: number): void {
    const dug = this.#dug, want = this.#want, c = this.#c, k = this.#scale;
    if (!dug || !want) return;
    const { picture, halls } = dug, { look, soil } = want, light = look.mode === "light", moves = look.motion === "normal", cave = caveOf(soil), T = tones(look.mode);
    if (moves) {
      this.#t += dt;
      const shown = this.colony.glows.length;
      this.colony.step(dt);
      if (this.colony.glows.length > shown) this.#garden();
      for (const hall of halls) {
        hall.tends.walker.step(dt, this.#t);
        const to = this.#lightsOf(hall);
        for (const key of ["runs", "waits", "failed"] as const) hall.lights[key] += (to[key] - hall.lights[key]) * nearing(dt, 2.4);
      }
    }
    const t = this.#t, ants = this.colony.ants.map((ant) => ({ ant, stand: ant.stand })), jobs = [...this.colony.jobs.values()];
    c.setTransform(1, 0, 0, 1, 0, 0);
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
      if (part === this.ring) { c.strokeStyle = `rgb(${INSIDE.line})`; c.lineWidth = 3; c.stroke(path); }
      if (part === null) { c.setLineDash([7, 7]); c.strokeStyle = `rgba(${INSIDE.line},.9)`; c.lineWidth = 2; c.stroke(path); c.setLineDash([]); }
    }
    for (const { ant, stand } of ants) if (!ant.inRoom && !ant.onGround) this.#ant(ant, stand, cave, light);
    for (const hall of halls) this.#hall(hall, ants, jobs, cave, light);
    this.#outside(jobs, light, T.plate);
    for (const { ant, stand } of ants) if (ant.onGround) this.#ant(ant, stand, cave, light);
  }
  /** What the ants of a task drop on their way: from its leaf to its chamber, in its green. */
  #trail(job: Job, light: boolean): void {
    const c = this.#c, road = job.home.ways.ground, from = road.onGround(job.at - 34), key = [job.leaf.id, job.home.part].join(), over = this.#over === job.leaf.id;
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
  #hall({ home, garden, tends }: Hall, ants: { ant: Ant; stand: Stand }[], jobs: Job[], cave: string, light: boolean): void {
    const c = this.#c, k = this.#scale, { room } = home, t = this.#t, mine = jobs.filter((j) => j.home === home), here = ants.filter(({ ant }) => ant.home === home && ant.inRoom && ant.job);
    for (const { ant, stand } of here) if (!ant.inFront) this.#ant(ant, stand, cave, light);
    if (home.part !== null && garden) {
      const { image } = garden, foot = room.floor - 0.5;
      c.drawImage(image, room.x - image.width / k / 2, foot + 8 - image.height / k, image.width / k, image.height / k);
      for (const { home: h, n, age } of this.colony.glows) if (h === home) {
        const [x, y] = grainAt(home.garden, home.seed, n), glow = soft(age, 0, 0.3) * (1 - soft(age, 0.8, GLOWS));
        shine(c, this.#lamp, room.x + x, foot + y, 16 + 26 * glow, glow, light);
        drawGrain(c, room.x + x, foot + y, 1, glow);
      }
      const { walker: w, path } = tends, [x, y, angle] = path.at(w.at, 5);
      drawAntSide(c, { caste: "gardener", coat: coatOf(null), x: room.x + x, y: foot + y, angle, size: 0.27, phase: w.phase, still: w.still, bow: w.still * 0.9, dir: Math.abs(w.dir) < 0.12 ? 0.12 : w.dir, t, seed: home.seed + 1, line: 0.8 }, cave);
    }
    for (const job of mine) {
      const { x, y } = this.#heap(job), { state } = job.leaf, over = this.#over === job.leaf.id, marks = state === "waits" || state === "failed";
      if (job.pile < 0.02 && !marks) continue;
      if (state === "runs" || state === "done" || over) shine(c, this.#lamp, x, y - 8, over ? 40 : 30, over ? 1 : 0.7, light);
      if (state === "waits") shine(c, this.#call, x, y - 8, 46, 1, light);
      drawPile(c, x, y, 1, Math.max(job.pile, marks ? 0.15 : 0), job.chewed, greenOf(job.leaf.id, false), state === "failed" ? 0.6 : 1);
    }
    for (const { ant, stand } of here) if (ant.inFront) this.#ant(ant, stand, cave, light);
    for (const job of mine) {
      const { state } = job.leaf;
      if (state !== "waits" && state !== "failed") continue;
      const { x, y } = this.#heap(job), T = tones("dark"), Y = y - 45, color = state === "waits" ? T.need : T.failed;
      c.fillStyle = state === "waits" ? color : T.plate; c.strokeStyle = state === "waits" ? T.plate : color; c.lineWidth = 1.4;
      c.beginPath(); c.arc(x, Y, 10.5, 0, 7); c.fill(); c.stroke();
      drawSign(c, state === "waits" ? "bell" : "alert", x - 7, Y - 7, 14, state === "waits" ? T.onNeed : color);
    }
  }
  /** The leaves on the ground, in their order. */
  #outside(jobs: Job[], light: boolean, back: string): void {
    const c = this.#c, { dir } = this.#dug!, first = jobs.filter((j) => j.leaf.state === "queued").sort((a, b) => a.at - b.at)[0];
    for (const job of jobs) {
      if (job.left < 0.03) continue;
      const { x, y } = this.#place(job), { state } = job.leaf, over = this.#over === job.leaf.id, fall = job.falls * job.falls, size = lerp(0.66, 0.94, job.lit);
      const lit = Math.max(job.lit, over ? 0.8 : 0, job === first ? 0.45 : 0);
      if (state === "waits" || state === "failed") shine(c, this.#call, x, y - 12, 40, 0.8, light);
      else if (job.lit > 0.02 || over) shine(c, this.#lamp, x, y - 12, 44, Math.max(job.lit * (state === "called" ? 0.6 + 0.4 * Math.sin(this.#t * 4) : 0.75), over ? 1 : 0), light);
      drawLeaf(c, { x: x + dir * 24 * size + Math.sin(job.falls * 9) * 16 * job.falls, y: y - 2 - fall * 120, dir: dir > 0 ? -1 : 1, size, left: job.left, green: greenOf(job.leaf.id, light), lit, turn: Math.sin(job.falls * 9) * 0.7 * job.falls, back });
    }
  }
  #ant(ant: Ant, { x, y, angle, roll }: Stand, cave: string, light: boolean): void {
    const c = this.#c, { size, reach, duty, job } = ant, over = job && this.#over === job.leaf.id, up = reach * 0.45, moves = this.#want!.look.motion === "normal", place = c.getTransform();
    if (over) shine(c, this.#lamp, x + Math.sin(angle) * up, y - Math.cos(angle) * up, reach * 2.6, 0.9, light);
    c.translate(x, y); c.rotate(angle); c.scale(1, Math.max(0.3, Math.abs(roll)));
    const yaw = roll < 0 ? Math.PI - ant.yaw : ant.yaw, green = job ? greenOf(job.leaf.id, light && ant.onGround) : undefined;
    drawAntSide(c, { caste: casteOf(duty), coat: coatOf(ant.ai), x: 0, y: 0, size, phase: ant.phase, still: ant.still, bow: ant.bow, dir: Math.cos(yaw) < 0 ? -1 : 1, yaw: moves ? yaw : undefined, t: this.#t * (duty === "caller" ? 1.5 : 1), seed: ant.seed, load: ant.load, leaf: green, line: 1 }, cave);
    c.setTransform(place);
  }
}
