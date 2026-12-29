/** The ways in a nest: over the ground, down the tunnels, and into a chamber to its far end, each one a sheet to walk on. Pure: no drawing and no clock. */
import { even, mixAt, RIB, Sheet, type Mound, type Rib } from "./cave.ts";
import { clamp, lerp, soft, type Point } from "./math.ts";
import { rim, surface } from "./nestGround.ts";
import type { NestPlan, Room, Tunnel } from "./nestPlaces.ts";

/** From one point of the way to another, by the ground walked from its start. */
type Stretch = [from: number, to: number];

/** How far back the ground goes, and a tunnel and a chamber for each pixel of half their width. */
export const GROUND = 76, TUNNEL = 1.7, CHAMBER = 0.64;
/** The ground goes round the edge of the mouth, and does not break there. */
const LIP = 18;

/** A point of the middle of a tunnel. `r`: half its width there. */
type Mid = { x: number; y: number; r: number };
const nearest = (line: Point[], [x, y]: Point) => line.reduce((best, p, i) => { const d = Math.hypot(p[0] - x, p[1] - y); return d < best.d ? { d, i } : best; }, { d: Infinity, i: 0 });
/** A tunnel as it was dug: its walls are a little uneven. `door`: it opens to this at its end. */
function cut({ line, from, to }: Tunnel, last = line.length - 1, door = 0): Mid[] {
  const n = line.length - 1, s = line[0][0] * 0.13;
  return line.slice(0, last + 1).map(([x, y], i): Mid => { const r = lerp(from, to, i / n) * (1 + 0.09 * Math.sin(i * 0.31 + s) + 0.05 * Math.sin(i * 0.83 + s * 2)); return { x, y, r: Math.max(r, lerp(r, door, soft(i, n * 0.45, n))) }; });
}
const branchOf = (room: Room) => cut(room.branch, undefined, room.half * 0.23);

/** The middle of the tunnels, from the mouth to the door: each one begins at a point of the one before. `fork`: where the last one begins. */
function shafts(plan: NestPlan, room: Room): { way: Mid[]; fork: number } {
  let way = branchOf(room), from: Tunnel = room.branch, fork = 0;
  for (let i = 0; i < plan.tunnels.length && from.line[0][0] !== plan.mouth; i++) {
    const start = from.line[0], others = plan.tunnels.filter((t) => t !== from).map((t) => ({ t, ...nearest(t.line, start) }));
    if (!others.length) break;
    const next = others.reduce((a, b) => (b.d < a.d ? b : a)), before = cut(next.t, next.i);
    way = [...before, ...way.slice(1)];
    fork += before.length - +(i > 0); // one point of the two ways is the same
    from = next.t;
  }
  return { way, fork };
}
/** The main tunnel, from the mouth down to where it leaves the window. */
const depths = (plan: NestPlan): Mid[] => cut(plan.tunnels.find((t) => t.line[0][0] === plan.mouth)!);

/** What lies on the floor of a chamber may grow, and all the ways that lead there know it at once. */
export type Bed = { mound: Mound | null };
/** The three ways there are in a nest: from the ground into a chamber, from the ground to the deep, and from the deep into a chamber. */
export type Ways = { ground: Road; deep: Road; under: Road };
export function waysOf(plan: NestPlan, room: Room, out: Out, bed: Bed = { mound: null }): Ways {
  const down = depths(plan), { way, fork } = shafts(plan, room), leaves = way.findIndex((p, i) => p.x !== down[i]?.x || p.y !== down[i]?.y);
  return { ground: new Road(plan, room, out, way, bed, fork), deep: deepOf(plan, out), under: new Road(plan, room, null, [...down.slice(leaves - 1).reverse(), ...way.slice(leaves)], bed) };
}
/** From the ground to the deep. */
export const deepOf = (plan: NestPlan, out: Out): Road => new Road(plan, null, out, depths(plan), { mound: null });
/** The way begins `far` out on the ground, at the right (1) or the left (-1) of the mouth. */
export type Out = { dir: 1 | -1; far: number };
/** The leaves lie where there is more room. */
export const dirOf = ({ left, width, mouth }: NestPlan): Out["dir"] => (mouth < left + width / 2 ? 1 : -1);

