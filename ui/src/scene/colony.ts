/** The life of the leaves in a nest seen by its parts: who takes each one, cuts it, brings it in, works it and lays its grain.
 * Every ant of an AI comes up from the deep, under the window, and goes back there; one lookout lives at the mouth. So nobody
 * appears or disappears in sight, in a chamber least of all. No drawing, and no clock of its own. */
import { SIZES } from "./antSide.ts";
import { chance, clamp, lerp, nearing, soft } from "./math.ts";
import type { gardenSize } from "./garden.ts";
import type { Room } from "./nestPlaces.ts";
import type { Road, Stand, Ways } from "./road.ts";
import type { Body, Leaf } from "./types.ts";
import { Goer, INWARD, OUTWARD } from "./walk.ts";

/** A chamber with its garden, and the ways that lead there. */
export type Home = { part: string | null; room: Room; ways: Ways; garden: ReturnType<typeof gardenSize>; seed: number };
/** "caller" is the soldier that calls the person; the lookout has no task. */
export type Duty = NonNullable<Body> | "caller" | "lookout";
export const casteOf = (duty: Duty): NonNullable<Body> => (duty === "caller" ? "soldier" : duty === "lookout" ? "scout" : duty);

/** On the ground, from the mouth: the lookout, then the leaves in their order. */
export const POST = 44, FIRST = 114, PITCH = 58;
/** Where the piles lie in a chamber, in halves of its width: by the door, on the other side, and then nearer. */
export const SPOTS = [-0.68, 0.66, -0.42, 0.42];
const CLIMBS = 215, WORKS = 165, SLOW = 40, GREETS = 1.1;
/** The most a carrier cuts at once, of the whole leaf. */
const BITE = 0.34;
/** From the feet to what the jaws hold. */
const JAWS = 46;

const DUTIES: Duty[] = ["scout", "carrier", "gardener", "soldier", "caller"];

type Errand = { to: number; pace: number; rest: number; bow: number; done?: () => void };

export class Job {
  leaf: Leaf;
  home: Home;
  spot = 0;
  /** What is seen now, and follows what the leaf says: the place on the ground, how much still lies there, how much is in the
   * chamber, how far it was worked. `falls`: 1 is still in the air. */
  at: number;
  left: number;
  pile = 0;
  chewed = 0;
  falls = 1;
  /** 0 to 1: how much its light shows. */
  lit = 0;
  /** It lies in the garden, and nothing more is to do. */
  laid = false;
  crew: number;
  /** Who takes the pieces out again, when it stopped. */
  hauler: Ant | null = null;
  constructor(leaf: Leaf, home: Home, at: number, crew: number) { this.leaf = leaf; this.home = home; this.at = at; this.left = 1; this.crew = crew; }
  get builds(): boolean { const { state, work } = this.leaf; return state === "runs" && (work === null || work === "carrier"); }
  /** It stopped, or was refused: what was brought in goes back out. */
  get returns(): boolean { return this.leaf.state === "queued"; }
  /** Somebody of its own has come to the leaf. */
  met = false;
  /** Something of it still lies outside, though the building is over: it is brought in, for nothing appears in a chamber. */
  get leftover(): boolean { return this.left > 0 && !this.builds && this.leaf.work !== "scout" && (this.leaf.state === "runs" || this.leaf.state === "done"); }
  /** Whether an ant of this kind has something to do. The carriers come up while the scout looks, and wait under the mouth. */
  needs(duty: Duty): boolean {
    const { state, work } = this.leaf, runs = state === "runs";
    if (this.laid) return false;
    if (duty === "scout") return state === "called" || (runs && work === "scout");
    if (duty === "carrier") return this.builds || (runs && work === "scout") || this.leftover;
    if (duty === "gardener") return state === "done" || (runs && (work === "gardener" || work === "soldier" || (this.builds && this.leaf.cut > 0.75))); // comes with the last pieces, and stays by them till they are let in
    return duty === "soldier" ? runs && work === "soldier" : duty === "caller" && state === "waits";
  }
}

