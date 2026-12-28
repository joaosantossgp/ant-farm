/** How the ants of a nest behave: the same rules for all of them, painted or in 3D. No drawing.
 *
 * From what is known of leafcutters (issue 65 has the sources): legs step in two tripods, and a loaded ant is slower and keeps
 * more feet down; who carries keeps its way, and who comes the other way empty stops and gives way; those who meet touch
 * feelers; waste is carried out by few, along the same way; the smallest live on the garden. */
import { chance, clamp, lerp, nearing, soft } from "../scene/math.ts";
import { LEGS, STANDS, type Kind, type Pose } from "./body.ts";
import { add, between, cross, DOOR, dot, END, garden, GARDEN_AT, LAST, LEAF_AT, LIP, long, PILE_AT, place, point, sub, unit, type Place, type V3 } from "./cave.ts";

export type State = "runs" | "waits" | "idle";
/** Pixels of one of the 100 units of a body. */
export const SIZE: Record<Kind, number> = { scout: 0.76, carrier: 0.8, soldier: 1.02, gardener: 0.44 };
/** Units of ground in one whole step, and the share of it that a foot is down: more with a load. */
const STEP = 46, DOWN = 0.6, DOWN_LOADED = 0.7;
const PACE: Record<Kind, number> = { scout: 104, carrier: 98, soldier: 60, gardener: 92 };
/** Out of the window, by the ground. */
const AWAY = 30;

/** How far up the wall they go. The ground outside ends at 0.5, and the sheet comes back from there. */
const highest = (d: number) => lerp(0.42, 0.61, soft(d, LIP + 20, LIP + 140));

type Goal = { d: number; v: number; rest: number; bow: number; done?: () => void; near?: number };

export class Ant {
  readonly kind: Kind; readonly size: number; readonly seed: number; readonly color: number[];
  d = 0; v = 0.1;
  /** Turn of the body on the sheet: 0 goes in, along `d`; a quarter is along `v`. */
  yaw = 0;
  speed = 0;
  phase: number;
  feet: { p: V3; from: V3; up: boolean }[] = [];
  at: V3 = [0, 0, 0]; front: V3 = [1, 0, 0]; left: V3 = [0, 0, 1]; up: V3 = [0, -1, 0];
  load: Pose["load"] = null;
  /** The load leans, and comes back a little late. */
  sway = 0; #swing = 0;
  bow = 0; turn = 0; clean = 0; t: number;
  greet: Ant | null = null; greets = 0;
  goal: Goal | null = null;
  rested = 0; waited = 0;
  /** Seconds of a stop on its way, and to the next one. */
  stops = 0; next = 0; grooms = 0;
  /** Gives way: to which `v`, and for how long. */
  aside = 0; asideTo = 0.4;
  met = new Map<Ant, number>();
  place!: Place;
  random: () => number;
  constructor(kind: Kind, color: number[], seed: number) {
    this.kind = kind; this.color = color; this.seed = seed; this.random = chance(seed * 97 + 5);
    this.size = SIZE[kind] * (0.94 + this.random() * 0.12); this.phase = this.random(); this.t = this.random() * 9; this.next = 1 + this.random() * 5;
  }
  get gone(): boolean { return this.d < AWAY + 60; }
  /** Points of the body before and behind its middle. */
  tip(x: number): V3 { return add(this.at, this.front, x * this.size); }
  pose(green: number[]): Pose {
    const { kind, color, size, at, front, left, up, t, seed, bow, turn, clean, load, sway } = this;
    return { kind, color, size, at, front, left, up, t, seed, bow, turn, clean, load, sway, green, feet: this.feet.map((f) => f.p), greet: this.greets > 0 && this.greet ? this.greet.tip(34) : null };
  }

