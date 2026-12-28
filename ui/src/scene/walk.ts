/** How an ant goes along a tunnel or across a chamber. No drawing. */
import { chance, clamp, lerp, type Point } from "./math.ts";

/** A foot holds the ground for DUTY of each step and goes STRIDE each way: CYCLE is the ground of one whole step, so feet do not slide. */
export const STRIDE = 11, DUTY = 0.62, CYCLE = (2 * STRIDE) / DUTY;

export class Path {
  readonly length: number;
  readonly #points: Point[];
  readonly #sums: number[] = [0];
  constructor(points: Point[]) {
    this.#points = points;
    for (let i = 1; i < points.length; i++) this.#sums.push(this.#sums[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    this.length = this.#sums.at(-1)!;
  }
  point(d: number): Point {
    d = clamp(d, 0, this.length);
    let a = 0, b = this.#sums.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (this.#sums[m] <= d) a = m; else b = m; }
    const k = (d - this.#sums[a]) / (this.#sums[b] - this.#sums[a] || 1);
    return [lerp(this.#points[a][0], this.#points[b][0], k), lerp(this.#points[a][1], this.#points[b][1], k)];
  }
  /** The point, and the slope felt by a body that reaches `reach` each way. */
  at(d: number, reach: number): [x: number, y: number, angle: number] {
    const [x0, y0] = this.point(d - reach), [x1, y1] = this.point(d + reach), [x, y] = this.point(d);
    return [x, y, Math.atan2(y1 - y0, x1 - x0)];
  }
}

type Way = { from: number; to: number; size: number; speed: number; seed: number; way: 1 | -1 };
/** Who only passes: goes to and fro between two points, rests long, and just mirrors to turn. */
export class Walker {
  at: number;
  phase = 0;
  still = 0;
  /** -1 to 1: the side it faces. */
  dir: number;
  #wait = 0;
  #until: number;
  #next: () => number;
  #way: 1 | -1;
  #speed = 0;
  readonly o: Way;
  constructor(o: Way) {
    this.o = o;
    this.#way = this.dir = o.way;
    this.#next = chance(o.seed * 17 + 3);
    this.at = lerp(o.from, o.to, this.#next());
    this.#until = 1 + this.#next() * 4;
  }
  step(dt: number, t: number): void {
    const { from, to, size, speed, seed } = this.o;
    this.#until -= dt;
    if (this.#wait > 0) this.#wait -= dt;
    else if (this.#until < 0) {
      this.#wait = (0.5 + this.#next() * 1.5) * 4;
      this.#until = this.#wait + 1.5 + this.#next() * 2;
    }
    const stop = this.#wait > 0, want = stop ? 0 : speed * (0.82 + 0.3 * Math.sin(t * 0.8 + seed));
    this.#speed += (want - this.#speed) * Math.min(1, dt * (stop ? 9 : 4));
    this.still += (+stop - this.still) * Math.min(1, dt * 6);
    const go = this.#speed * dt * clamp(Math.abs(this.dir), 0, 1);
    this.at += go * this.#way;
    this.phase += go / (CYCLE * size);
    if (this.at > to) { this.at = to; this.#way = -1; }
    if (this.at < from) { this.at = from; this.#way = 1; }
    this.dir += clamp(this.#way - this.dir, -dt * 6, dt * 6);
  }
}
