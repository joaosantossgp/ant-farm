/** The life of the leaves in a nest seen by its parts: who takes each one, cuts it, brings it in, works it and lays its grain.
 * Every ant of an AI comes up from the deep, under the window, and goes back there; one lookout lives at the mouth, and a small one on each
 * garden. So nobody appears or disappears in sight, in a chamber least of all. No drawing, and no clock of its own. */
import { long, onMound, sub, type V3 } from "./cave.ts";
import { grainAt } from "./garden.ts";
import { clamp, lerp, nearing, soft } from "./math.ts";
import type { NestPlan, Room } from "./nestPlaces.ts";
import { sizeAt } from "./nestTree.ts";
import type { Bed, Road, Ways } from "./road.ts";
import type { Body, Leaf } from "./types.ts";
import { apart, INWARD, OUTWARD, SIZE, Walker } from "./walk.ts";

/** A chamber with its garden, and the ways that lead there. */
export type Home = { part: string | null; room: Room; ways: Ways; bed: Bed; seed: number };
/** "caller" is the soldier that calls the person; the lookout and who tends a garden have no task. */
type Duty = NonNullable<Body> | "caller" | "lookout" | "tender";
const casteOf = (duty: Duty): NonNullable<Body> => (duty === "caller" ? "soldier" : duty === "lookout" ? "scout" : duty === "tender" ? "gardener" : duty);

/** On the ground, from the mouth: the lookout, then the leaves in their order. `PITCH`: between two of them, when there is room. */
export const POST = 44, FIRST = 114, PITCH = 58;
/** Where the piles lie in a chamber, in halves of its width: by the door, on the other side, and then nearer.
 * shortcut: a seventh lies where the first does; give each its share of the floor when a chamber has more than six. */
export const SPOTS = [-0.68, 0.66, -0.42, 0.42, -0.16, 0.16];
/** Units of its body in a second: who comes because it is called, and who works. */
const CLIMBS = 205, WORKS = 165;
/** Of the whole leaf: the most a carrier cuts at once. */
const BITE = 0.34;
/** From the feet to what the jaws hold. */
const JAWS = 42;

/** Seconds. The answer to a click and the reading of the records come by two ways, so one may be behind the other. A task that nobody tells any
 * more may be told again, let in or asking: what it has in its chamber stays for as long. */
const BEHIND = 4, STAYS = 60;

const DUTIES: Duty[] = ["scout", "carrier", "gardener", "soldier", "caller"];

type Spot = { d: number; v: number };
/** `near`: how far from it, in units of its body, it is there. `turned`: the way it looks while it rests. */
type Errand = Spot & { near: number; pace: number; rest: number; bow: number; turned?: number; done?: () => void };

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
  /** Another on the same side of its chamber calls for the same thing: one is enough, and the words say how many they are. */
  quiet = false;
  /** Who takes the pieces out again, when it stopped. */
  hauler: Ant | null = null;
  /** The same task in another part. What is in this chamber goes back out first. */
  next: Leaf | null = null;
  /** Seconds since it was called, once it is not any more, and since it was told; 0 while it is. */
  behind = 0;
  untold = 0;
  constructor(leaf: Leaf, home: Home, at: number, crew: number) { this.leaf = leaf; this.home = home; this.at = at; this.left = 1; this.crew = crew; }
  get builds(): boolean { const { state, work, cut } = this.leaf; return state === "runs" && (work === null || work === "carrier") && cut < 1; }
  /** The person clicked, and nobody took it yet. */
  get called(): boolean { return this.leaf.state === "called" || (this.leaf.state === "queued" && this.behind > 0); }
  /** It stopped, was refused, or belongs to another part: what was brought in goes back out. */
  get returns(): boolean { return this.leaf.state === "queued"; }
  /** Somebody of its own has come to the leaf. */
  met = false;
  /** Something of it still lies outside, though the building is over: it is brought in, for nothing appears in a chamber. */
  get leftover(): boolean { return this.left > 0 && !this.untold && !this.builds && this.leaf.work !== "scout" && (this.leaf.state === "runs" || this.leaf.state === "done"); }
  /** Whether an ant of this kind has something to do. The carriers come up while the scout looks, and wait in the chamber. */
  needs(duty: Duty): boolean {
    const { state, work } = this.leaf, runs = state === "runs";
    if (this.laid || this.untold) return false;
    if (duty === "scout") return this.called || (runs && work === "scout");
    if (duty === "carrier") return (this.builds && this.left > 0) || (runs && work === "scout") || this.leftover;
    if (duty === "gardener") return state === "done" || (runs && work !== "scout" && (!this.builds || this.leaf.cut > 0.75)); // comes with the last pieces, and stays by them till they are let in
    return duty === "soldier" ? runs && work === "soldier" : duty === "caller" && state === "waits" && !this.quiet;
  }
}

