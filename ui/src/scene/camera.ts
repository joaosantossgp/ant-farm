/** Where the land is looked at from: x, y of the middle of the window, `z` pixels for each unit of the land. */
import { clamp, nearing, type Point } from "./math.ts";
import { FEW } from "./places.ts";
import type { Margin } from "./types.ts";

export type Eye = { x: number; y: number; z: number };
export type Rect = [left: number, top: number, right: number, bottom: number];
/** The name and card of a project are read from here on; the wheel stops at MOST. */
export const NEAR = [2, 2.55] as const, MOST = 3.2;
/** How far the land may be moved off its place, at the most, as a share of the free part of the window. */
const LOOSE = 0.46;
/** The cards are open from here on. */
const CARDS = 2.3;
/** Room around the mouths for the names, in units of the land; and for the cards, in pixels, next to their own size. */
const NAMES = [74, 44, 74, 52] as const, AROUND = { left: 60, right: 76, tall: 36 };

type Flight = { from: Eye; to: Eye; way(s: number): [along: number, width: number]; t: number; lasts: number };

export class Camera {
  eye: Eye = { x: 0, y: 0, z: 1 };
  width = 1;
  height = 1;
  /** The mouths farthest out, how many there are, and the size a card takes. */
  mouths: Rect = [-1, -1, 1, 1];
  count = 0;
  card = { width: 0, height: 0 };
  margin: Margin = { left: 0, top: 0, right: 0, bottom: 0 };
  /** With little motion every move is over at once. */
  still = false;
  /** Held by the pointer. */
  held = false;
  #flight: Flight | null = null;
  #zoom: { z: number; X: number; Y: number } | null = null;
  #glide: Point | null = null;

