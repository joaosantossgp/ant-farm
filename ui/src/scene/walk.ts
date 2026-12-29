/** How an ant of a nest goes along its way, and how all of them mind each other. No drawing.
 *
 * From what is known of leafcutters (issue 65 has the sources): legs step in two tripods, and a loaded ant is slower and keeps more feet
 * down; who carries keeps its way, and who comes the other way empty stops and gives way; those who meet touch feelers. */
import { LEGS, STANDS, type Kind, type Pose } from "./body.ts";
import { add, between, cross, dot, long, sub, unit, type Place, type V3 } from "./cave.ts";
import { chance, clamp, nearing, soft } from "./math.ts";
import type { Road } from "./road.ts";

/** Pixels of one of the 100 units of a body, before the scale of the nest. */
export const SIZE: Record<Kind, number> = { scout: 0.78, carrier: 0.82, soldier: 1.06, gardener: 0.5 };
/** Units of ground in one whole step, and the share of it that a foot is down: more with a load. */
const STEP = 46, DOWN = 0.6, DOWN_LOADED = 0.7;
/** Half a turn of the body: to the end of its way, or back to the start. */
export const INWARD = 0, OUTWARD = Math.PI;
type Foot = { p: V3; from: V3; up: boolean };

/** What moves on a way. `d`, `v`: where on its sheet; all lengths of a body are in its units, times `size`. */
export abstract class Walker {
  abstract readonly kind: Kind;
  abstract get road(): Road;
  readonly random: () => number;
  readonly seed: number;
  size = 1;
  d = 0; v = 0.1;
  /** Turn of the body on the sheet: 0 goes in, along `d`; a quarter is along `v`. */
  yaw = INWARD;
  speed = 0;
  phase: number;
  feet: Foot[] = [];
  at: V3 = [0, 0, 0]; front: V3 = [1, 0, 0]; left: V3 = [0, 0, 1]; up: V3 = [0, -1, 0];
  load: Pose["load"] = null;
  /** The load leans, and comes back a little late. */
  sway = 0; #swing = 0;
  bow = 0; turn = 0; clean = 0; t: number;
  greet: Walker | null = null; greets = 0;
  waited = 0;
  /** Seconds of a stop on its way, and to the next one; and of one to clean its feelers. */
  stops = 0; next: number; grooms = 0;
  /** Gives way: to which `v`, and for how long. */
  aside = 0; asideTo = 0.4;
  met = new Map<Walker, number>();
  place!: Place;
  /** It stands at what it came for: hard to push. */
  firm = false;
  constructor(seed: number) { this.seed = seed; this.random = chance(seed * 97 + 5); this.phase = this.random(); this.t = this.random() * 9; this.next = 1 + this.random() * 5; }
  /** Points of the body before and behind its middle. */
  tip(x: number): V3 { return add(this.at, this.front, x * this.size); }
  pose(color: number[], green: number[], fine: boolean): Pose {
    const { kind, size, at, front, left, up, t, seed, bow, turn, clean, load, sway } = this;
    return { kind, color, size, at, front, left, up, t, seed, bow, turn, clean, load, sway, green, fine, feet: this.feet.map((f) => f.p), greet: this.greets > 0 && this.greet ? this.greet.tip(34) : null };
  }