export class Ant extends Walker {
  readonly duty: Duty;
  readonly kind: NonNullable<Body>;
  readonly job: Job | null;
  readonly home: Home;
  readonly index: number;
  readonly ai: string | null;
  way: keyof Ways;
  /** It goes back to the deep. `gone`: it is there. */
  retires = false;
  gone = false;
  /** How much of the leaf it holds. */
  taken = 0;
  #colony: Colony;
  #wait: number;
  #errand: Errand | null = null;
  #rested = 0;
  constructor(colony: Colony, duty: Duty, job: Job | null, home: Home, index: number, wait: number) {
    super((job ? job.leaf.id * 5 : 2 + home.seed * 7) + index * 3 + 1);
    this.duty = duty; this.kind = casteOf(duty); this.job = job; this.home = home; this.index = index;
    this.ai = job?.leaf.ai ?? null; // for its whole life: nobody changes color on the way
    this.#colony = colony; this.#wait = wait;
    this.size = colony.whole * colony.larger * sizeAt(home.room.back) * SIZE[this.kind] * (0.94 + this.random() * 0.12);
    // who has its place in the chamber goes straight up to it, the others by the mouth
    this.way = duty === "scout" || (duty === "carrier" && job?.leaf.work !== "scout") || duty === "lookout" ? "deep" : "under";
    if (this.way === "deep") { this.d = this.road.length; this.yaw = OUTWARD; }
    this.v = this.#lane; this.settle();
  }
  get road(): Road { return this.home.ways[this.way]; }
  /** Still in the deep, for its turn to come up. */
  get waits(): boolean { return this.#wait > 0; }
  get onGround(): boolean { return this.way !== "under" && this.d < this.road.onGround(20); }
  /** At its place in the chamber, or at the door of it. */
  get arrived(): boolean { return this.duty === "soldier" ? this.way === "under" && this.d >= this.road.door - 12 : this.inRoom; }
  /** In its chamber, past the door. */
  get inRoom(): boolean { return this.way !== "deep" && this.d > this.road.inside; }
  /** From its middle to its jaws. */
  get #arm(): number { return JAWS * this.size; }
  /** What part of the way it likes: who carries takes the floor in front, past the garden, and the empty ones the back, or the other wall where
   * it goes straight down. So two rows go one beside the other. */
  get #lane(): number {
    const { road, d } = this, deep = soft(road.steep(d), 0.45, 0.8);
    if (this.inRoom) return road.lane(d, 0.075);
    if (this.load === "leaf") return road.lane(d, 0.12);
    if (this.duty === "soldier" || this.duty === "caller") return road.lane(d, 0.5);
    return road.lane(d, lerp(0.38 + (this.seed % 3) * 0.02, 0.76, deep));
  }