  get free() {
    const { left, top, right, bottom } = this.margin;
    return { left, top, width: Math.max(200, this.width - left - right), height: Math.max(120, this.height - top - bottom) };
  }
  get moving(): boolean { return !!(this.#flight || this.#zoom || this.#glide || this.held) || this.#outside(); }
  toWindow(x: number, y: number, eye = this.eye): Point { return [this.width / 2 + (x - eye.x) * eye.z, this.height / 2 + (y - eye.y) * eye.z]; }
  #toLand(X: number, Y: number, eye = this.eye): Point { return [eye.x + (X - this.width / 2) / eye.z, eye.y + (Y - this.height / 2) / eye.z]; }

  /** Puts a point of the land in the middle of the free part of the window. */
  center(x: number, y: number, z: number): Eye {
    const f = this.free;
    return { x: x - (f.left + f.width / 2 - this.width / 2) / z, y: y - (f.top + f.height / 2 - this.height / 2) / z, z };
  }
  /** All of the land: few projects with their cards open when those fit, or else every project with its name. */
  #all(): { box: Rect; z: number } {
    const [a, b, c, d] = this.mouths, f = this.free;
    if (this.count && this.count <= FEW) {
      const { left } = AROUND, right = this.card.width + AROUND.right, tall = this.card.height / 2 + AROUND.tall;
      const z = Math.min(NEAR[1], (f.width - left - right) / Math.max(1, c - a), (f.height - tall * 2) / Math.max(1, d - b));
      if (z >= CARDS) return { box: [a - left / z, b - tall / z, c + right / z, d + tall / z], z };
    }
    const box: Rect = [a - NAMES[0], b - NAMES[1], c + NAMES[2], d + NAMES[3]];
    return { box, z: Math.min(f.width / (box[2] - box[0]), f.height / (box[3] - box[1]), clamp(NEAR[0] - (this.count - FEW) * 0.1, 1.5, NEAR[0])) };
  }
  /** What has to be seen when all of the land is. */
  get box(): Rect { return this.#all().box; }
  whole(): Eye { const { box: [a, b, c, d], z } = this.#all(); return this.center((a + c) / 2, (b + d) / 2, z); }
  get isWhole(): boolean { return Math.abs(Math.log(this.ahead().z / this.whole().z)) < 0.01; }
  /** Farther than all of the land: the window grew, or there is less to see. */
  get isTooFar(): boolean { return this.ahead().z < this.whole().z; }
  /** Where to look from after a while away: the same place, or all of the land for `null` and for what is now too far. */
  back(eye: Eye | null): Eye { const whole = this.whole(); return eye && eye.z > whole.z ? this.within(eye) : whole; }
  /** Keeps some land in sight. The nearer, the freer; seen whole, it sits in the middle. */
  within(eye: Eye): Eye {
    const [a, b, c, d] = this.box, f = this.free, near = eye.z / this.whole().z;
    const axis = (at: number, side: number, from: number, to: number, start: number, size: number) => {
      const long = (to - from) * eye.z, slack = clamp(near - 1, 0, LOOSE) * size, middle = (size - long) / 2, edge = side / 2 + (from - at) * eye.z - start;
      return at + (edge - clamp(edge, Math.min(size - long, middle) - slack, Math.max(0, middle) + slack)) / eye.z;
    };
    return { x: axis(eye.x, this.width, a, c, f.left, f.width), y: axis(eye.y, this.height, b, d, f.top, f.height), z: eye.z };
  }
  /** All that the window may show, wherever the camera stops. The farthest are seen from as far as it goes, and from where `within` gives no more room. */
  get reach(): Rect {
    const { z } = this.whole(), stops = [z, Math.min(MOST, z * (1 + LOOSE))].flatMap((near) => [-1e6, 1e6].map((far) => this.within({ x: far, y: far, z: near })));
    const ends = (way: 1 | -1) => [stops.map((e) => e.x + (way * this.width) / 2 / e.z), stops.map((e) => e.y + (way * this.height) / 2 / e.z)], [lefts, tops] = ends(-1), [rights, bottoms] = ends(1);
    return [Math.min(...lefts), Math.min(...tops), Math.max(...rights), Math.max(...bottoms)];
  }
  /** Whether the window may now show more than `had`, a `reach` of before. */
  seesPast(had: Rect): boolean { const [a, b, c, d] = this.reach; return a < had[0] || b < had[1] || c > had[2] || d > had[3]; }
  #outside(): boolean { const b = this.within(this.eye); return Math.hypot(b.x - this.eye.x, b.y - this.eye.y) * this.eye.z > 0.3; }

  halt(): void { this.#flight = this.#zoom = this.#glide = null; }
  jump(eye: Eye): void { this.halt(); this.eye = { ...eye }; }
  /** `factor` times nearer, with the point under X, Y kept in its place. */
  zoom(factor: number, X = this.free.left + this.free.width / 2, Y = this.free.top + this.free.height / 2): void {
    const z = clamp((this.#zoom?.z ?? this.#flight?.to.z ?? this.eye.z) * factor, this.whole().z, MOST);
    this.#flight = this.#glide = null;
    this.#zoom = { z, X, Y };
    if (this.still) this.jump(this.ahead());
  }
  push(dx: number, dy: number): void {
    this.#flight = this.#glide = this.#zoom = null;
    this.eye.x -= dx / this.eye.z;
    this.eye.y -= dy / this.eye.z;
    if (this.still && !this.held) this.jump(this.within(this.eye));
  }
  /** Goes on a little after the hand lets go, in pixels each second. */
  glide(vx: number, vy: number): void {
    if (this.still) this.jump(this.within(this.eye));
    else if (Math.hypot(vx, vy) > 60) this.#glide = [vx, vy];
  }
  /** A flight that rises a little when the way is long, so the land passes at an even pace (van Wijk and Nuij). */
  fly(to: Eye, ms?: number): void {
    if (this.still) return this.jump(to);
    this.halt();
    const from = { ...this.eye }, w0 = this.width / from.z, w1 = this.width / to.z, d = Math.hypot(to.x - from.x, to.y - from.y), R = 1.25, S = Math.log(w1 / w0);
    let way: Flight["way"], long: number;
    if (d < 1) { long = Math.abs(S) / R; way = (s) => [s, w0 * Math.exp(S * s)]; }
    else {
      const b0 = (w1 * w1 - w0 * w0 + R ** 4 * d * d) / (2 * w0 * R * R * d), b1 = (w1 * w1 - w0 * w0 - R ** 4 * d * d) / (2 * w1 * R * R * d), r0 = -Math.asinh(b0);
      long = (-Math.asinh(b1) - r0) / R;
      way = (s) => { const e = R * long * s + r0; return [(w0 / (R * R * d)) * (Math.cosh(r0) * Math.tanh(e) - Math.sinh(r0)), (w0 * Math.cosh(r0)) / Math.cosh(e)]; };
    }
    this.#flight = { from, to: { ...to }, way, t: 0, lasts: (ms ?? clamp(Math.abs(long) * 420, 320, 850)) / 1000 };
  }
  /** Where the move that goes on will end. */
  ahead(): Eye {
    if (this.#flight) return this.#flight.to;
    if (this.#zoom) {
      const { z, X, Y } = this.#zoom, [x, y] = this.#toLand(X, Y);
      return this.within({ x: x - (X - this.width / 2) / z, y: y - (Y - this.height / 2) / z, z });
    }
    if (this.#glide) return this.within({ x: this.eye.x - this.#glide[0] / 5 / this.eye.z, y: this.eye.y - this.#glide[1] / 5 / this.eye.z, z: this.eye.z });
    return this.eye;
  }
  move(dt: number): void {
    const eye = this.eye, f = this.#flight;
    if (f) {
      f.t = Math.min(1, f.t + dt / f.lasts);
      const [along, width] = f.way(f.t * f.t * (3 - 2 * f.t));
      if (f.t < 1) this.eye = { x: f.from.x + (f.to.x - f.from.x) * along, y: f.from.y + (f.to.y - f.from.y) * along, z: this.width / width };
      else this.jump(f.to);
      return;
    }
    if (this.#zoom) {
      const { z, X, Y } = this.#zoom, [x, y] = this.#toLand(X, Y), d = Math.log(z / eye.z);
      eye.z = Math.abs(d) < 0.0012 ? z : eye.z * Math.exp(d * nearing(dt, 17));
      eye.x = x - (X - this.width / 2) / eye.z;
      eye.y = y - (Y - this.height / 2) / eye.z;
      if (eye.z === z) this.#zoom = null;
    }
    if (this.#glide) {
      const [vx, vy] = this.#glide, slow = Math.exp(-dt * 5);
      eye.x -= (vx * dt) / eye.z;
      eye.y -= (vy * dt) / eye.z;
      this.#glide = Math.hypot(vx, vy) * slow < 6 ? null : [vx * slow, vy * slow];
    }
    if (this.held) return;
    const back = this.within(eye), k = nearing(dt, 11);
    eye.x += (back.x - eye.x) * k;
    eye.y += (back.y - eye.y) * k;
  }
}