  /** Puts the body and all feet where it is now. */
  settle(): void {
    this.place = this.road.place(this.d, this.v);
    this.#frame(1);
    this.feet = LEGS.map((_, i) => { const p = this.#foothold(i, 0); return { p, from: p, up: false }; });
  }
  /** The same place on another way: the feet stay where they are. */
  protected onto(): void {
    this.place = this.road.place(this.d, this.v);
    this.yaw = Math.atan2(dot(this.front, this.place.over), dot(this.front, this.place.along));
    this.aside = 0;
  }
  #near(x: number, y: number): V3 {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), { place: { perD, perV }, road } = this, h = y * road.hand;
    return road.point(clamp(this.d + (x * c - h * s) / perD, 0, road.length), clamp(this.v + (x * s + h * c) / perV, 0.012, road.edge(this.d)));
  }
  #foothold(leg: number, ahead: number): V3 { const [x, y] = LEGS[leg].rest; return this.#near(x * this.size + ahead, y * this.size); }
  #frame(k: number): void {
    const { along, over, p, up } = this.place, c = Math.cos(this.yaw), s = Math.sin(this.yaw), S = this.size;
    // the body lies over the ground of its feet, so it goes over a bend and does not cut into it
    const a = this.#near(27 * S, 0), b = this.#near(-30 * S, 0), l = this.#near(0, 22 * S), r = this.#near(0, -22 * S);
    const flat = add([along[0] * c, along[1] * c, along[2] * c], over, s), f = unit(add(unit(sub(a, b)), flat, 0.35)), rolled = unit(cross(f, sub(l, r))), u0 = dot(rolled, up) > 0 ? rolled : up;
    const u = unit(between(this.up, u0, k)), F = unit(add(f, u, -dot(f, u)));
    this.up = u; this.front = F; this.left = cross(u, F);
    const rest = between(p, between(between(a, b, 0.5), between(l, r, 0.5), 0.5), 0.55), out = STANDS * S * (1 + 0.03 * Math.sin(this.phase * 4 * Math.PI)) - Math.max(0, this.bow) * 3 * S;
    this.at = add(rest, u, out);
  }
  /** Walks `dt` seconds at its speed, and moves the feet that are due: a foot on the ground stays where it is. */
  protected walk(dt: number, turned: number): void {
    const { road, place: { perD, perV }, size: S } = this, went = this.speed * dt;
    this.d = clamp(this.d + (went * Math.cos(this.yaw)) / perD, 0, road.length);
    const [low, high] = road.reach(this.d), v = this.v + (went * Math.sin(this.yaw)) / perV;
    this.v = v < low ? Math.min(low, v + dt * 0.5) : v > high ? Math.max(high, v - dt * 0.5) : v; // where the roof begins it comes down, and does not jump
    this.place = road.place(this.d, this.v);
    this.#frame(nearing(dt, 9));
    const down = this.load === "leaf" ? DOWN_LOADED : DOWN, hangs = this.feet.some((f) => f.up), late = !hangs && LEGS.some((_, i) => long(sub(this.feet[i].p, this.#foothold(i, 0))) > STEP * 0.62 * S);
    this.phase += Math.max((Math.abs(went) + Math.abs(turned) * 24 * S) / (STEP * S), (hangs || late ? 1.7 : 0) * dt);
    this.feet.forEach((foot, i) => {
      const u = (((this.phase + LEGS[i].set * 0.5) % 1) + 1) % 1;
      if (u < down) { foot.up = false; return; }
      if (!foot.up) { foot.up = true; foot.from = foot.p; }
      const k = (u - down) / (1 - down), to = this.#foothold(i, this.speed > 6 * S ? STEP * S * down * 0.5 : 0);
      foot.p = k > 0.96 ? to : add(between(foot.from, to, soft(k, 0, 1)), this.up, Math.sin(Math.PI * k) * 7 * S);
    });
    const pull = clamp(turned / dt, -3, 3) * 0.16 + Math.sin(this.phase * 2 * Math.PI) * 0.1 * Math.min(1, this.speed / (50 * S));
    this.#swing += ((pull - this.sway) * 34 - this.#swing * 5) * dt; this.sway += this.#swing * dt;
  }

  /** To a place on its way: near it straight, far from it along the lane it likes. `pace`: units in a second. `near`: units, where it is there. */
  protected go(to: { d: number; v: number; near: number }, lane: number, pace: number, all: Walker[], dt: number): boolean {
    const { place: { perD, perV }, size: S } = this, gd = (to.d - this.d) * perD, gv = (to.v - this.v) * perV, left = Math.hypot(gd, gv) / S;
    if (left < to.near) return true;
    let way = Math.abs(gd) > 100 * S ? Math.atan2(clamp(((lane - this.v) * perV) / S, -100, 100), Math.sign(gd) * 92) : Math.atan2(gv, gd);
    // starts, stops, and never one speed: it hesitates more with nothing to carry
    this.next -= dt; this.stops -= dt;
    if (this.next < 0 && this.stops <= 0) {
      const heavy = this.load === "leaf", next = this.random;
      this.stops = 0.2 + next() * (heavy ? 0.3 : 0.7); this.next = this.stops + (heavy ? 6 : 3.4) * (0.5 + next() * 1.3);
      if (!this.load && next() < 0.24 && !all.some((o) => o !== this && long(sub(o.at, this.at)) < 110 * S)) this.grooms = this.stops = 2 + next() * 1.2;
    }
    let want = this.stops > 0 ? 0 : pace * (this.load === "leaf" ? 0.72 : 1) * (0.86 + 0.2 * Math.sin(this.t * 0.8 + this.seed) + 0.1 * Math.sin(this.t * 2.3 + this.seed * 3)) * Math.sqrt(soft(left, 2, 40));
    const seen = this.#minds(all, way, want);
    // who waited long enough for the others squeezes past them
    this.waited = seen.want < 8 && want > 8 ? this.waited + dt : Math.max(0, this.waited - dt * (this.waited > 1.6 ? 1.2 : 4));
    if (this.waited < 1.6) want = seen.want;
    way = seen.way;
    this.#move(way, want, 0, dt);
    return false;
  }
  /** Stays there, turned to `way` when it is given. */
  protected stay(bow: number, dt: number, way = this.yaw): void { this.#move(way, 0, bow, dt); }
  #move(way: number, want: number, bow: number, dt: number): void {
    const S = this.size;
    if (this.greets > 0) { want = 0; if (this.greet) { const w = sub(this.greet.tip(20), this.at); way = Math.atan2(dot(w, this.place.over), dot(w, this.place.along)); } }
    const off = Math.atan2(Math.sin(way - this.yaw), Math.cos(way - this.yaw)), most = (this.load === "leaf" ? 2.2 : 3.6) * dt * (want < 5 ? 0.6 : 1), turned = Math.abs(off) < 0.03 ? 0 : clamp(off * nearing(dt, 5), -most, most);
    this.yaw += turned;
    want *= clamp(Math.cos(off) * 1.25, 0.1, 1) * S;
    this.speed += (want - this.speed) * nearing(dt, want < this.speed ? 8 : 3.6);
    if (this.speed < 0.8 * S && !want) this.speed = 0;
    this.bow += (bow - this.bow) * nearing(dt, 6);
    this.turn += (clamp(off * 0.5, -0.5, 0.5) + (want < 5 * S && this.greets <= 0 && this.bow < 0.4 ? 0.3 * Math.sin(this.t * 0.7 + this.seed) : 0) - this.turn) * nearing(dt, 4);
    this.clean += (+(this.grooms > 0.3 && this.speed < 4 * S) - this.clean) * nearing(dt, 5);
    this.walk(dt, turned);
  }
  protected ages(dt: number): void { this.t += dt; this.greets -= dt; this.aside -= dt; this.grooms -= dt; if (this.greets <= 0) this.greet = null; }

  /** Who is before it: goes round who stands, waits behind who is slower, touches who comes, and then the empty one gives way. */
  #minds(all: Walker[], way: number, want: number): { want: number; way: number } {
    const { place: { along, over, perV, up }, size: S } = this, [low, high] = this.road.reach(this.d), c = Math.cos(way), s = Math.sin(way), ahead = add([along[0] * c, along[1] * c, along[2] * c], over, s), beside = cross(up, ahead);
    const round = (o: number, side: number, wide: number) => { const v = this.v + o / perV, to = v + (side * wide) / perV; return clamp(to < low || to > high ? v - (side * wide) / perV : to, low, high); };
    for (const o of all) {
      if (o === this) continue;
      const w = sub(o.at, this.at), x = dot(w, ahead), reach = 42 * (S + o.size), wide = 27 * (S + o.size);
      if (x < 0 || x > reach * 1.9) continue;
      const y = dot(w, beside);
      if (Math.abs(y) > wide * 1.3 || Math.abs(dot(w, up)) > reach) continue;
      const facing = dot(o.front, ahead), smaller = o.size < S * 0.65 || S < o.size * 0.65, off = dot(w, over);
      if (facing < -0.3) {
        if (x < reach * 1.12 && this.t - (this.met.get(o) ?? -99) > 14 && this.greets <= 0 && o.greets <= 0 && !smaller) this.touch(o, 0.5 + this.random() * 0.5);
        const gives = this.load !== "leaf" && (o.load === "leaf" || Math.cos(way) < 0 || o.speed < 2 * o.size);
        if (gives && this.aside < 1) { this.aside = 2.6; this.asideTo = round(off, off > 0 ? -1 : 1, wide * 1.35); }
        if (x < reach * 1.2 && Math.abs(y) < wide * 0.8) want *= gives ? 0.45 : 0.6;
      } else if (Math.abs(y) < wide * 0.8 && x > reach * 0.35) {
        if (o.speed > 10 * o.size || o.greets > 0) want = Math.min(want, (o.speed / S) * clamp((x - reach * (this.load === "leaf" ? 0.95 : 0.7)) / (reach * 0.4), 0, 1.3));
        else if (this.aside < 0.4 && this.greets <= 0) { this.aside = 1.6; this.asideTo = round(off, off > 0 ? -1 : 1, wide * 1.3); }
      }
    }
    if (this.aside > 0 && Math.abs(Math.cos(way)) > 0.2) way = Math.atan2(clamp(((this.asideTo - this.v) * perV) / S, -86, 86), Math.sign(Math.cos(way)) * 64);
    return { want, way };
  }
  /** Both stop, feelers together. */
  touch(o: Walker, seconds: number): void {
    this.greets = o.greets = seconds; this.greet = o; o.greet = this;
    this.met.set(o, this.t); o.met.set(this, o.t);
    for (const q of [this, o]) if (q.load === "leaf") q.aside = 0;
  }
}

/** Bodies are not walked through. The one that carries hardly moves; feet follow by themselves. */
export function apart(all: Walker[], dt: number): void {
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j], S = a.size + b.size;
    if (Math.abs(a.at[0] - b.at[0]) > 52 * S || long(sub(a.at, b.at)) > 52 * S) continue;
    let best: V3 = [0, 0, 0], least = 1e9;
    for (const x of [30, 4, -20, -42]) for (const y of [30, 4, -20, -42]) { const w = sub(b.tip(y), a.tip(x)), l = long(w); if (l < least) { least = l; best = w; } }
    const room = 14.5 * S - least;
    if (room <= 0) continue;
    const heavy = (o: Walker) => (o.load === "leaf" ? 4 : 1) * (o.firm ? 3 : 1) * o.size ** 2, k = heavy(b) / (heavy(a) + heavy(b)), most = 240 * dt;
    for (const [o, share, sign] of [[a, k, -1], [b, 1 - k, 1]] as const) {
      const { along, over, perD, perV } = o.place, push = Math.min(most * o.size, room * 0.5) * share * sign, w = unit(best), side = dot(w, over), [low, high] = o.road.reach(o.d);
      // to the side rather than back and forth
      o.d = clamp(o.d + (push * dot(w, along) * 0.7) / perD, 0, o.road.length);
      o.v = clamp(o.v + (push * (Math.abs(side) < 0.35 ? (a.seed < b.seed ? 0.8 : -0.8) : side)) / perV, Math.min(low, o.v), Math.max(high, o.v));
    }
  }
}