export class Ant extends Goer {
  readonly duty: Duty;
  readonly job: Job | null;
  readonly home: Home;
  readonly seed: number;
  readonly index: number;
  readonly ai: string | null;
  way: keyof Ways;
  /** What it holds: a cut piece, or the worked ball. */
  load = 0;
  /** It goes back to the deep. `gone`: it is there. */
  retires = false;
  gone = false;
  greets = 0;
  met = new Set<Ant>();
  #colony: Colony;
  #whole: number;
  #wait: number;
  #errand: Errand | null = null;
  #rested = 0;
  #next: () => number;
  constructor(colony: Colony, duty: Duty, job: Job | null, home: Home, index: number, wait: number) {
    super();
    this.duty = duty; this.job = job; this.home = home; this.index = index;
    this.ai = job?.leaf.ai ?? null; // for its whole life: nobody changes color on the way
    this.#colony = colony; this.#whole = colony.whole; this.#wait = wait;
    this.seed = (job ? job.leaf.id * 5 : 2) + index * 3 + 1;
    this.#next = chance(this.seed * 17 + 3);
    // who has its place in the chamber goes straight up to it, the others by the mouth
    this.way = duty === "scout" || duty === "carrier" || duty === "lookout" ? "deep" : "under";
    if (this.way === "deep") { this.d = this.road.length; this.yaw = OUTWARD; }
  }
  get road(): Road { return this.home.ways[this.way]; }
  get own(): number { return SIZES[casteOf(this.duty)]; }
  /** Of an ant of size 1, before SIZES. */
  get size(): number { return this.road.size(this.d, this.#whole * this.own) / this.own; }
  get reach(): number { return 50 * this.size * this.own; }
  get stand(): Stand { return this.road.at(this.d, this.lane, this.reach * 0.6); }
  get onGround(): boolean { return this.way !== "under" && this.d < this.road.onGround(20); }
  /** At its place in the chamber, or at the door of it. */
  get arrived(): boolean { return this.duty === "soldier" ? this.way === "under" && this.d >= this.road.door[0] - 2 : this.inRoom; }
  /** In its chamber, past the door. */
  get inRoom(): boolean { return this.way !== "deep" && this.d > this.road.door[1] + 6; }
  /** At its own pile, where the garden does not hide it. */
  get inFront(): boolean { return this.inRoom && this.job !== null && !this.retires && Math.abs(this.d - this.#pile()) < 6 + this.#arm * 1.3; }
  /** From its feet to its jaws, in the chamber. */
  get #arm(): number { return JAWS * this.#whole * this.own; }

  /** Goes on from the same place by another way, if that way passes there. */
  #onto(way: keyof Ways): boolean {
    if (way === this.way) return true;
    const from = this.road.at(this.d, 1, 8), road = this.home.ways[way];
    const d = way !== "under" && this.way !== "under" ? this.d : road.nearest(from.x, from.y), to = road.at(d, 1, 8);
    if (Math.hypot(to.x - from.x, to.y - from.y) > 3) return false;
    const turned = Math.cos(from.angle - to.angle) * from.roll * to.roll < 0;
    this.way = way; this.d = d;
    if (turned) this.yaw = Math.PI - this.yaw;
    return true;
  }
  /** A place to rest under the mouth, not where the way goes over to the other wall. */
  #throat(deep: number): number { let d = this.road.onGround(-deep); while (d < this.road.length && Math.abs(this.road.at(d, 1, 8).roll) < 0.95) d += 6; return d; }
  /** The place of its pile, and where it stands to work there: on the side of the garden, or where it comes from. */
  #pile(): number { return this.road.onFloor(SPOTS[this.job!.spot % SPOTS.length] * this.home.room.half * this.home.ways.ground.side); }
  #beside(): number { const pile = this.#pile(), middle = this.road.onFloor(0); return pile + Math.sign(middle - pile) * this.#arm * (this.duty === "caller" ? 1.3 : 1); }
  /** At the edge of a leaf, a little apart from the others there. */
  #atLeaf(job: Job): number { return this.road.onGround(job.at - 30 + (1 - job.left) * 40 - 26 * this.size - this.index * 22); }

  #homeward(): Errand {
    const gone = () => { this.gone = true; };
    if (this.way === "ground" && !this.#onto("deep") && !this.#onto("under")) return { to: this.road.onFloor(0), pace: CLIMBS, rest: 0, bow: 0 };
    return { to: this.way === "deep" ? this.road.length : 0, pace: CLIMBS, rest: 0, bow: 0, done: gone };
  }
  #plan(): Errand {
    const { job, duty, home } = this, next = this.#next;
    if (duty === "lookout") {
      const called = this.#colony.called(), leaf = called && this.road.onGround(called.at - 30 + next() * 34);
      // out of the way of who works: past the last leaf
      if (!leaf && this.#colony.busy) return { to: this.road.onGround(this.#colony.last + 34 + next() * 20), pace: 70, rest: 2.5 + next() * 4, bow: next() < 0.6 ? 0.9 : -0.3 };
      return leaf ? { to: leaf, pace: 96, rest: 0.8 + next() * 0.8, bow: 1 } : { to: next() < 0.45 ? this.#throat(56) : this.road.onGround(POST - 8 + next() * 16), pace: 60, rest: 2.5 + next() * 4, bow: next() < 0.6 ? 0.9 : -0.3 };
    }
    if (!job) return this.#homeward();
    if (this.retires && !(this.load && duty === "carrier")) {
      // it stopped before its end: one of them takes the pieces out again
      if (duty !== "carrier" || !job.returns || !job.pile || (job.hauler && job.hauler !== this) || (this.way === "deep" && !this.#onto("ground"))) return this.#homeward();
      job.hauler = this;
      return { to: this.#pile() - this.#arm, pace: CLIMBS, rest: 0.8, bow: 0.7, done: () => { this.load = LEAF; this.#taken = job.pile; job.pile = 0; } };
    }
    if (duty === "scout") return { to: this.road.onGround(job.at - 30 + next() * 44), pace: this.#errand ? 48 : CLIMBS, rest: 1.1 + next() * 1.2, bow: 1 };
    if (duty === "carrier") {
      if (this.way === "under") this.#onto("ground");
      if (job.leaf.work === "scout" && !job.returns && !this.load) return { to: this.#throat(56 + this.index * 62), pace: CLIMBS, rest: 1.5 + next() * 2, bow: 0.4 };
      if (!this.load || job.returns) return { to: this.#atLeaf(job), pace: this.way === "deep" ? CLIMBS : WORKS, rest: 1.3 + this.index * 0.7, bow: 0.5, done: () => (job.returns ? this.#giveBack(job) : this.#bite(job)) };
      if (this.way === "deep") this.#onto("ground");
      return { to: this.#pile() - this.#arm, pace: WORKS, rest: 1, bow: 0.7, done: () => { this.load = 0; job.pile = Math.min(1, job.pile + this.#taken); this.#taken = 0; } };
    }
    if (duty === "soldier") { const { door } = this.road, out = this.#errand?.to === door[1]; return { to: door[+!out] , pace: this.#errand ? SLOW : CLIMBS, rest: out ? 8 + next() * 6 : 1 + next() * 2, bow: 0 }; }
    if (duty === "caller") return { to: this.#beside(), pace: CLIMBS, rest: Infinity, bow: -0.4 };
    if (job.leaf.state !== "done") return { to: this.#beside() + (next() - 0.5) * 7, pace: this.#errand ? SLOW : CLIMBS, rest: 3 + next() * 4, bow: 1.3 };
    // let in: it takes the ball to the garden, and there it is a grain
    if (!this.load) return { to: this.#beside(), pace: CLIMBS, rest: 0.9, bow: 1.2, done: () => { if (job.pile > 0.97) { this.load = 1.3; job.pile = 0; } } };
    const middle = this.road.onFloor(0), side = Math.sign(this.#pile() - middle);
    return { to: middle + side * (home.garden.half * 0.92 + this.#arm * 0.6), pace: SLOW * 1.6, rest: 0.8, bow: 0.8, done: () => { this.load = 0; job.laid = true; this.#colony.lay(job); } };
  }
  #taken = 0;
  /** What is cut is what comes in. Cutting goes with what is told of the work; ahead of it, only crumbs are taken. */
  #bite(job: Job): void {
    if (!job.builds && !job.leftover) return;
    this.#taken = job.builds ? Math.min(job.left * 0.6, clamp(job.left - (1 - job.leaf.cut), 0.004, BITE)) : Math.min(job.left, Math.max(BITE, job.left / 2));
    job.left -= this.#taken;
    if (job.left < 0.02 && !job.builds) { this.#taken += job.left; job.left = 0; }
    this.load = LEAF;
  }
  #giveBack(job: Job): void { if (this.load) job.left = Math.min(1, job.left + this.#taken); this.load = 0; this.#taken = 0; }

  /** Another state of its task: does it still have something to do? */
  look(): void {
    const { job } = this;
    if (!job || this.gone) return;
    const wanted = job.needs(this.duty);
    if (wanted === !this.retires) return;
    this.retires = !wanted;
    this.#errand = null; this.#rested = 0;
  }
  /** Comes only to take the pieces out again. */
  fetch(): void { this.retires = true; this.way = "under"; this.d = 0; this.yaw = INWARD; this.job!.hauler = this; }
  /** Something else is to be done now. */
  again(): void { if (!this.retires) { this.#errand = null; this.#rested = 0; } }

  step(dt: number): void {
    if (this.#wait > 0) { this.#wait -= dt; if (this.retires) this.gone = true; return; }
    const errand = (this.#errand ??= this.#plan()), out = this.yaw > Math.PI / 2;
    this.keep(this.duty === "soldier" && !this.retires || !out || this.road.tunnel(this.d) < 0.3 ? 1 : -1, dt);
    if (this.greets > 0) { this.greets -= dt; this.hold(dt); return; }
    if (!this.go(errand.to, errand.pace * Math.max(1, 1 / Math.sqrt(this.own)), this.size, this.own, dt)) { this.#rested = 0; return; }
    const before = this.#rested, r = (this.#rested += dt);
    if (this.duty === "gardener" || this.duty === "caller") if (!this.turn((this.load ? this.road.onFloor(0) : this.#pile()) > this.d ? INWARD : OUTWARD, this.own, dt)) { this.#rested = before; return; }
    this.bow = errand.bow * soft(r, 0, 0.5) * soft(errand.rest - r, 0, 0.5);
    // what is done with the jaws is done at the lowest of the bow
    if (before <= errand.rest * 0.6 && r > errand.rest * 0.6) { errand.done?.(); errand.done = undefined; }
    if (r < errand.rest) return;
    errand.done?.();
    this.#rested = this.bow = 0;
    if (!this.gone) this.#errand = this.#plan();
  }
  /** At work at once. */
  settle(moves: boolean): void {
    const { job, duty } = this, share = (this.seed * 0.618) % 1;
    this.#wait = 0;
    this.lane = 1;
    if (duty === "carrier" && job) {
      this.#onto("ground"); this.way = "ground";
      const waits = job.leaf.work === "scout", leaf = this.#atLeafFor(job), pile = this.#pile() - 40, u = (this.index / Math.max(1, job.crew) + 0.35) % 1;
      this.load = !moves || u < 0.5 ? LEAF : 0;
      this.d = lerp(leaf, pile, moves ? (u < 0.5 ? u * 2 : 2 - u * 2) : 0.3 + (0.5 * (this.index + 1)) / (job.crew + 1));
      this.yaw = this.load ? INWARD : OUTWARD;
      this.lane = this.load ? 1 : -1;
      if (waits) { this.load = 0; this.lane = 1; this.way = "deep"; this.d = this.#throat(56 + this.index * 62); this.yaw = OUTWARD; }
    } else {
      this.#errand = this.#plan();
      this.d = duty === "soldier" ? this.road.door[0] : this.#errand.to;
      this.yaw = duty === "soldier" || duty === "scout" || duty === "lookout" ? OUTWARD : this.#pile() > this.d ? INWARD : OUTWARD;
      this.d = duty === "caller" || duty === "gardener" ? this.#beside() : this.d;
      if (duty !== "soldier" && duty !== "caller") this.#errand = { ...this.#errand, to: this.d };
      if (duty === "soldier") this.#errand = null;
    }
    this.phase = share;
    this.still = moves && duty === "carrier" ? 0 : 1;
    this.bow = duty === "caller" ? -0.4 : duty === "gardener" ? 1.1 : duty === "scout" ? 0.8 : 0;
  }
  #atLeafFor(job: Job): number { return this.home.ways.ground.onGround(job.at - 40); }
}
/** How large what a carrier holds is. */
export const LEAF = 0.66;

export class Colony {
  jobs = new Map<number, Job>();
  ants: Ant[] = [];
  /** Grains laid while the person looks: how many of each part are still on their way, and the ones that glow. */
  glows: { home: Home; n: number; age: number }[] = [];
  /** The size of everybody, before SIZES. */
  whole = 0.55;
  #homes = new Map<string | null, Home>();
  #delivered = new Map<string | null, number>();
  #moves = true;
  #called: Job | null = null;

  /** `delivered`: of each part, with the ones that were just let in. `seen`: the person looks, so what changes is played. */
  set(leaves: Leaf[], homes: Home[], delivered: Map<string | null, number>, seen: boolean, moves: boolean): void {
    this.#homes = new Map(homes.map((home) => [home.part, home]));
    this.#delivered = delivered;
    this.#moves = moves;
    const play = seen && moves, old = play ? this.jobs : new Map<number, Job>(), at = this.#order(leaves), running = leaves.filter((l) => l.state === "runs").length;
    if (!play) { this.ants = []; this.glows = []; }
    this.jobs = new Map();
    for (const leaf of leaves) {
      const home = this.#homes.get(leaf.part) ?? this.#homes.get(null);
      if (!home || (!play && leaf.state === "done")) continue;
      const had = old.get(leaf.id), job = had && had.home.part === home.part ? had : new Job(leaf, home, at.get(leaf.id) ?? FIRST, running <= 2 ? 3 : running <= 5 ? 2 : 1);
      if (job !== had) { const taken = [...this.jobs.values(), ...old.values()].filter((o) => o.home.part === home.part && (o.pile || o.leaf.state !== "queued")).map((o) => o.spot); while (taken.includes(job.spot)) job.spot++; }
      const was = job.leaf;
      job.leaf = leaf;
      if (leaf.state !== was.state || leaf.work !== was.work) for (const ant of this.ants) if (ant.job === job) ant.again();
      this.jobs.set(leaf.id, job);
      if (!play) this.#settle(job, at.get(leaf.id) ?? FIRST);
    }
    // a task that is told no more is let go when its last ant is home
    for (const [id, job] of old) if (!this.jobs.has(id) && this.ants.some((a) => a.job === job)) { this.jobs.set(id, job); if (!job.laid) job.leaf = { ...job.leaf, state: "done" }; }
    this.#staff(!play);
  }
  /** Whose leaf the lookout should see to: the person clicked, and nobody of its own has come yet. */
  called(): Job | null { return [...this.jobs.values()].find((j) => !j.met && j.needs("scout")) ?? null; }
  get busy(): boolean { return this.ants.some((a) => a.job); }
  /** Where the last leaf lies. */
  get last(): number { return Math.max(FIRST - PITCH, ...[...this.jobs.values()].filter((j) => j.left > 0.03).map((j) => j.at)); }
  lay(job: Job): void { this.glows.push({ home: job.home, n: this.shown(job.home.part) - 1, age: 0 }); }
  /** The grains to be seen in a garden: not yet the ones on their way. */
  shown(part: string | null): number { return Math.max(0, (this.#delivered.get(part) ?? 0) - [...this.jobs.values()].filter((j) => j.leaf.state === "done" && !j.laid && j.home.part === part).length); }

  /** Leaves on the ground in their order: at work first, as they are told. */
  #order(leaves: Leaf[]): Map<number, number> {
    const lies = leaves.filter((l) => { const job = this.jobs.get(l.id); return l.state === "queued" || l.state === "called" || (l.state !== "done" && (job ? job.left > 0.03 : l.cut < 1)); });
    return new Map([...lies.filter((l) => l.state !== "queued"), ...lies.filter((l) => l.state === "queued")].map((l, i) => [l.id, FIRST + i * PITCH]));
  }
  #settle(job: Job, at: number): void {
    const { state, work, cut } = job.leaf, on = state !== "queued" && state !== "called";
    const built = state === "runs" && (work === "gardener" || work === "soldier");
    Object.assign(job, { at, met: on, falls: 0, left: built ? 0 : on ? 1 - cut : 1, pile: built ? 1 : on ? cut : 0, chewed: work === "soldier" ? 1 : work === "gardener" ? 0.5 : 0, lit: +(state !== "queued") });
  }
  /** Sends for who is missing, and home who has no more to do. */
  #staff(settle: boolean): void {
    const any = this.#homes.values().next().value;
    for (const ant of this.ants) ant.look();
    if (any && !this.ants.some((a) => a.duty === "lookout")) { const lookout = new Ant(this, "lookout", null, any, 0, 0); lookout.settle(this.#moves); this.ants.push(lookout); }
    for (const job of this.jobs.values()) {
      // stopped with pieces inside: one comes for them
      if (job.returns && job.pile > 0 && !job.hauler) { const ant = new Ant(this, "carrier", job, job.home, 0, 0); this.ants.push(ant); ant.fetch(); }
      for (const duty of DUTIES) if (job.needs(duty)) {
        const count = duty === "carrier" ? job.crew : 1;
        for (let have = this.ants.filter((a) => a.job === job && a.duty === duty && !a.retires).length; have < count; have++) {
          const ant = new Ant(this, duty, job, job.home, have, have * 1.6);
          if (settle) ant.settle(this.#moves);
          this.ants.push(ant);
        }
      }
    }
  }

  step(dt: number): void {
    const called = this.called();
    if (called !== this.#called) { this.#called = called; for (const ant of this.ants) if (ant.duty === "lookout") ant.again(); }
    const at = this.#order([...this.jobs.values()].map((j) => j.leaf));
    for (const [id, job] of this.jobs) {
      const { state, work } = job.leaf, to = at.get(id);
      job.falls = Math.max(0, job.falls - dt / 1.6);
      if (to !== undefined) job.at += (to - job.at) * nearing(dt, 1.8);
      job.lit += (+(state !== "queued") - job.lit) * nearing(dt, 3);
      if (state === "runs" && work === "gardener") job.chewed += (0.92 - job.chewed) * nearing(dt, 0.22);
      if ((state === "runs" && work === "soldier") || state === "done") job.chewed += (1 - job.chewed) * nearing(dt, 1.5);
      if (state === "queued" && !job.pile) {
        job.chewed = 0; job.hauler = null; job.met = false;
        if (!this.ants.some((a) => a.job === job && a.load)) job.left += (1 - job.left) * nearing(dt, 1);
      }
    }
    this.#meet();
    for (const ant of this.ants) { ant.look(); if (ant.job && ant.duty !== "lookout" && ant.onGround) ant.job.met = true; ant.step(dt); }
    this.ants = this.ants.filter((a) => !a.gone);
    for (const [id, job] of this.jobs) if (job.laid && !this.ants.some((a) => a.job === job)) this.jobs.delete(id);
    for (const glow of this.glows) glow.age += dt;
    this.glows = this.glows.filter(({ age }) => age < GLOWS);
  }
  /** Who has seen the leaf tells the one who comes for it: both stop, feelers together. */
  #meet(): void {
    const tells = this.ants.filter((a) => (a.duty === "scout" && a.retires) || a.duty === "lookout");
    for (const a of tells) for (const b of this.ants) {
      if (b.met.has(a) || b === a || b.retires || !(a.duty === "lookout" ? b.duty === "scout" || (b.duty === "carrier" && b.index === 0) : b.duty === "carrier" && b.job === a.job && b.index === 0)) continue;
      const p = a.stand, q = b.stand;
      // not while one of them goes over to the other wall: it would stand there on edge
      if (Math.abs(p.roll) < 0.9 || Math.abs(q.roll) < 0.9 || Math.hypot(p.x - q.x, p.y - q.y) > (a.reach + b.reach) * 1.15) continue;
      b.met.add(a);
      a.greets = b.greets = GREETS;
    }
  }
}
/** Seconds. */
export const GLOWS = 3;
