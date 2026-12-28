/** The way of one task: from behind the brow of the hill, over the ground, down the tunnels that are there already, and
 * along the edge of its chamber to the floor. Pure: no drawing and no clock. */
import { clamp, lerp, soft, type Point } from "./math.ts";
import { rim, surface } from "./nestGround.ts";
import type { NestPlan, Room, Tunnel } from "./nestPlaces.ts";

/** From one point of the way to another, by the ground walked from behind the hill. */
export type Stretch = [from: number, to: number];
/** `roll`: 1 with the feet at the left of who walks down, -1 at the right, and between them while it goes from one wall to the other. */
export type Stand = { x: number; y: number; angle: number; roll: number };

const STEP = 4;
/** On the ground, counted from the mouth: two places for scouts, and then the brow, behind which nobody is seen. */
const SCOUTS = 2, NEAR = 34, PLACE = 56, BROW = NEAR + SCOUTS * PLACE + 14, SINKS = 56, DEEP = 46;
/** Feet do not go down to the last of the air: the walls are drawn a little uneven. */
const FEET = 0.84;
/** The size at which an ant with its leaf still fits between two walls, for each pixel of half the width. */
const FITS = 0.035;

/** A point of the middle of a tunnel. `r`: half its width there, 0 where the way is not a tunnel. */
type Mid = { x: number; y: number; r: number };
const nearest = (line: Point[], [x, y]: Point) => line.reduce((best, p, i) => { const d = Math.hypot(p[0] - x, p[1] - y); return d < best.d ? { d, i } : best; }, { d: Infinity, i: 0 });
const slope = (points: { x: number; y: number }[], i: number, reach: number): Point => {
  const a = points[Math.max(0, i - reach)], b = points[Math.min(points.length - 1, i + reach)], L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return [(b.x - a.x) / L, (b.y - a.y) / L];
};
/** Each value as the mean of its neighbours. */
const even = (values: number[], reach: number) => values.map((_, i) => { let sum = 0, n = 0; for (let j = Math.max(0, i - reach); j <= Math.min(values.length - 1, i + reach); j++, n++) sum += values[j]; return sum / n; });

/** The middle of the tunnels, from the mouth to the door: each one begins at a point of the one before. */
function shafts(plan: NestPlan, room: Room): Mid[] {
  const cut = (t: Tunnel, last: number) => t.line.slice(0, last + 1).map(([x, y], i): Mid => ({ x, y, r: lerp(t.from, t.to, i / (t.line.length - 1)) }));
  let way = cut(room.branch, room.branch.line.length - 1), from: Tunnel = room.branch;
  for (let i = 0; i < plan.tunnels.length && from.line[0][0] !== plan.mouth; i++) {
    const start = from.line[0], others = plan.tunnels.filter((t) => t !== from).map((t) => ({ t, ...nearest(t.line, start) }));
    if (!others.length) break;
    const next = others.reduce((a, b) => (b.d < a.d ? b : a));
    way = [...cut(next.t, next.i), ...way.slice(1)];
    from = next.t;
  }
  return way;
}

/** The main tunnel, from the mouth down to where it leaves the window. */
function depths(plan: NestPlan): Mid[] {
  const main = plan.tunnels.find((t) => t.line[0][0] === plan.mouth)!;
  return main.line.map(([x, y], i): Mid => ({ x, y, r: lerp(main.from, main.to, i / (main.line.length - 1)) }));
}
/** The three ways there are in a nest: from the ground into a chamber, from the ground to the deep, and from the deep into a chamber. */
export type Ways = { ground: Road; deep: Road; under: Road };
export function waysOf(plan: NestPlan, room: Room, sky: number, out: Out): Ways {
  const down = depths(plan), into = shafts(plan, room), fork = into.findIndex((p, i) => p.x !== down[i]?.x || p.y !== down[i]?.y);
  return { ground: new Road(plan, room, sky, out), deep: new Road(plan, null, sky, out, down), under: new Road(plan, room, sky, null, [...down.slice(fork - 1).reverse(), ...into.slice(fork)]) };
}

/** On which wall the feet are, so that nobody hangs from a ceiling: the cheapest order of walls, where each change costs.
 * `first`: the wall next to the ground it comes from; 0 when it does not come from there. */