  /** Goes on from the same place by another way, if that way passes there. */
  #onto(way: keyof Ways): boolean {
    if (way === this.way) return true;
    const road = this.home.ways[way], both = way !== "under" && this.way !== "under", foot = this.road.point(this.d, this.v), at = both ? road.find(foot, this.d - 12, this.d + 12) : road.find(foot);
    if (at.off > 5) return false;
    this.way = way; this.d = at.d; this.v = at.v;
    this.onto();
    return true;
  }
  /** The place of its pile, and where it stands to work there: on the side of the garden, or where it comes from. */
  #pile(): number { return this.road.onFloor(SPOTS[this.job!.spot % SPOTS.length] * this.home.room.half * this.home.ways.ground.side); }
  #beside(): number { const pile = this.#pile(), middle = this.road.onFloor(0); return pile + Math.sign(middle - pile) * this.#arm * (this.duty === "caller" ? 1.4 : 1); }
  /** At the edge of a leaf, where the others are not. */
  #atLeaf(job: Job): Spot { return this.#free(this.road.onGround(job.at - 30 + (1 - job.left) * 34), 26, 0.24, 0.17); }
  /** A place about there where there is most room. */
  #free(d: number, wide: number, up: number, high: number): Spot {
    let best = { d, v: this.road.lane(d, up) }, most = -1;
    for (let i = 0; i < 5; i++) {
      const D = d + (this.random() * 2 - 1) * wide, at = { d: D, v: this.road.lane(D, up + (this.random() * 2 - 1) * high) }, p = this.road.point(at.d, at.v);
      const room = Math.min(99, ...this.#colony.ants.map((o) => (o === this || o.waits ? 99 : long(sub(o.at, p)))));
      if (room > most) { most = room; best = at; }
    }
    return best;
  }
  /** On the garden of its chamber. */
  #on(p: V3): Spot { const middle = this.road.onFloor(p[0] - this.home.room.x), at = this.road.find(p, middle - 20, middle + 20); return { d: at.d, v: at.v }; }

  #homeward(): Errand {
    const rest = { near: 30, rest: 0, bow: 0, pace: CLIMBS };
    if (this.way === "ground" && !this.#onto("deep") && !this.#onto("under")) return { ...rest, d: this.road.inside - 20, v: 0.4 };
    return { ...rest, d: this.way === "deep" ? this.road.length : 0, v: this.v, done: () => { this.gone = true; } };
  }
  #plan(): Errand {
    const { job, duty, home, road } = this, next = this.random, first = !this.#errand;
    const spot = (d: number, up: number): Spot => ({ d, v: road.lane(d, up) });
    if (duty === "tender") return this.#tends();
    if (duty === "lookout") {
      const called = this.#colony.called(), turns = { near: 12, rest: 2.5 + next() * 4, bow: next() < 0.6 ? 0.9 : -0.3 };
      if (called) return { ...spot(road.onGround(called.at - 30 + next() * 34), 0.1 + next() * 0.3), near: 12, pace: 150, rest: 0.8 + next() * 0.8, bow: 1 };
      // out of the way of who works: past the last leaf
      if (this.#colony.busy) return { ...turns, ...spot(road.onGround(this.#colony.last + 40 + next() * 30), 0.1 + next() * 0.3), pace: 110 };
      return { ...turns, ...(next() < 0.35 ? spot(road.onGround(-60), 0.4) : spot(road.onGround(POST - 14 + next() * 70), 0.1 + next() * 0.3)), pace: 95 };
    }
    if (!job) return this.#homeward();
    if (this.retires && !(this.load === "leaf" && duty === "carrier")) {
      // it stopped before its end: one of them takes the pieces out again
      if (duty !== "carrier" || !job.returns || !job.pile || (job.hauler && job.hauler !== this) || (this.way === "deep" && !this.#onto("ground"))) return this.#homeward();
      job.hauler = this;
      return { d: this.#pile() - this.#arm, v: this.road.lane(this.#pile(), 0.08), near: 22, pace: CLIMBS, rest: 0.8, bow: 0.7, done: () => { this.load = "leaf"; this.taken = job.pile; job.pile = 0; } };
    }
    if (duty === "scout") return { ...spot(road.onGround(job.at - 30 + next() * 44), 0.1 + next() * 0.3), near: 14, pace: first ? CLIMBS : 90, rest: 1.1 + next() * 1.2, bow: 1 };
    if (duty === "carrier") {
      if (this.way === "under") this.#onto("ground");
      if (job.leaf.work === "scout" && !job.returns && !this.load) { // inside of the door, where nobody has to go round it
        const d = this.way === "deep" && !this.#onto("ground") ? this.road.onGround(-60) : this.road.onFloor(0) - (0.62 - this.index * 0.3) * home.room.half;
        return { d, v: this.road.lane(d, 0.3), near: 14, pace: first ? CLIMBS : 50, rest: 2 + next() * 4, bow: 0.2 };
      }
      if (!this.load || job.returns) return { ...this.#atLeaf(job), near: 24, pace: this.way === "deep" ? CLIMBS : WORKS, rest: 1.3 + next() * 0.8, bow: 0.8, done: () => (job.returns ? this.#giveBack(job) : this.#bite(job)) };
      if (this.way === "deep") this.#onto("ground");
      const pile = this.#pile() - this.#arm;
      return { ...this.#free(pile, this.#arm * 0.5, 0.075, 0.035), near: 24, pace: WORKS, rest: 0.9, bow: 0.7, done: () => { this.load = null; job.pile = Math.min(1, job.pile + this.taken); this.taken = 0; } };
    }
    if (duty === "soldier") { const { door } = road, out = this.#errand ? this.#errand.d < door : false; return { ...spot(door + (out ? 1 : -1) * 11, 0.46), near: 12, pace: first ? CLIMBS : 60, rest: out ? 1 + next() * 2 : 8 + next() * 6, bow: -0.15, turned: OUTWARD }; }
    // some way back from the glass, or its head is behind the heap or the edge of the floor
    if (duty === "caller") return { ...spot(this.#beside(), 0.28), near: 10, pace: CLIMBS, rest: Infinity, bow: -0.7, turned: this.#pile() > this.#beside() ? INWARD : OUTWARD };
    if (job.leaf.state !== "done") return { ...spot(this.#beside() + (next() - 0.5) * 9, 0.06 + next() * 0.06), near: 10, pace: first ? CLIMBS : 60, rest: 3 + next() * 4, bow: 1.2, turned: this.#pile() > this.#beside() ? INWARD : OUTWARD };
    // let in: it takes the small pieces to the garden, and there they are a grain
    if (!this.load) return { ...spot(this.#beside(), 0.08), near: 14, pace: CLIMBS, rest: 0.9, bow: 1.2, done: () => { if (job.pile > 0.97) { this.load = "bits"; this.taken = job.pile; job.pile = 0; } } };
    const mound = home.bed.mound, at = mound ? this.#on(grainAt(mound, home.seed, this.#colony.shown(home.part) ?? 0).p) : spot(road.onFloor(0), 0.2);
    return { ...at, near: 26, pace: 110, rest: 0.9, bow: 0.9, done: () => { this.load = null; job.laid = true; this.#colony.lay(job); } };
  }
  /** The smallest live on the garden: they lick it, clean themselves, and now and then one carries waste out to the deep. */
  #tends(): Errand {
    const { home: { bed: { mound } }, road, random: next } = this;
    if (!mound || this.load === "waste") return { d: 0, v: 0.4, near: 30, pace: 130, rest: 0, bow: 0, done: () => { this.load = null; this.gone = !mound; } };
    if (road.domes && this.d > road.inside && next() < 0.3) { const d = road.onFloor((next() - 0.5) * this.home.room.half * 1.1); return { d, v: road.lane(d, 0.6 + next() * 0.3), near: 12, pace: 62, rest: 1.5 + next() * 3, bow: 0.4 }; }
    const far = this.d < road.inside, tidies = !far && next() < 0.07 && this.#colony.ants.every((o) => o.load !== "waste"), a = next() * 6.28, r = tidies ? 1.05 : Math.sqrt(next()) * 0.86;
    return { ...this.#on(onMound(mound, Math.cos(a) * r, Math.sin(a) * r * 0.9).p), near: 12, pace: far ? 130 : 62, rest: tidies ? 1.2 : 2 + next() * 5, bow: 0.95, done: () => { if (tidies) this.load = "waste"; } };
  }
  /** What is cut is what comes in, and cutting goes with what is told of the work: they come and go all the while it is built, and a piece is
   * never more of the leaf than what was told. */
  #bite(job: Job): void {
    if (!job.builds && !job.leftover) return;
    this.taken = job.builds ? clamp(job.left - (1 - job.leaf.cut), 0, BITE) : Math.min(job.left, Math.max(BITE, job.left / 2));
    job.left -= this.taken;
    if (job.left < 0.02 && !job.builds) { this.taken += job.left; job.left = 0; }
    this.load = "leaf";
  }
  #giveBack(job: Job): void { if (this.load) job.left = Math.min(1, job.left + this.taken); this.load = null; this.taken = 0; }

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
  fetch(): void { this.retires = true; this.way = "under"; this.d = 0; this.yaw = INWARD; this.v = this.#lane; this.settle(); this.job!.hauler = this; }
  /** Something else is to be done now. */
  again(): void { if (!this.retires) { this.#errand = null; this.#rested = 0; } }

  step(dt: number, all: Ant[]): void {
    if (this.#wait > 0) { this.#wait -= dt; if (this.retires) this.gone = true; return; }
    this.ages(dt);
    const errand = (this.#errand ??= this.#plan());
    this.firm = this.#rested > 0;
    // at the mouth nobody stands: what it goes round there is in the way of all
    if (!this.firm && !this.go(errand, this.#lane, errand.pace, all, dt)) return;
    const before = this.#rested, r = (this.#rested += this.greets > 0 ? 0 : dt);
    this.stay(errand.bow * soft(r, 0, 0.5) * (errand.rest === Infinity ? 1 : soft(errand.rest - r, 0, 0.4)), dt, errand.turned);
    // what is done with the jaws is done at the lowest of the bow
    if (before <= errand.rest * 0.6 && r > errand.rest * 0.6) { errand.done?.(); errand.done = undefined; }
    if (r < errand.rest) return;
    errand.done?.();
    this.#rested = 0;
    if (!this.gone) this.#errand = this.#plan();
  }
  /** At work at once. */
  begin(moves: boolean): void {
    const { job, duty } = this;
    this.#wait = 0;
    if (duty === "carrier" && job && job.leaf.work !== "scout") {
      this.way = "ground";
      const leaf = this.road.onGround(job.at - 40), pile = this.#pile() - 40, u = (this.index / Math.max(1, job.crew) + 0.35) % 1;
      this.load = !moves || u < 0.5 ? "leaf" : null;
      this.d = lerp(leaf, pile, moves ? (u < 0.5 ? u * 2 : 2 - u * 2) : 0.3 + (0.5 * (this.index + 1)) / (job.crew + 1));
      this.yaw = this.load ? INWARD : OUTWARD; this.v = this.#lane;
    } else {
      const { d, v, turned, bow } = (this.#errand = this.#plan());
      this.d = d; this.v = v; this.bow = Math.max(-0.7, Math.min(1, bow));
      this.yaw = turned ?? (duty === "tender" ? this.random() * 6 : OUTWARD);
      if (duty === "carrier") this.v = this.#lane;
    }
    this.settle();
  }
}

/** Of everybody in a nest, before SIZE: by its largest chamber. */
export const sizeIn = ({ rooms }: { rooms: { half: number }[] }) => clamp(rooms[0].half * 0.006, 0.32, 0.6);
/** Of the ants of a tree beside that: its chambers are smaller, and its ants larger, than those of the other nest. */
export const largerIn = (plan: Pick<NestPlan, "rooms" | "spots" | "tree">) => (plan.tree ? clamp(plan.spots[0].half * 0.0105, 0.38, 0.68) / sizeIn(plan) : 1);

export class Colony {
  jobs = new Map<number, Job>();
  ants: Ant[] = [];
  /** Grains laid while the person looks: the ones that glow. */
  glows: { home: Home; n: number; age: number }[] = [];
  /** The size of everybody and of what they carry in, before SIZE; and how much larger the ants alone are. */
  whole = 0.4; larger = 1;
  /** From one leaf on the ground to the next. */
  pitch = PITCH;
  #homes = new Map<string | null, Home>();
  #delivered = new Map<string | null, number | null>();
  /** Tasks whose grain lies already: they go on being told for a while. */
  #laid = new Set<number>();
  #moves = true;
  #called: Job | null = null;

  /** `delivered`: of each part, with the ones that were just let in. `seen`: the person looks, so what changes is played. `read`: what is new
   * was there before and only its place was not known, so it is found at work. */
  set(leaves: Leaf[], homes: Home[], delivered: Map<string | null, number | null>, seen: boolean, moves: boolean, read = false): void {
    this.#homes = new Map(homes.map((home) => [home.part, home]));
    this.#delivered = delivered;
    this.#moves = moves;
    const play = seen && moves, found = new Set<Job>(), old = play ? this.jobs : new Map<number, Job>(), at = this.#order(leaves), running = leaves.filter((l) => l.state === "runs").length;
    if (!play) { this.ants = []; this.glows = []; }
    this.jobs = new Map();
    for (const leaf of leaves) {
      const home = this.#homes.get(leaf.part) ?? this.#homes.get(null);
      if (leaf.state !== "done") this.#laid.delete(leaf.id);
      else if (!play || (read && !old.has(leaf.id))) this.#laid.add(leaf.id);
      if (!home || this.#laid.has(leaf.id)) continue;
      const had = old.get(leaf.id);
      if (had && had.home.part !== home.part) { // step() takes it over there, when nothing of it is left here
        had.next = leaf; had.leaf = { ...leaf, part: had.home.part, state: "queued" }; this.#again(had);
        this.jobs.set(leaf.id, had);
        continue;
      }
      const job = had ?? new Job(leaf, home, at.get(leaf.id) ?? FIRST, running <= 1 ? 4 : running <= 5 ? 3 : running <= 8 ? 2 : 1), was = job.leaf;
      // one in the queue takes no place in its chamber, so it looks for one when it goes in
      if (!had || (was.state === "queued" && leaf.state !== "queued" && !job.pile)) this.#spot(job, [...this.jobs.values(), ...old.values()]);
      if (was.state === "called" && leaf.state === "queued") job.behind = BEHIND;
      job.leaf = leaf; job.next = null; this.#again(job);
      if (!job.returns) job.hauler = null; // who came for its pieces works with the others
      if (leaf.state !== was.state || leaf.work !== was.work) for (const ant of this.ants) if (ant.job === job) ant.again();
      this.jobs.set(leaf.id, job);
      if (!play || (read && !had)) { found.add(job); this.#settle(job, at.get(leaf.id) ?? FIRST); }
    }
    // told no more: nobody knows what became of it, so its ants go home, and what is in its chamber stays for a while
    for (const [id, job] of old) if (!this.jobs.has(id) && (job.pile || job.laid || this.ants.some((a) => a.job === job))) { this.jobs.set(id, job); job.untold ||= 0.001; }
    this.#staff(found);
  }
  /** Told again: what is neither in its chamber nor in the jaws of somebody lies outside, though it was going from there. */
  #again(job: Job): void {
    if (!job.untold) return;
    job.untold = 0;
    if (job.left < 0.03) job.falls = 1; // as one that is new
    job.left = Math.max(0, 1 - this.ants.reduce((sum, a) => sum + (a.job === job ? a.taken : 0), job.pile));
  }
  /** A place in its chamber that no other pile has. */
  #spot(job: Job, all: Job[]): void {
    const taken = all.filter((o) => o !== job && o.home.part === job.home.part && (o.pile || o.leaf.state !== "queued")).map((o) => o.spot);
    while (taken.includes(job.spot)) job.spot++;
  }
  /** Whose leaf the lookout should see to: the person clicked, and nobody of its own has come yet. */
  called(): Job | null { return [...this.jobs.values()].find((j) => !j.met && j.needs("scout")) ?? null; }
  get busy(): boolean { return this.ants.some((a) => a.job); }
  /** Where the last leaf lies. */
  get last(): number { return Math.max(FIRST - PITCH, ...[...this.jobs.values()].filter((j) => j.left > 0.03).map((j) => j.at)); }
  lay(job: Job): void { this.#laid.add(job.leaf.id); this.glows.push({ home: job.home, n: (this.shown(job.home.part) ?? 1) - 1, age: 0 }); }
  /** The grains to be seen in a garden: not yet the ones on their way. null: nobody knows how many. */
  shown(part: string | null): number | null {
    const all = this.#delivered.get(part) ?? null;
    return all && Math.max(0, all - [...this.jobs.values()].filter((j) => (j.next ?? j.leaf).state === "done" && !j.laid && (j.next ?? j.leaf).part === part).length);
  }

  /** Leaves on the ground in their order: at work first, and each of them behind the ones that were there before, then the queue. */
  #order(leaves: Leaf[]): Map<number, number> {
    const waits = (l: Leaf) => l.state === "queued" && !this.jobs.get(l.id)?.called && !this.jobs.get(l.id)?.next, lay = (l: Leaf) => this.jobs.get(l.id)?.at ?? Infinity;
    const lies = leaves.filter((l) => { const job = this.jobs.get(l.id); return l.state === "queued" || l.state === "called" || (l.state !== "done" && (job ? job.left > 0.03 : l.cut < 1)); });
    const first = lies.filter((l) => !waits(l)).sort((a, b) => (lay(a) === lay(b) ? 0 : lay(a) - lay(b)));
    return new Map([...first, ...lies.filter(waits)].map((l, i) => [l.id, FIRST + i * this.pitch]));
  }
  #settle(job: Job, at: number): void {
    const { state, work, cut } = job.leaf, on = state !== "queued" && state !== "called";
    const built = state === "runs" && (work === "gardener" || work === "soldier");
    Object.assign(job, { at, met: on, falls: 0, left: built ? 0 : on ? 1 - cut : 1, pile: built ? 1 : on ? cut : 0, chewed: work === "soldier" ? 1 : work === "gardener" ? 0.5 : 0, lit: +(state !== "queued") });
  }
  /** Sends for who is missing, and home who has no more to do. `found`: the tasks whose ants are at work already. */
  #staff(found: Set<Job> | null = null): void {
    const any = this.#homes.values().next().value, jobs = [...this.jobs.values()];
    for (const job of jobs) job.quiet = jobs.some((o) => o.home === job.home && o.leaf.state === job.leaf.state && !o.untold && o.spot < job.spot && (job.spot - o.spot) % 2 === 0);
    for (const ant of this.ants) ant.look();
    const lives = (duty: Duty, home: Home, index: number) => { const ant = new Ant(this, duty, null, home, index, 0); ant.begin(this.#moves); this.ants.push(ant); };
    if (any && !this.ants.some((a) => a.duty === "lookout")) lives("lookout", any, 0);
    for (const home of this.#homes.values()) if (home.bed.mound && !this.ants.some((a) => a.duty === "tender" && a.home === home)) lives("tender", home, 0);
    for (const job of jobs) {
      // stopped with pieces inside: one comes for them
      if (job.returns && job.pile > 0 && !job.hauler) { const ant = new Ant(this, "carrier", job, job.home, 0, 0); this.ants.push(ant); ant.fetch(); }
      for (const duty of DUTIES) if (job.needs(duty)) {
        const count = duty === "carrier" ? job.crew : 1;
        for (let have = this.ants.filter((a) => a.job === job && a.duty === duty && !a.retires).length; have < count; have++) {
          const ant = new Ant(this, duty, job, job.home, have, have * 1.4);
          if (found?.has(job)) ant.begin(this.#moves);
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
      job.lit += (+((state !== "queued" || job.called || job.next !== null) && !job.untold) - job.lit) * nearing(dt, 3);
      job.behind = Math.max(0, job.behind - dt);
      if (job.untold) this.#forget(id, job, dt);
      if (state === "runs" && work === "gardener") job.chewed += (0.92 - job.chewed) * nearing(dt, 0.22);
      if ((state === "runs" && work === "soldier") || state === "done") job.chewed += (1 - job.chewed) * nearing(dt, 1.5);
      if (job.next && !job.pile && !this.ants.some((a) => a.job === job && a.load)) { this.#move(id, job); continue; }
      if (state === "queued" && !job.pile) {
        job.chewed = 0; job.hauler = null; job.met = false;
        if (!this.ants.some((a) => a.job === job && a.load)) job.left += (1 - job.left) * nearing(dt, 1);
      }
    }
    const here = this.ants.filter((a) => !a.waits);
    for (const ant of this.ants) { ant.look(); if (ant.job && ant.onGround) ant.job.met = true; ant.step(dt, here); }
    apart(here, dt);
    this.ants = this.ants.filter((a) => !a.gone);
    for (const [id, job] of this.jobs) if (job.laid && !this.ants.some((a) => a.job === job)) this.jobs.delete(id);
    for (const glow of this.glows) glow.age += dt;
    this.glows = this.glows.filter(({ age }) => age < GLOWS);
  }
  /** Nobody tells it any more: a leaf outside goes at once, what is in a chamber after a while. */
  #forget(id: number, job: Job, dt: number): void {
    job.untold += dt;
    if (job.untold > STAYS || (!job.pile && !job.laid)) { job.pile = Math.max(0, job.pile - dt); job.left = Math.max(0, job.left - dt); }
    if (!job.pile && !job.left && !this.ants.some((a) => a.job === job)) this.jobs.delete(id);
  }
  /** Nothing of it is in its chamber any more: from where its leaf lies, it goes to the part it belongs to. */
  #move(id: number, job: Job): void {
    const home = this.#homes.get(job.next!.part) ?? this.#homes.get(null) ?? job.home, moved = new Job(job.next!, home, job.at, job.crew);
    Object.assign(moved, { left: job.left, falls: job.falls, lit: job.lit });
    this.#spot(moved, [...this.jobs.values()]);
    this.jobs.set(id, moved);
    this.#staff();
  }
}
/** Seconds. */
export const GLOWS = 3;
