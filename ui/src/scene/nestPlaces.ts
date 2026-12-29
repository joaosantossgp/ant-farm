/** Where the tunnels and the chambers of a nest go. Pure: no drawing, no clock, chance with a seed. */
import { chance, clamp, lerp, type Point } from "./math.ts";

/** Only in a tree (`nestTree.ts`), of a long branch and of the chambers that hang on it: which one, and how far behind the glass it is, 0 to 1. */
type Hangs = { limb?: number; back?: number };
/** A tunnel along `line`, `from` thick at its start and `to` at its end. */
export type Tunnel = Hangs & { line: Point[]; from: number; to: number };
/** A chamber: half its width, half its height, its floor, and the side tunnel that leads to it. */
export type Room = Hangs & { id: number; seat: number; x: number; y: number; half: number; tall: number; floor: number; branch: Tunnel };
export type Spot = Omit<Room, "id" | "seat"> & { flat: number; thick: number };
export type NestPlan = {
  /** Where its width starts in the window: what is at its left is covered. */
  left: number;
  width: number;
  height: number;
  /** The height of the ground, and where the way in is. */
  base: number;
  mouth: number;
  tunnels: Tunnel[];
  /** Every place that was dug; `rooms` are the ones in use, by the order of `seat`. */
  spots: Spot[];
  rooms: Room[];
  /** One main tunnel with long branches, under a strip of forest: `nestTree.ts`. */
  tree?: true;
};

type Sample = { x: number; y: number; r: number; dx: number; dy: number; first: boolean; of: Tunnel };
type Candidate = Spot & { hide: number; length: number; clear: number; luck: number; dead: boolean };
export const FLOOR = 0.34;
/** Room for words over a chamber and under it. How wide they are only `nestTags.ts` knows. */
const OVER = 27, UNDER = 27;

/** A soft line through all the points. */
export function smooth(points: Point[], step = 7): Point[] {
  const out: Point[] = [], all = [points[0], ...points, points.at(-1)!];
  for (let i = 1; i < all.length - 2; i++) {
    const [a, b, c, d] = [all[i - 1], all[i], all[i + 1], all[i + 2]];
    const n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let j = 0; j < n; j++) {
      const t = j / n;
      const at = (q: 0 | 1) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
      out.push([at(0), at(1)]);
    }
  }
  out.push(points.at(-1)!);
  return out;
}