  /** Puts the body and all feet where it is now. */
  settle(): void {
    this.place = place(this.d, this.v);
    this.#frame(1);
    this.feet = LEGS.map((_, i) => { const p = this.#foothold(i, 0); return { p, from: p, up: false }; });
  }
  #near(x: number, y: number): [d: number, v: number] {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), { perD, perV } = this.place;
    return [clamp(this.d + (x * c - y * s) / perD, 0, END - 8), clamp(this.v + (x * s + y * c) / perV, 0.012, this.d < LIP + 40 ? 0.47 : 0.95)];
  }
  #foothold(leg: number, ahead: number): V3 { const [x, y] = LEGS[leg].rest; return point(...this.#near(x * this.size + ahead, y * this.size)); }
  #frame(k: number): void {
    const { along, over, p, up } = this.place, c = Math.cos(this.yaw), s = Math.sin(this.yaw), S = this.size;
    // the body lies over the ground of its feet, so it goes over a bend and does not cut into it
    const a = point(...this.#near(27 * S, 0)), b = point(...this.#near(-30 * S, 0)), l = point(...this.#near(0, 22 * S)), r = point(...this.#near(0, -22 * S));
    const flat = add([along[0] * c, along[1] * c, along[2] * c], over, s), f = unit(add(unit(sub(a, b)), flat, 0.35)), rolled = unit(cross(f, sub(l, r))), u0 = dot(rolled, up) > 0 ? rolled : up;
    const u = unit(add(between(this.up, u0, k), f, 0)), F = unit(add(f, u, -dot(f, u)));
    this.up = u; this.front = F; this.left = cross(u, F);
    const rest = between(p, between(between(a, b, 0.5), between(l, r, 0.5), 0.5), 0.55), out = STANDS * S * (1 + 0.03 * Math.sin(this.phase * 4 * Math.PI)) - Math.max(0, this.bow) * 3 * S;
    this.at = add(rest, u, out);
  }
  /** Walks `dt` seconds at its speed, and moves the feet that are due: a foot on the ground stays where it is. */
  walk(dt: number, turned: number): void {
    const { perD, perV } = this.place, S = this.size, went = this.speed * dt;
    this.d = clamp(this.d + (went * Math.cos(this.yaw)) / perD, AWAY, LAST);
    this.v = clamp(this.v + (went * Math.sin(this.yaw)) / perV, 0.05, highest(this.d));
    this.place = place(this.d, this.v);
    this.#frame(nearing(dt, 9));
    const down = this.load === "leaf" ? DOWN_LOADED : DOWN, late = LEGS.some((_, i) => long(sub(this.feet[i].p, this.#foothold(i, 0))) > STEP * 0.62 * S), hangs = this.feet.some((f) => f.up);
    this.phase += Math.max((Math.abs(went) + Math.abs(turned) * 24 * S) / (STEP * S), (hangs || late ? 1.7 : 0) * dt);
    this.feet.forEach((foot, i) => {
      const u = (((this.phase + LEGS[i].set * 0.5) % 1) + 1) % 1;
      if (u < down) { foot.up = false; return; }
      if (!foot.up) { foot.up = true; foot.from = foot.p; }
      const k = (u - down) / (1 - down), to = this.#foothold(i, this.speed > 6 ? STEP * S * down * 0.5 : 0);
      foot.p = add(between(foot.from, to, soft(k, 0, 1)), this.up, Math.sin(Math.PI * k) * 7 * S);
      if (k > 0.96) foot.p = to;
    });
    const pull = clamp(turned / dt, -3, 3) * 0.16 + Math.sin(this.phase * 2 * Math.PI) * 0.1 * Math.min(1, this.speed / 40);
    this.#swing += ((pull - this.sway) * 34 - this.#swing * 5) * dt; this.sway += this.#swing * dt;
  }
}

/** What lies in the picture beside the ants. */
export type Things = { /** 0 to 1: of the leaf outside. */ left: number; falls: number; pile: number; /** Grains laid while one looks. */ laid: { d: number; v: number; age: number }[] };

export class Swarm {
  ants: Ant[] = [];
  things: Things = { left: 1, falls: 0, pile: 9, laid: [] };
  state: State = "runs";
  /** 0 to 1: how bright the chamber is. */
  lamp = 1;
  constructor(count: number, colors: number[][]) {
    const kinds: Kind[] = Array.from({ length: count }, (_, i) => (i === 3 ? "soldier" : i === 7 || i === 17 ? "scout" : i % 3 === 1 ? "gardener" : "carrier"));
    kinds.forEach((kind, i) => {
      const ant = new Ant(kind, colors[i % 11 === 7 ? 1 : 0], i + 1), next = ant.random;
      // apart from the start: each kind where it lives, the carriers all along their way
      if (kind === "carrier") { ant.d = lerp(LIP - 230, PILE_AT.d - 60, (i * 0.618) % 1); ant.load = i % 2 ? "leaf" : null; ant.v = ant.load ? 0.11 : 0.4; ant.yaw = ant.load ? 0 : Math.PI; }
      else if (kind === "gardener") { ant.d = GARDEN_AT.d + (next() * 2 - 1) * 170; ant.v = 0.09 + next() * 0.3; ant.yaw = next() * 6; }
      else if (kind === "soldier") { ant.d = DOOR - 24; ant.v = 0.56; ant.yaw = Math.PI; }
      else { ant.d = LEAF_AT.d - 150 - i * 12; ant.v = 0.3; }
      ant.settle();
      this.ants.push(ant);
    });
  }
  set(state: State): void { if (state !== this.state) { this.state = state; for (const ant of this.ants) if (ant.kind !== "gardener") { ant.goal = null; ant.rested = 0; } } }

  /** A place about there where there is most room. */
  #free(a: Ant, d: number, wide: number, v: number, high: number): { d: number; v: number } {
    let best = { d, v }, most = -1;
    for (let i = 0; i < 6; i++) {
      const at = { d: d + (a.random() * 2 - 1) * wide, v: v + (a.random() * 2 - 1) * high }, p = point(at.d, at.v);
      const room = Math.min(...this.ants.map((o) => (o === a ? 1e9 : Math.min(long(sub(o.at, p)), o.goal ? Math.hypot(o.goal.d - at.d, (o.goal.v - at.v) * 400) : 1e9))));
      if (room > most) { most = room; best = at; }
    }
    return best;
  }
  /** What it does next. */
  #plan(a: Ant): Goal {
    const next = a.random, { things } = this;
    if (a.kind === "carrier") {
      if (a.load) return { ...this.#free(a, PILE_AT.d - 46, 40, PILE_AT.v - 0.01, 0.06), rest: 0.9, bow: 0.7, near: 26, done: () => { a.load = null; things.pile = Math.min(14, things.pile + 1); } };
      if (this.state !== "runs") return { d: AWAY, v: 0.12 + next() * 0.3, rest: 1, bow: 0 }; // nobody cuts while the task stands
      return { ...this.#free(a, LEAF_AT.d, 84, LEAF_AT.v + 0.09, 0.09), rest: 1.8 + next(), bow: 0.8, near: 24, done: () => { a.load = "leaf"; things.left -= 0.06; if (things.left < 0.2) { things.left = 1; things.falls = 1; } } };
    }
    if (a.kind === "gardener") {
      if (a.load === "ball") { const u = next() * 2 - 1, d = GARDEN_AT.d + u * GARDEN_AT.half * 0.62, v = lerp(0.11, 0.27, next()); return { d, v, rest: 1.4, bow: 1, done: () => { a.load = null; things.laid.push({ d, v, age: 0 }); if (things.laid.length > 40) things.laid.shift(); } }; }
      if (a.load === "waste") return { d: AWAY, v: 0.3, rest: 0.1, bow: 0, done: () => { a.load = null; } };
      const what = next();
      if (what < 0.3 && things.pile > 0 && this.state !== "idle") return { d: PILE_AT.d + 40, v: PILE_AT.v + (next() - 0.5) * 0.05, rest: 2.4, bow: 1, near: 14, done: () => { if (things.pile > 0) { things.pile--; a.load = "ball"; } } };
      if (what < 0.36 && this.ants.every((o) => o.load !== "waste")) return { d: GARDEN_AT.d - GARDEN_AT.half * 1.1, v: 0.1, rest: 1.2, bow: 1, done: () => { a.load = "waste"; } };
      // tends the garden, slowly, with its mouth on it
      return { d: GARDEN_AT.d + (next() * 2 - 1) * GARDEN_AT.half * 0.95, v: lerp(0.08, 0.32, next()), rest: 2 + next() * 5, bow: 0.95 };
    }
    if (a.kind === "soldier") return this.state === "waits" ? { d: PILE_AT.d + 88, v: 0.1, rest: 1e9, bow: -0.75 } : { d: DOOR + (next() < 0.5 ? -26 : 12), v: 0.56, rest: 6 + next() * 7, bow: -0.15 };
    return { d: LEAF_AT.d - 120 - next() * 190, v: 0.1 + next() * 0.28, rest: 0.8 + next() * 2, bow: next() < 0.6 ? 0.8 : -0.4 };
  }
  /** The lane it likes there: who carries takes the floor in front, past the garden; the empty ones go out by the wall. */
  #lane(a: Ant): number {
    if (a.aside > 0) return a.asideTo;
    if (a.kind === "scout") return 0.24;
    if (a.kind === "soldier") return a.d > DOOR + 40 ? 0.085 : 0.52;
    if (a.load === "leaf") return a.d > DOOR + 20 ? 0.085 : 0.11;
    // some of them like the floor too, and that is where they meet
    return a.d > DOOR + 150 ? 0.085 : a.seed % 5 === 0 ? 0.24 : 0.38 + (a.seed % 3) * 0.02;
  }

  step(dt: number): void {
    const { things } = this, warm = this.state === "idle" ? 0 : 1;
    this.lamp += (warm - this.lamp) * nearing(dt, 1.6);
    things.falls = Math.max(0, things.falls - dt / 1.5);
    for (const grain of things.laid) grain.age += dt;
    const met = this.ants.map((a) => [a.tip(30), a.tip(-44)] as const);
    this.ants.forEach((a, i) => this.#one(a, i, dt));
    this.#apart(met.length, dt);
  }
  #one(a: Ant, index: number, dt: number): void {
    a.t += dt; a.greets -= dt; a.aside -= dt; a.grooms -= dt;
    if (a.greets <= 0) a.greet = null;
    const goal = (a.goal ??= this.#plan(a)), { perD, perV } = a.place;
    const gd = (goal.d - a.d) * perD, gv = (goal.v - a.v) * perV, left = Math.hypot(gd, gv), there = left < (goal.near ?? 9) || (goal.d === AWAY && a.gone);
    let want = 0, to = a.yaw, bow = 0;
    if (there && a.greets <= 0) {
      const before = a.rested; a.rested += dt;
      bow = goal.bow * soft(a.rested, 0, 0.5) * soft(goal.rest - a.rested, 0, 0.4);
      if (before <= goal.rest * 0.7 && a.rested > goal.rest * 0.7) goal.done?.();
      if (a.rested >= goal.rest) { a.goal = null; a.rested = 0; }
      if (a.kind === "soldier" && this.state === "waits") to = Math.PI;
    } else {
      // a near goal straight, a far one along the lane
      const far = Math.abs(gd) > 80, lane = this.#lane(a);
      to = far ? Math.atan2(clamp((lane - a.v) * perV, -90, 90), Math.sign(gd) * 74) : Math.atan2(gv, gd);
      // starts, stops, and never one speed: it hesitates more with nothing to carry
      a.next -= dt;
      if (a.next < 0 && a.stops <= 0) {
        a.stops = 0.2 + a.random() * (a.load ? 0.35 : 0.9); a.next = a.stops + (a.load ? 5 : 2.4) * (0.5 + a.random() * 1.3);
        if (!a.load && a.random() < (a.kind === "gardener" ? 0.2 : 0.3) && !this.ants.some((o) => o !== a && long(sub(o.at, a.at)) < 90)) a.grooms = a.stops = 2 + a.random() * 1.2;
      }
      a.stops -= dt;
      const pace = PACE[a.kind] * a.size * (a.load === "leaf" ? 0.72 : 1) * (0.86 + 0.2 * Math.sin(a.t * 0.8 + a.seed) + 0.1 * Math.sin(a.t * 2.3 + a.seed * 3)) * (a.kind === "gardener" && garden(a.d, a.v) > 6 ? 0.5 : 1);
      want = a.stops > 0 ? 0 : pace * soft(left, 2, 34) ** 0.5;
      const seen = this.#others(a, index, to, want);
      // who waited long enough for the others squeezes past them
      a.waited = seen.want < 6 && want > 6 ? a.waited + dt : Math.max(0, a.waited - dt * (a.waited > 1.6 ? 1.2 : 4));
      if (a.waited < 1.6) want = seen.want;
      to = seen.to;
    }
    if (a.greets > 0) { want = 0; if (a.greet) { const w = sub(a.greet.tip(20), a.at); to = Math.atan2(dot(w, a.place.over), dot(w, a.place.along)); } }
    const off = Math.atan2(Math.sin(to - a.yaw), Math.cos(to - a.yaw)), most = (a.load === "leaf" ? 2 : 3.2) * dt * (want < 4 ? 0.6 : 1), turned = Math.abs(off) < 0.03 ? 0 : clamp(off * nearing(dt, 5), -most, most);
    a.yaw += turned;
    want *= clamp(Math.cos(off) * 1.25, 0.1, 1);
    a.speed += (want - a.speed) * nearing(dt, want < a.speed ? 8 : 3.6);
    if (a.speed < 0.6 && !want) a.speed = 0;
    a.bow += (bow - a.bow) * nearing(dt, 6);
    a.turn += (clamp(off * 0.5, -0.5, 0.5) + (want < 4 && a.greets <= 0 && a.bow < 0.4 ? 0.3 * Math.sin(a.t * 0.7 + a.seed) : 0) - a.turn) * nearing(dt, 4);
    a.clean += (+(a.grooms > 0.3 && a.speed < 3) - a.clean) * nearing(dt, 5);
    a.walk(dt, turned);
  }
  /** Who is before it: goes round who stands, waits behind who is slower, touches who comes, and then the empty one gives way. */
  #others(a: Ant, index: number, to: number, want: number): { want: number; to: number } {
    const { along, over, perV } = a.place, c = Math.cos(to), s = Math.sin(to), ahead = add([along[0] * c, along[1] * c, along[2] * c], over, s), beside = cross(a.place.up, ahead);
    for (let j = 0; j < this.ants.length; j++) {
      const o = this.ants[j];
      if (j === index) continue;
      const w = sub(o.at, a.at), x = dot(w, ahead), y = dot(w, beside), reach = 42 * (a.size + o.size), wide = 27 * (a.size + o.size);
      if (x < 0 || x > reach * 1.9 || Math.abs(y) > wide * 1.3) continue;
      const facing = dot(o.front, ahead), last = a.met.get(o) ?? -99, smaller = o.size < a.size * 0.65 || a.size < o.size * 0.65;
      if (facing < -0.3) {
        if (x < reach * 1.12 && a.t - last > 14 && a.greets <= 0 && o.greets <= 0 && !smaller) {
          a.greets = o.greets = 0.5 + a.random() * 0.5; a.greet = o; o.greet = a;
          a.met.set(o, a.t); o.met.set(a, o.t);
          for (const q of [a, o]) if (q.load === "leaf") q.aside = 0;
        }
        const gives = a.load !== "leaf" && (o.load === "leaf" || Math.cos(to) < 0 || o.speed < 2);
        if (gives && a.aside < 1) { a.aside = 2.6; a.asideTo = clamp(o.v + (o.v < 0.34 || a.v > o.v ? 1 : -1) * (wide * 1.35) / perV, 0.06, 0.56); }
        if (x < reach * 1.2 && Math.abs(y) < wide * 0.8) want *= gives ? 0.45 : 0.6;
      } else if (Math.abs(y) < wide * 0.8 && x > reach * 0.35) {
        if (o.speed > 8 || o.greets > 0) want = Math.min(want, o.speed * clamp((x - reach * (a.load === "leaf" ? 0.95 : 0.7)) / (reach * 0.4), 0, 1.3));
        else if (a.aside < 0.4 && a.greets <= 0) { a.aside = 1.6; a.asideTo = clamp(o.v + (y > 0 ? -1 : 1) * (wide * 1.3) / perV, 0.06, 0.56); }
      }
    }
    if (a.aside > 0 && Math.abs(Math.cos(to)) > 0.2) to = Math.atan2(clamp((a.asideTo - a.v) * perV, -70, 70), Math.sign(Math.cos(to)) * 52);
    return { want, to };
  }
  /** Bodies are not walked through. The one that carries hardly moves; feet follow by themselves. */
  #apart(count: number, dt: number): void {
    for (let i = 0; i < count; i++) for (let j = i + 1; j < count; j++) {
      const a = this.ants[i], b = this.ants[j];
      if (long(sub(a.at, b.at)) > 52 * (a.size + b.size)) continue;
      let best: V3 = [0, 0, 0], least = 1e9;
      for (const x of [30, 4, -20, -42]) for (const y of [30, 4, -20, -42]) { const w = sub(b.tip(y), a.tip(x)), l = long(w); if (l < least) { least = l; best = w; } }
      const room = 14.5 * (a.size + b.size) - least;
      if (room <= 0) continue;
      const heavy = (o: Ant) => (o.load === "leaf" ? 4 : 1) * (o.goal && o.rested > 0 ? 3 : 1) * (o.size / 0.8) ** 2, k = heavy(b) / (heavy(a) + heavy(b)), most = 190 * dt;
      for (const [o, share, sign] of [[a, k, -1], [b, 1 - k, 1]] as const) {
        const { along, over, perD, perV } = o.place, push = Math.min(most, room * 0.5) * share * sign, w = unit(best), side = dot(w, over);
        // to the side rather than back and forth
        o.d = clamp(o.d + (push * dot(w, along) * 0.7) / perD, AWAY, LAST);
        o.v = clamp(o.v + (push * (Math.abs(side) < 0.35 ? (b.v >= a.v ? 0.8 : -0.8) : side)) / perV, 0.05, highest(o.d));
      }
    }
  }
}