function walls(mids: Mid[], first: 1 | -1 | 0): (1 | -1)[] {
  const change = 5, back: [number, number][] = [];
  let cost = [first < 0 ? 30 : 0, first > 0 ? 30 : 0];
  mids.forEach((_, i) => {
    const [dx] = slope(mids, i, 2), hangs = [1, -1].map((s) => (Math.max(0, -s * dx - 0.2) ** 2) * STEP), from = [cost[1] + change < cost[0] ? 1 : 0, cost[0] + change < cost[1] ? 0 : 1];
    back.push(from as [number, number]);
    cost = [0, 1].map((k) => cost[from[k]] + (from[k] === k ? 0 : change) + hangs[k]);
  });
  let k = cost[0] < cost[1] ? 0 : 1;
  const out: (1 | -1)[] = [];
  for (let i = mids.length - 1; i >= 0; i--) { out[i] = k ? -1 : 1; k = back[i][k]; }
  return out;
}

/** The way begins `far` out on the ground, at the right (1) or the left (-1) of the mouth, in the open and with no brow. */
export type Out = { dir: 1 | -1; far: number };

export class Road {
  readonly length: number;
  /** Up to here it is behind the hill, and nobody sees it. */
  readonly brow: number;
  /** Where each kind works. The door is in the side tunnel. */
  readonly scouts: Stretch[];
  readonly door: Stretch;
  readonly floor: Stretch;
  /** 1 when the chamber is entered to the right, -1 to the left. */
  readonly side: 1 | -1;
  /** For each STEP of ground: the feet, the feet on the other wall, the wall, how much of a tunnel it is, and the size that fits. */
  #feet: Point[]; #across: Point[]; #walls: number[]; #tunnel: number[]; #fits: number[];
  #inside: Stretch;
  #end: number;