/** One main tunnel down from the mouth, `below` farther than the plan, and more of them beside it when there is much to hold. */
function digTunnels(width: number, height: number, base: number, size: number, below: number, next: () => number): { tunnels: Tunnel[]; mouth: number } {
  const depth = height - base, shafts = clamp(Math.round(Math.sqrt((size * width) / (6.4 * depth)) - 0.15), 1, 9);
  const w = Math.min((width - 52) / shafts, 1e4), left = (width - w * shafts) / 2;
  const off = (q: number) => (next() - 0.5) * 2 * q, thick = size > 20 ? 15 : shafts > 1 ? 20 : 25;
  const deeper = (line: Point[]): Point[] => [...line, [line.at(-1)![0], height + below]];
  if (shafts === 1) {
    const across = width > depth * 1.6 ? [0.4, 0.385, 0.45, 0.555, 0.545, 0.63] : [0.42, 0.45, 0.56, 0.47, 0.55, 0.5];
    const down = [0, 0.16, 0.36, 0.56, 0.76, 0.9];
    const line = smooth(deeper(across.map((q, i): Point => [width * q + (i > 1 ? off(14) : 0), i ? base + depth * down[i] : base - 6])));
    return { tunnels: [{ line, from: thick, to: thick * 0.55 }], mouth: line[0][0] };
  }
  const mid = Math.floor(shafts / 2), at = Array.from({ length: shafts }, (_, i) => left + (i + 0.5) * w + off(w * 0.06));
  // `next()` alone: a number nobody uses any more. Without it every nest would be dug in another way.
  at.forEach((_, i) => { if (i !== mid) next(); });
  const shaft = (x: number, y0: number, end: number) => [0.3, 0.55, 0.8, 1].map((q, i): Point => {
    const X = x + off(w * 0.09) * (i < 3 ? 1 : 1.4);
    next();
    return [X, lerp(y0, end, q)];
  });
  const end = () => base + depth * (0.84 + next() * 0.08);
  const tunnels: Tunnel[] = [];
  const start: Point[] = [[at[mid] + off(w * 0.1), base - 6], [at[mid] + off(6), base + depth * 0.07]];
  tunnels[mid] = { line: smooth(deeper([...start, ...shaft(at[mid], base + depth * 0.1, end())])), from: thick, to: thick * 0.5 };
  for (let far = 1; far < shafts; far++) {
    for (const side of [-1, 1]) {
      const i = mid + side * far;
      if (i < 0 || i >= shafts) continue;
      const want = base + depth * (0.11 + (far - 1) * 0.1 + (side > 0 ? 0.05 : 0) + next() * 0.03);
      const from = tunnels[i - side].line.reduce((a, b) => (Math.abs(b[1] - want) < Math.abs(a[1] - want) ? b : a)), y = from[1], x = at[i];
      const bend: Point[] = [from, [lerp(from[0], x, 0.3), y + depth * 0.005 + off(5)], [lerp(from[0], x, 0.62), y + depth * 0.035 + off(6)], [lerp(from[0], x, 0.9), y + depth * 0.1]];
      tunnels[i] = { line: smooth([...bend, ...shaft(x, y + depth * 0.07, end())]), from: thick * (1 - 0.1 * far), to: thick * 0.5 };
    }
  }
  return { tunnels: tunnels.filter(Boolean), mouth: tunnels[mid].line[0][0] };
}