/** The same line with a point at each RIB of it. */
function evenly(points: Mid[]): Mid[] {
  const out: Mid[] = [];
  let left = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], L = Math.hypot(b.x - a.x, b.y - a.y);
    for (; left < L; left += RIB) { const k = left / L; out.push({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), r: lerp(a.r, b.r, k) }); }
    left -= L;
  }
  out.push(points.at(-1)!);
  return out;
}
/** A line of `n` points, equally far from each other. */
function spread(points: Point[], n: number): Point[] {
  const sums = [0];
  for (let i = 1; i < points.length; i++) sums.push(sums[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  let j = 0;
  return Array.from({ length: n }, (_, i): Point => {
    const want = (sums.at(-1)! * i) / (n - 1);
    while (j < points.length - 2 && sums[j + 1] < want) j++;
    const k = clamp((want - sums[j]) / (sums[j + 1] - sums[j] || 1), 0, 1);
    return [lerp(points[j][0], points[j + 1][0], k), lerp(points[j][1], points[j + 1][1], k)];
  });
}
const slopeOf = (mids: Mid[], i: number, reach = 3): Point => {
  const a = mids[Math.max(0, i - reach)], b = mids[Math.min(mids.length - 1, i + reach)], L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return [(b.x - a.x) / L, (b.y - a.y) / L];
};
/** The cuts of a tunnel, square to its middle. `hand` 1: `a` is the wall at the left of who sees it from the glass and goes along. */
function ribsOf(mids: Mid[], hand: 1 | -1): Rib[] {
  return mids.map((p, i): Rib => { const [dx, dy] = slopeOf(mids, i), n = p.r * hand; return { a: [p.x + dy * n, p.y - dx * n], b: [p.x - dy * n, p.y + dx * n], deep: p.r * TUNNEL, cave: 1 }; });
}
/** A main tunnel by itself, for who paints it. */
export const tubeOf = (plan: NestPlan, tunnel: Tunnel): Sheet => new Sheet(ribsOf(evenly(cut(tunnel).filter((p) => p.y > surface(plan, plan.mouth) + LIP)), 1), 1);

/** The mouth of a nest, round on both sides, for who paints it: the ways of the ants go over one of them. */
export function throatOf(plan: NestPlan): Sheet {
  const [{ a, b, deep }] = ribsOf(evenly(depths(plan).filter((p) => p.y > surface(plan, plan.mouth) + LIP)), 1), arc = Math.ceil((LIP * 1.6) / RIB) * 2;
  const [L, R] = [a, b].sort((p, q) => p[0] - q[0]), wall = (p: Point, out: number, i: number): Point => { const u = (i / arc) * (Math.PI / 2), x = p[0] + out * LIP; return [lerp(x, p[0], Math.sin(u)), lerp(surface(plan, x), p[1], 1 - Math.cos(u))]; };
  return new Sheet(Array.from({ length: arc + 1 }, (_, i): Rib => ({ a: wall(R, 1, i), b: wall(L, -1, i), deep: lerp(GROUND, deep, soft(i, 0, arc)), cave: soft(i, 0, arc) })), 1);
}

/** On which wall one stands, so that nobody hangs from a ceiling: the cheapest order of walls, where each change costs. 1 is the wall at the
 * right hand of the line. `first`: the one next to the ground it comes from; 0 when it does not come from there. */
function walls(mids: Mid[], first: 1 | -1 | 0): (1 | -1)[] {
  const change = 12, back: [number, number][] = [];
  let cost = [first < 0 ? 30 : 0, first > 0 ? 30 : 0];
  mids.forEach((_, i) => {
    const [dx] = slopeOf(mids, i, 2), hangs = [1, -1].map((s) => Math.max(0, -s * dx - 0.2) ** 2 * RIB), from = [cost[1] + change < cost[0] ? 1 : 0, cost[0] + change < cost[1] ? 0 : 1];
    back.push(from as [number, number]);
    cost = [0, 1].map((k) => cost[from[k]] + (from[k] === k ? 0 : change) + hangs[k]);
  });
  let k = cost[0] < cost[1] ? 0 : 1;
  const out: (1 | -1)[] = [];
  for (let i = mids.length - 1; i >= 0; i--) { out[i] = k ? -1 : 1; k = back[i][k]; }
  return out;
}

export class Road extends Sheet {
  /** Where who watches stands, just inside, and where the others work. */
  readonly door: number;
  readonly floor: Stretch;
  /** 1 when the chamber is entered to the right, -1 to the left. */
  readonly side: 1 | -1;
  /** Where the side tunnel of the chamber begins. */
  readonly fork: number;
  /** In a tree they walk on the walls and the dome of a chamber too. */
  readonly domes: boolean;
  /** For each rib: 0 with the floor at `a`, 1 at `b`; and how steep it is. */
  #floors: number[]; #steep: number[]; #caves: number[];
  #far: number; #middle: number;

  /** `out`: null does not touch the ground. `room`: null ends in the tunnel. `way`: the middle of its tunnels, whose last one begins at `fork`. */
  constructor(plan: NestPlan, room: Room | null, out: Out | null, way: Mid[], bed: Bed, fork = 0) {
    const hand = out?.dir ?? 1, high = surface(plan, plan.mouth), down = evenly(way.filter((p) => p.y > high + LIP)), tunnel = ribsOf(down, hand), on = walls(down, out ? (-hand as 1 | -1) : 0);
    const ribs: Rib[] = [], floors = on.map((s) => +(s * hand > 0)), steep = down.map((_, i) => Math.abs(slopeOf(down, i)[1]));
    if (out) {
      const { a: A, b: B, deep } = tunnel[0], x0 = A[0] + hand * LIP, y0 = surface(plan, x0), arc = Math.ceil((LIP * 1.6) / RIB);
      for (let off = out.far; off > Math.abs(x0 - plan.mouth) + 1; off -= RIB) { const x = plan.mouth + hand * off, p: Point = [x, surface(plan, x)]; ribs.push({ a: p, b: p, deep: GROUND, cave: 0 }); }
      for (let i = 0; i < arc; i++) {
        const u = (i / arc) * (Math.PI / 2), k = soft(i, 0, arc), a: Point = [lerp(x0, A[0], Math.sin(u)), lerp(y0, A[1], 1 - Math.cos(u))];
        ribs.push({ a, b: [lerp(a[0], B[0], k), lerp(a[1], B[1], k)], deep: lerp(GROUND, deep, k), cave: k });
      }
      floors.unshift(...ribs.map(() => 0)); steep.unshift(...ribs.map(() => 0));
    }
    const over = ribs.length, start = over + tunnel.length;
    ribs.push(...tunnel);
    const side = on.at(-1)!, floorAtB = side * hand > 0;
    if (room) {
      // along both edges of the chamber, by the floor and by the ceiling, until they meet at the far end
      const edge = rim(room).slice(0, 56), end = side > 0 ? 0 : 28, last = tunnel.at(-1)!, lips = floorAtB ? [last.b, last.a] : [last.a, last.b];
      const [low, top] = lips.map((lip, n) => { const line: Point[] = [lip], go = n ? side : -side; for (let i = nearest(edge, lip).i, k = 0; k < 56; k++, i = (i + go + 56) % 56) { line.push(edge[i]); if (i === end) break; } return line; });
      const n = Math.max(8, Math.round(low.reduce((sum, p, i) => sum + (i ? Math.hypot(p[0] - low[i - 1][0], p[1] - low[i - 1][1]) : 0), 0) / RIB)), F = spread(low, n), C = spread(top, n);
      F.forEach((f, i) => {
        if (!i) return;
        const u = Math.min(1, Math.abs(f[0] - room.x) / (room.half * 1.03)), deep = Math.max(3, room.half * CHAMBER * Math.sqrt(1 - u ** 3), last.deep * (1 - (i / n) * 3));
        ribs.push({ a: floorAtB ? C[i] : f, b: floorAtB ? f : C[i], deep, cave: 1 }); floors.push(+floorAtB); steep.push(0);
      });
    }
    const pick = (of: (rib: Rib) => number) => even(ribs.map(of), 2), ax = pick((r) => r.a[0]), ay = pick((r) => r.a[1]), bx = pick((r) => r.b[0]), by = pick((r) => r.b[1]), deep = pick((r) => r.deep), cave = pick((r) => r.cave);
    super(ribs.map((_, i): Rib => ({ a: [ax[i], ay[i]], b: [bx[i], by[i]], deep: deep[i], cave: cave[i] })), hand);
    this.bed = bed; this.domes = plan.tree === true;
    this.#floors = even(floors, 9); this.#steep = even(steep, 5); this.#caves = cave;
    this.#far = out?.far ?? 0; this.side = side; this.fork = 0; this.#middle = this.door = this.length; this.floor = [this.length, this.length];
    if (!room) return;
    this.inside = start * RIB;
    const { x: fx, y: fy } = way[Math.max(0, fork - 1)]; // the last point of the tunnel before it
    this.fork = (over + nearest(down.map(({ x, y }): Point => [x, y]), [fx, fy]).i) * RIB;
    const floor = floorAtB ? this.ribs.map((r) => r.b) : this.ribs.map((r) => r.a);
    const middle = floor.findIndex(([x, y], i) => i > start && y > room.floor - 4 && (x - room.x) * side >= 0);
    this.#middle = middle < 0 ? (this.inside + this.length) / 2 : middle * RIB; // a chamber of some 40 pixels has no rib that low
    this.floor = [this.#middle - room.half * 0.24, this.#middle + room.half * 0.24];
    this.door = start * RIB + room.half * 0.1;
  }
  /** Of a point of the ground, `off` pixels from the mouth. The ground is nearly flat, so a pixel to the side is a pixel walked. */
  onGround(off: number): number { return Math.max(0, this.#far - off); }
  /** Where on the floor a point `off` pixels from the middle is. */
  onFloor(off: number): number { return this.#middle + off * this.side; }
  /** `up`: how far from the floor at the glass, 0, round by the back to the ceiling, 1. */
  lane(d: number, up: number): number { return lerp(up, 1 - up, mixAt(this.#floors, d)); }
  /** Between which `v` one walks there: never under a ceiling, but everywhere in a tunnel that goes down, and in the dome of a tree. */
  reach(d: number): Stretch {
    const s = mixAt(this.#floors, d), hangs = 0.36 * (1 - soft(mixAt(this.#steep, d), 0.45, 0.8)) * (this.domes && d > this.inside ? 1 - soft(d, this.inside, this.inside + 24) : 1), cave = mixAt(this.#caves, d);
    return [0.05 + s * hangs, lerp(0.43, 0.95 - (1 - s) * hangs, cave)];
  }
  /** The last `v` a foot finds there: the ground ends where it goes back from the glass. */
  edge(d: number): number { return lerp(0.47, 0.988, mixAt(this.#caves, d)); }
  steep(d: number): number { return mixAt(this.#steep, d); }
}