  /** `sky`: how far up the ground may be seen, under what the page has there. `out`: null does not touch the ground, and
   * without it the way comes from behind the brow. `room`: null ends in the tunnel. */
  constructor(plan: NestPlan, room: Room | null, sky = 0, out?: Out | null, tunnel?: Mid[]) {
    const { mouth } = plan, dir = out?.dir ?? 1, end = out?.far ?? BROW + SINKS, high = surface(plan, mouth);
    const over: Mid[] = [];
    if (out !== null) for (let off = end; off > plan.tunnels[0].from + 3; off -= STEP) over.push({ x: mouth + dir * off, y: surface(plan, mouth + dir * off) + (out ? 0 : soft(off, BROW, BROW + SINKS) * DEEP), r: 0 });
    // the same steps everywhere, so that a mean of neighbours is a mean of ground
    const down = evenly((tunnel ?? shafts(plan, room!)).filter((p) => p.y > high + 5)), on = walls(down, out === null ? 0 : dir > 0 ? -1 : 1), side = this.side = on.at(-1)!;
    const wall = even(even(on, 3), 2), foot = (p: Mid, i: number, s: number): Point => { const [dx, dy] = slope(down, i, 2); return [p.x - dy * p.r * FEET * s, p.y + dx * p.r * FEET * s]; };
    const near = down.map((p, i) => foot(p, i, wall[i])), far = down.map((p, i) => foot(p, i, -wall[i]));
    // along the edge of the chamber: from the point where the tunnel lets it in, down, and over most of the floor
    const edge = room ? rim(room).slice(0, 56) : [], start = nearest(edge, near.at(-1)!).i, into: Point[] = [];
    for (let k = 0, i = start; room && k < 56; k++, i = (i - side + 56) % 56) {
      const [x, y] = edge[i];
      if (y >= near.at(-1)![1] - 1 || Math.abs(x - room.x) > room.half * 0.5) into.push([x, y - 1]);
      if (y > room.floor - 3 && (x - room.x) * side > room.half * (out === undefined ? 0.5 : 0.76)) break;
    }
    const all = [
      ...over.map(({ x, y }) => ({ x, y, X: x, Y: y, wall: -dir, tunnel: 0, r: 0, part: 0 })),
      ...down.map(({ r }, i) => ({ x: near[i][0], y: near[i][1], X: far[i][0], Y: far[i][1], wall: wall[i], tunnel: 1, r, part: 1 })),
      ...into.map(([x, y]) => ({ x, y, X: x, Y: y, wall: side, tunnel: 0, r: 0, part: 2 })),
    ];
    const way = evenly(all), of = (pick: (p: (typeof way)[number]) => number, reach = 2) => even(way.map(pick), reach), pair = (a: number[], b: number[]) => a.map((x, i): Point => [x, b[i]]);
    this.length = (way.length - 1) * STEP;
    this.#feet = pair(of((p) => p.x), of((p) => p.y));
    this.#across = pair(of((p) => p.X), of((p) => p.Y));
    this.#walls = of((p) => p.wall, 0);
    this.#tunnel = of((p) => +(p.part === 1), 3);
    const last = down.at(-1)!.r, free = way.map((p) => (p.part === 0 ? clamp((high - sky) / 78, 0.2, out === undefined ? 0.44 : 0.6) : (p.part === 1 ? p.r || last : last) * FITS));
    this.#fits = even(free.map((_, i) => Math.min(...free.slice(Math.max(0, i - 4), i + 5))), 4);
    const at = (test: (p: (typeof way)[number]) => boolean) => Math.max(0, way.findIndex(test)) * STEP, ground = (off: number) => at((p) => (p.x - mouth) * dir <= off);
    this.brow = out === undefined ? ground(BROW + SINKS * 0.72) : 0;
    this.#end = end;
    this.scouts = Array.from({ length: SCOUTS }, (_, i) => [ground(NEAR + (i + 1) * PLACE - 10), ground(NEAR + i * PLACE + 10)]);
    this.door = this.floor = [this.length, this.length];
    this.#inside = [this.length, this.length + 1];
    if (!room) return;
    const door = at((p) => p.part === 2), middle = at((p) => p.part === 2 && p.y > room.floor - 3 && (p.x - room.x) * side >= 0), reach = room.half * 0.24;
    this.floor = [middle - reach, Math.min(this.length, middle + reach)];
    this.#inside = [door - 4, Math.max(door + 8, middle - reach * 0.9)];
    // out of the way of who goes on down, and not yet in the chamber
    const { from: thick } = room.branch, first = nearest(this.#feet.slice(0, door / STEP), room.branch.line[0]).i * STEP, body = 50 * this.size(door - 12, 1);
    this.door = [Math.min(door - 6, first + thick * 2 + body), door - 6];
  }
  /** A point of the ground, `off` pixels from the mouth. The ground is nearly flat, so a pixel to the side is a pixel walked. */
  onGround(off: number): number { return Math.max(0, this.#end - off); }
  /** The ground walked to the point of the way that is nearest to this one. */
  nearest(x: number, y: number): number { return nearest(this.#feet, [x, y]).i * STEP; }
  /** Where on the floor a point `off` pixels from the middle is. */
  onFloor(off: number): number { return (this.floor[0] + this.floor[1]) / 2 + off * this.side; }
  /** `fits` in the tunnels, on the way to `whole`, the size it has in its chamber. */
  size(d: number, whole: number): number { return lerp(Math.min(whole, mix(this.#fits, d)), whole, soft(d, ...this.#inside)); }
  /** How much of a tunnel there is round it: 0 on the ground and in the chamber. */
  tunnel(d: number): number { return mix(this.#tunnel, d); }
  /** `lane`: 1 on its own wall, -1 on the other one. `reach`: of its body, to each side. */
  at(d: number, lane: number, reach: number): Stand {
    const other = ((1 - lane) / 2) * this.tunnel(d), [x, y] = dot(this.#feet, d), [X, Y] = dot(this.#across, d);
    const [ax, ay] = dot(this.#feet, d - reach), [bx, by] = dot(this.#feet, d + reach), roll = mix(this.#walls, d) * (1 - 2 * other), s = roll < 0 ? -1 : 1;
    return { x: lerp(x, X, other), y: lerp(y, Y, other), angle: Math.atan2(s * (by - ay), s * (bx - ax)), roll };
  }
}

const cell = (d: number, n: number): [number, number] => { const q = clamp(d / STEP, 0, n - 1), i = Math.min(n - 2, Math.floor(q)); return [i, q - i]; };
const mix = (values: number[], d: number) => { const [i, k] = cell(d, values.length); return lerp(values[i], values[i + 1], k); };
const dot = (points: Point[], d: number): Point => { const [i, k] = cell(d, points.length); return [lerp(points[i][0], points[i + 1][0], k), lerp(points[i][1], points[i + 1][1], k)]; };
/** The same line with a point at each STEP of it. What else a point says is that of the one before, or between the two. */
function evenly<T extends { x: number; y: number; r: number }>(points: T[]): T[] {
  const out: T[] = [];
  let left = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], L = Math.hypot(b.x - a.x, b.y - a.y);
    for (; left < L; left += STEP) {
      const k = left / L, p = { ...a };
      for (const key of ["x", "y", "X", "Y", "r", "wall"] as (keyof T)[]) if (key in a && (key !== "r" || (a.r && b.r))) p[key] = lerp(a[key] as number, b[key] as number, k) as T[keyof T];
      out.push(p);
    }
    left -= L;
  }
  out.push(points.at(-1)!);
  return out;
}