/** Math.hypot takes ten times as long, and this is asked millions of times. */
const away = (x: number, y: number) => Math.sqrt(x * x + y * y);
export const samplesOf = (tunnels: Tunnel[]) => tunnels.flatMap((t) => t.line.map((p, i): Sample => {
  const a = t.line[Math.max(0, i - 2)], b = t.line[Math.min(t.line.length - 1, i + 2)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return { x: p[0], y: p[1], r: lerp(t.from, t.to, i / (t.line.length - 1)), dx: (b[0] - a[0]) / L, dy: (b[1] - a[1]) / L, first: i < 3, of: t };
}));
/** How much soil there is between each point and the nearest tunnel, up to 88 pixels. */
export function soilAround(samples: Pick<Sample, "x" | "y" | "r">[], width: number, height: number): (x: number, y: number) => number {
  const step = 4, far = 88, w = Math.ceil(width / step) + 1, h = Math.ceil(height / step) + 1, air = new Float32Array(w * h).fill(far);
  for (const s of samples) {
    for (let j = Math.max(0, Math.ceil((s.y - far) / step)); j < h && j * step < s.y + far; j++) {
      for (let i = Math.max(0, Math.ceil((s.x - far) / step)); i < w && i * step < s.x + far; i++) {
        const d = away(i * step - s.x, j * step - s.y) - s.r;
        if (d < air[j * w + i]) air[j * w + i] = d;
      }
    }
  }
  return (x, y) => air[clamp(Math.round(y / step), 0, h - 1) * w + clamp(Math.round(x / step), 0, w - 1)];
}

type Ask = { tunnels: Tunnel[]; width: number; height: number; base: number; size: number; seed: number; named: boolean; above: number; kept: Spot[];
  /** Of a tree: this size and no other, on short necks from these tunnels, as many on each. `lost`: the branch with one that is seldom there. */
  only?: { half: number; on: Tunnel[]; lost: number } };
/** Finds a place for each chamber at the end of its own side tunnel: the largest size at which all of them fit with free
 * soil around each. `named`: with room for a name over each. `above`: only a larger size than this one is of use. `kept`: chambers that are
 * there already. */
export function settle({ tunnels, width, height, base, size, seed, named, above, kept, only }: Ask): Spot[] | null {
  const samples = samplesOf(tunnels), free = soilAround(samples, width, height), max = only?.half ?? (kept.length ? kept.at(-1)!.half : largest(size, width * height)), up = above > 0;
  const least = only ? max * 0.98 : Math.max(9, kept.length ? max * 0.55 : 0); // a chamber dug later is not much smaller than the others
  const beside = only ? samples.filter(({ of }) => only.on.includes(of)) : samples, near = only ? 0.45 : 0.16, under = only ? 10 : UNDER;
  let won: Spot[] | null = null;
  for (let q = up ? above * 1.06 : max; q > least && q < max * 1.03; q *= up ? 1.06 : 0.94) {
    const next = chance(seed * 7 + 1), thick = clamp(q * 0.16, 4, 11) * 1.25, gap = Math.max(8, q * 0.24), side = Math.max(13, q * 0.42), found: Candidate[] = [];
    for (let i = 0; i < (named && !only ? 1500 : 3000); i++) {
      const tall = q * (0.56 + next() * 0.12), flat = q - tall, x = 14 + q + next() * (width - 28 - 2 * q), y = lerp(base + tall + 18, height - 14 - q * FLOOR, next());
      if (y - tall < base + 18 + (named ? 8 : 0) || y + q * FLOOR > height - 12 - UNDER) continue;
      let ok = true;
      for (let d = -flat; ok && d <= flat + 0.1; d += Math.max(4, flat / 3)) ok = free(x + d, y) - tall >= gap;
      if (!ok) continue;
      // the point of a tunnel it hangs from: near, and rather above it than under it
      let from: Sample | null = null, cost = 1e9;
      for (const s of beside) {
        if (Math.abs(s.y - y) > q * 3 + 60 || s.y < base + 26 || s.first) continue;
        const d = away(Math.max(0, Math.abs(s.x - x) - flat), s.y - y) - tall - s.r;
        if (d > q * 2.6 + 30) continue;
        const under = s.y - y, k = d + Math.max(0, under + 6) * 0.9 + (under > -tall * 0.2 && Math.abs(s.x - x) < q * 1.2 ? 1e4 : 0);
        if (k < cost) [cost, from] = [k, s];
      }
      if (!from || cost > 5e3) continue;
      const over = from.y < y - tall && Math.abs(from.x - x) < q * 0.6, s = Math.sign(from.x - x) || 1;
      const door: Point = over ? [x + (from.x - x) * 0.45, y - tall * 0.8] : [x + s * q * 0.93, y + q * 0.12], L = Math.hypot(door[0] - from.x, door[1] - from.y);
      if (L - from.r < side || (!over && s * (from.x - door[0]) < 4)) continue;
      const n = -from.dy * (x - from.x) + from.dx * (y - from.y) > 0 ? 1 : -1;
      const p1: Point = [from.x - from.dy * n * L * 0.42, from.y + from.dx * n * L * 0.42], p2: Point = over ? [door[0], door[1] - L * 0.42] : [door[0] + s * L * 0.42, door[1]];
      const line: Point[] = [];
      for (let k = 0; k <= 12; k++) {
        const t = k / 12, w = 1 - t, at = (d: 0 | 1) => w * w * w * (d ? from!.y : from!.x) + 3 * w * w * t * p1[d] + 3 * w * t * t * p2[d] + t * t * t * door[d];
        line.push([at(0), at(1)]);
      }
      if (line.some((p) => Math.hypot(p[0] - from!.x, p[1] - from!.y) > from!.r + 13 && (p[1] < base + 14 || free(p[0], p[1]) < thick + 3))) continue;
      const hide = named ? [-70, -35, 0, 35, 70].filter((d) => free(x + d, y - tall - 19) < 7).length * 0.13 + (over ? 0.25 : 0) : 0;
      const { limb, back } = from.of;
      found.push({ hide, x, y, half: q, tall, flat, thick, length: L, clear: 1e9, luck: next(), dead: false, floor: y + q * FLOOR, branch: { line, from: thick * 1.05, to: thick * 0.9 }, ...(only && { limb, back }) });
    }
    const goal = only ? q * 0.6 : named ? Math.sqrt((width * (height - base)) / size) * 0.5 : q * 0.95, done: Spot[] = [];
    const between = (c: Spot, o: Spot) => Math.hypot(Math.max(0, Math.abs(c.x - o.x) - c.flat - o.flat), c.y - o.y) - c.tall - o.tall;
    const crosses = (c: Spot, o: Spot) => o.branch.line.some((p, i) => i > 2 && away(Math.max(0, Math.abs(p[0] - c.x) - c.flat), p[1] - c.y) < c.tall + o.thick + gap * 0.8);
    const covers = (c: Spot, o: Spot) => Math.abs(c.x - o.x) < o.half && c.y - c.tall - OVER - 6 < o.y + o.half * FLOOR + 4 + under && c.y - c.tall > o.y - o.tall - 4;
    const add = (spot: Spot) => {
      done.push(spot);
      for (const c of found) {
        if (c.dead) continue;
        const d = between(c, spot);
        c.clear = Math.min(c.clear, d);
        if (d > q * 6 + 200) continue;
        c.dead = d < Math.max(9, q * 0.26) || crosses(c, spot) || crosses(spot, c) || (named && (covers(c, spot) || covers(spot, c)))
          || c.branch.line.some((p, i) => i > 1 && spot.branch.line.some((o, j) => j > 1 && away(p[0] - o[0], p[1] - o[1]) < c.thick + spot.thick + 6));
      }
    };
    kept.forEach(add);
    while (done.length < size) {
      let best: Candidate | null = null, top = -1e9;
      const held = only?.on.map(({ limb }) => done.filter((spot) => spot.limb === limb).length + (limb === only.lost ? 0.5 : 0));
      for (const c of found) {
        if (c.dead) continue;
        const value = Math.min(c.clear, goal) / goal - (near * c.length) / q + c.luck * 0.1 - c.hide - (held ? held[only!.on.findIndex(({ limb }) => limb === c.limb)] * 3 : 0);
        if (value > top) [top, best] = [value, c];
      }
      if (!best) break;
      best.dead = true;
      add(best);
    }
    if (done.length < size) {
      if (up) return won;
      continue;
    }
    won = done.map(({ x, y, half, tall, floor, branch, flat, thick: t, limb, back }) => ({ x, y, half, tall, floor, branch, flat, thick: t, ...(only && { limb, back }) }));
    if (!up) return won;
  }
  return won;
}
/** Half the width of a chamber when there is room for all: it holds a garden and several ants. Larger in a large window. */
const largest = (size: number, area: number) => (size <= 5 ? 118 : size <= 9 ? 88 : 70) * clamp(Math.sqrt(area / 1e6), 1, 1.3);

function dig(size: number, width: number, height: number, below: number): Omit<NestPlan, "rooms"> {
  const base = clamp(height * 0.17, 74, 132), enough = largest(size, width * height) * 0.97;
  const crowded = (width * height) / size < 11000; // looking for places would only take seconds and find none
  // first with room for a name over each chamber, then without
  for (const named of crowded ? [] : [true, false]) {
    let best: { tunnels: Tunnel[]; mouth: number; spots: Spot[] } | null = null;
    for (let s = 0; s < 5 && !(best && best.spots[0].half >= enough); s++) {
      const net = digTunnels(width, height, base, size, below, chance(41 + s * 13));
      const spots = settle({ ...net, width, height, base, size, seed: 5 + s, named, above: best?.spots[0].half ?? 0, kept: [] });
      if (spots) best = { ...net, spots };
    }
    if (best) return { left: 0, width, height, base, ...best };
  }
  // no room at this size: the plan of a larger window, made smaller
  const z = 1.4, large = dig(size, width * z, height * z, below * z), shrink = (t: Tunnel): Tunnel => ({ line: t.line.map(([x, y]) => [x / z, y / z]), from: t.from / z, to: t.to / z });
  const spots = large.spots.map((s) => ({ x: s.x / z, y: s.y / z, half: s.half / z, tall: s.tall / z, floor: s.floor / z, flat: s.flat / z, thick: s.thick / z, branch: shrink(s.branch) }));
  return { left: 0, width, height, base: large.base / z, mouth: large.mouth / z, tunnels: large.tunnels.map(shrink), spots };
}

/** More places in a nest that is there already, none of the old ones moved. null: there is no soil left for them. */
function widen(plan: NestPlan, size: number): Spot[] | null {
  for (const named of [true, false]) {
    const spots = settle({ ...plan, size, seed: 5, named, above: 0, kept: plan.spots });
    if (spots) return spots;
  }
  return null;
}

/** A place for each chamber. With `before`, the plan on screen, none that was there moves: a new one takes a free place, or
 * a new one is dug. Only another size of the window, or soil with no room left, digs all of it again. `below`: how far the main tunnel goes on
 * under the plan, out of the window. */
export function placeNest(chambers: { id: number }[], width: number, height: number, below = 0, before?: NestPlan): NestPlan {
  const had = before && before.width === width && before.height === height ? before : undefined;
  const seats = new Map((before?.rooms ?? []).filter((room) => chambers.some((c) => c.id === room.id)).map((room) => [room.id, room.seat]));
  const taken = new Set(seats.values());
  let free = 0;
  for (const { id } of chambers) {
    if (seats.has(id)) continue;
    while (taken.has(free)) free++;
    taken.add(free);
    seats.set(id, free);
  }
  const most = Math.max(0, ...taken) + 1, size = Math.max(3, most);
  let plan: Omit<NestPlan, "rooms"> | undefined = had;
  if (had && size > had.spots.length) {
    const spots = widen(had, size);
    plan = spots ? { ...had, spots } : undefined;
  }
  plan ??= dig(size, width, height, below);
  const rooms = [...seats].sort((a, b) => a[1] - b[1]).map(([id, seat]): Room => {
    const { x, y, half, tall, floor, branch } = plan.spots[seat];
    return { id, seat, x, y, half, tall, floor, branch };
  });
  return { ...plan, rooms };
}

/** The same nest, with its width starting at `left`. */
export function shift(plan: NestPlan, left: number): NestPlan {
  const by = left - plan.left, move = <T extends Tunnel>(tunnel: T): T => ({ ...tunnel, line: tunnel.line.map(([x, y]): Point => [x + by, y]) });
  const all = <T extends Spot>(spots: T[]) => spots.map((spot) => ({ ...spot, x: spot.x + by, branch: move(spot.branch) }));
  return by ? { ...plan, left, mouth: plan.mouth + by, tunnels: plan.tunnels.map(move), spots: all(plan.spots), rooms: all(plan.rooms as (Room & Spot)[]) } : plan;
}

/** The same chamber, smaller, at the end of the same tunnel. */
export function smaller<T extends Omit<Room, "id" | "seat">>(room: T, share: number): T {
  const [doorX, doorY] = room.branch.line.at(-1)!, half = room.half * share, tall = room.tall * share, over = doorY < room.y - room.tall * 0.5;
  const x = over ? room.x : doorX - Math.sign(doorX - room.x) * half * 0.93, y = over ? doorY + tall * 0.8 : doorY - half * 0.12;
  return { ...room, x, y, half, tall, floor: y + half * FLOOR };
}
