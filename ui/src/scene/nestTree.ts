/** Where the tunnels and the chambers of a nest go when it is a tree (#248): a main tunnel that leans and bends, long branches that leave it at a slant
 * and end in a chamber, and more chambers along each of them on a short neck. The doors come from the window alone, so a nest that grows moves
 * nobody: its chambers only get smaller, each at its own door. Pure: no drawing, no clock, chance with a seed. */
import { chance, clamp, lerp, type Point } from "./math.ts";
import { FLOOR, samplesOf, settle, smaller, smooth, soilAround, type NestPlan, type Room, type Spot, type Tunnel } from "./nestPlaces.ts";

/** `lost`: what belongs nowhere, which has a place of its own. `kin`: parts with the same word share a branch while it has room. */
export type Hung = { id: number; lost?: boolean; kin?: string };
/** The main tunnel, in shares of the width and of the depth. */
const TRUNK: Point[] = [[0.655, 0.07], [0.615, 0.22], [0.55, 0.38], [0.505, 0.54], [0.5, 0.7], [0.53, 0.86], [0.54, 1]];
/** How much of the height is over the ground: the forest. */
const OVER = 0.215;
/** A long branch: the side it goes to, how deep it leaves the main tunnel and ends, and how much of that side it crosses. */
type Limb = { side: number; from: number; to: number; reach: number };
/** The branches at the glass, which are there from the start. The ones behind them come with the ninth part, where there is soil left. */
const NEAR: Limb[] = [{ side: 1, from: 0.28, to: 0.52, reach: 1 }, { side: -1, from: 0.42, to: 0.76, reach: 1 }, { side: -1, from: 0.05, to: 0.24, reach: 1 }];
const BACK = [0.6, 0.8, 1];
/** The place of what belongs nowhere: at the end of a branch. */
const LOST = 2;
/** How many places there are at each size of the chambers. */
const STEPS = [5, 9, 22];
/** Three windows, and the nest in each: half the width of a chamber at each of STEPS, and the seeds. Another window has the one that is most like it, drawn
 * out to its size. They were found by trying seeds, for the largest chambers that all fit: a change in the sums here or in `settle` asks for new ones.
 * To find them: try `near` from 1 up until `dig` gives a plan for 5 and for 9 places, then `far` from 1 up for 22; when none does, make `half` smaller. */
type Shape = { width: number; height: number; half: [number, number, number]; near: number; far: number };
const SHAPES: Shape[] = [
  { width: 1280, height: 617, half: [104.2, 82.6, 46.3], near: 819, far: 4 },
  { width: 1053, height: 664, half: [96, 68.1, 45], near: 102, far: 5 },
  { width: 587, height: 546, half: [56.5, 44.4, 28.2], near: 1078, far: 4 },
];
/** The size of an ant far behind the glass, beside one at it. */
export const sizeAt = (back = 0) => 1 - back * 0.15;

type Dug = Omit<NestPlan, "rooms">;
/** One branch, and the chamber it ends in, `q` half as wide as that is. */
function branch({ tunnels: [main], width, base, height }: Dug, { side, from, to, reach }: Limb, limb: number, back: number, q: number): { tunnel: Tunnel; end: Spot } {
  const depth = height - base, thick = main.from, start = main.line.reduce((a, p, i) => (Math.abs(p[1] - base - from * depth) < Math.abs(main.line[a][1] - base - from * depth) ? i : a), 1), [x0, y0] = main.line[start];
  // it goes on a little the way the main tunnel goes, and then to its side
  const [ax, ay] = main.line[start - 1], [bx, by] = main.line[start + 1], L = Math.hypot(bx - ax, by - ay), dx = ((bx - ax) / L) * 0.6 + side, dy = ((by - ay) / L) * 0.6, x1 = lerp(x0, (side > 0 ? width : 0) - side * (16 + q * 1.93), reach), y1 = base + to * depth;
  const first = clamp(Math.abs(x1 - x0) * 0.1, thick * 1.6, 54) / Math.hypot(dx, dy), [x, y] = [x0 + dx * first, y0 + dy * first], wave = thick * 0.5 * (limb % 2 ? 1 : -1);
  const line = smooth([[x0, y0], [x, y], ...[[0.3, 0.48, 1], [0.62, 0.62, -1], [0.88, 0.97, 0], [1, 1, 0]].map(([t, v, w]): Point => [lerp(x, x1, t), lerp(y, y1, v) + w * wave])], 5);
  const r = thick * (back ? 0.72 : 0.84), last = r * 0.78, cut = line.length - 1 - Math.round(clamp(q * 0.5, r + 10, 44) / 5), tall = q * 0.6, at = y1 - q * 0.12;
  return {
    tunnel: { line: line.slice(0, cut + 1), from: r, to: last, limb, back },
    end: { x: x1 + side * q * 0.93, y: at, half: q, tall, flat: q - tall, thick: last, floor: at + q * FLOOR, limb, back, branch: { line: line.slice(cut), from: last, to: last * 0.95 } },
  };
}
/** The branches behind the others, as many as there is soil for: each one where most of it is left, with its chamber. */
function behind(plan: Dug, kept: Spot[], q: number, seed: number): { tunnels: Tunnel[]; ends: Spot[] } {
  const { width, height } = plan, next = chance(seed), tunnels: Tunnel[] = [], ends: Spot[] = [];
  for (const [i, back] of BACK.entries()) {
    const spots = [...kept, ...ends], free = soilAround([...samplesOf([...plan.tunnels, ...tunnels, ...spots.map((spot) => spot.branch)]), ...spots.flatMap(bodyOf)], width, height);
    let best: ReturnType<typeof branch> | null = null, most = 0;
    for (let n = 0; n < 500; n++) {
      const from = 0.03 + next() * 0.75, one = branch(plan, { side: next() < 0.5 ? -1 : 1, from, to: Math.min(0.9, from + 0.13 + next() * 0.3), reach: 0.45 + next() * 0.55 }, NEAR.length + i, back, q), { tunnel: { line, from: r }, end } = one;
      const [sx, sy] = line[0], away = [...line, ...end.branch.line].filter(([x, y]) => Math.hypot(x - sx, y - sy) > plan.tunnels[0].from + r + 16);
      if (end.floor > height - 34 || end.y - end.tall < plan.base + 34 || bodyOf(end).some(({ x, y, r: tall }) => free(x, y) < tall + 10) || away.some(([x, y]) => free(x, y) < r + 7)) continue;
      const open = away.reduce((sum, [x, y]) => sum + free(x, y) - r, 0);
      if (open > most) [most, best] = [open, one];
    }
    if (!best) break;
    tunnels.push(best.tunnel); ends.push(best.end);
  }
  return { tunnels, ends };
}
/** What a chamber takes of the soil, the room for its name with it. */
const bodyOf = ({ x, y, tall, flat }: Spot) => [-1, -0.5, 0, 0.5, 1].flatMap((d) => [{ x: x + d * flat, y, r: tall }, { x: x + d * flat, y: y - 27, r: tall }]);

/** The same chambers at their doors, `q` half as wide as each is, on thinner necks. */
const resize = (spots: Spot[], q: number) => spots.map((spot) => { const k = q / spot.half, thin = lerp(1, k, 0.6), { line, from, to } = spot.branch; return { ...smaller(spot, k), flat: spot.flat * k, thick: spot.thick * thin, branch: { ...spot.branch, line, from: from * thin, to: to * thin } }; });
/** `kept` and `count` chambers more, on the branches. */
const hang = (plan: Dug, kept: Spot[], count: number, half: number, seed: number) => settle({ ...plan, size: kept.length + count, seed, named: true, above: 0, kept, only: { half, on: plan.tunnels.slice(1), lost: LOST } });
/** The first `size` places in one of the three windows, each step with the places of the one before. null: they do not fit. */
function dig({ width, height, half: [few, some, many], near, far }: Shape, size: number): Dug | null {
  const base = height * OVER, depth = height - base, thick = Math.min(width / 1280, depth / 480) * 19, [first, second] = STEPS;
  const main: Tunnel = { line: smooth([[width * 0.665, base - 6], ...TRUNK.map(([u, v]): Point => [u * width, base + v * depth])]), from: thick, to: thick * 0.7 }, bare: Dug = { left: 0, width, height, base, mouth: width * 0.665, tree: true, tunnels: [main], spots: [] };
  const next = chance(near), limbs = NEAR.map(({ from, to, ...limb }, i) => branch(bare, { ...limb, from: from + (next() - 0.5) * 0.1, to: to + (next() - 0.5) * 0.14 }, i, 0, few)), plan = { ...bare, tunnels: [main, ...limbs.map(({ tunnel }) => tunnel)] }, a = hang(plan, limbs.map(({ end }) => end), first - NEAR.length, few, near);
  if (!a || size <= first) return a && { ...plan, spots: a };
  const b = hang(plan, resize(a, some), second - first, some, near);
  if (!b || size <= second) return b && { ...plan, spots: b };
  const kept = resize(b, Math.min(some, many * 1.05)), { tunnels, ends } = behind(plan, kept, many, far), all = { ...plan, tunnels: [...plan.tunnels, ...tunnels] }, c = hang(all, [...kept, ...ends], size - second - ends.length, many, far);
  return c && { ...all, spots: c };
}

/** What each window had when it was last asked, by how many places: every project asks for the same. */
const known = new Map<string, Dug>();
function dugIn(shape: Shape, size: number): Dug {
  const key = [shape.width, size].join(), [few, some, many] = shape.half, had = known.get(key);
  if (had) return had;
  // more than STEPS holds: smaller, until they fit
  for (let q = many; q > 6; q *= 0.94) { const plan = dig({ ...shape, half: [few, some, q] }, size); if (plan) { known.set(key, plan); return plan; } }
  throw new Error(`no soil for ${size} chambers`);
}
/** Drawn out to another window: what lies there goes farther apart, and nothing gets longer than it was. */
function stretch(plan: Dug, { half }: Shape, width: number, height: number, below: number): Dug {
  const sx = width / plan.width, sy = height / plan.height, s = Math.min(sx, sy), to = ([x, y]: Point): Point => [x * sx, y * sy], move = <T extends Tunnel>(t: T): T => ({ ...t, line: t.line.map(to), from: t.from * s, to: t.to * s });
  const spots = plan.spots.map((spot, seat): Spot => {
    // the door is where the largest chamber of this place has it, so that it stays when that gets smaller
    const [x, y] = spot.branch.line.at(-1)!, over = y < spot.y - spot.tall * 0.5, more = half[STEPS.findIndex((step) => seat < step)] ?? spot.half, dx = spot.x - x, dy = spot.y - y, k = Math.max(1, more / spot.half);
    const [X, Y] = to([x, y]), by: Point = [(sx - s) * dx * (over ? 1 : k), (sy - s) * dy * k], way = move(spot.branch), n = way.line.length - 1, at = Y + by[1] + dy * s;
    return { ...spot, x: X + by[0] + dx * s, y: at, half: spot.half * s, tall: spot.tall * s, flat: spot.flat * s, thick: spot.thick * s, floor: at + spot.half * s * FLOOR, branch: { ...way, line: way.line.map(([a, b], i): Point => [a + (by[0] * i) / n, b + (by[1] * i) / n]) } };
  });
  const [main, ...limbs] = plan.tunnels.map(move), [x, y] = main.line.at(-1)!;
  for (let down = 6; y + down < height + below + 6; down += 6) main.line.push([x, y + down]);
  return { ...plan, width, height, base: plan.base * sy, mouth: main.line[0][0], tunnels: [main, ...limbs], spots };
}

/** A place for each chamber. With `before`, the plan on screen, each keeps its own, also in a window of another size. `below`: how far the main tunnel
 * goes on under the plan. */
export function placeTree(chambers: Hung[], width: number, height: number, below = 0, before?: NestPlan): NestPlan {
  // the number of what belongs nowhere is the one after the last part, so with one part more or less the same number is somebody else
  const kinOf = new Map(chambers.map(({ id, kin }) => [id, kin])), seated = new Set(chambers.map(({ id, lost }) => `${id} ${!!lost}`));
  const taken = new Map((before?.tree ? before.rooms : []).filter(({ id, seat }) => seated.has(`${id} ${seat === LOST}`)).map(({ id, seat }) => [seat, id])), had = new Set(taken.values());
  // the place of what belongs nowhere is kept for it from the start
  const most = Math.max(chambers.filter(({ lost }) => !lost).length, ...taken.keys()) + 1, like = (shape: Shape) => Math.abs(Math.log((width * shape.height) / (height * shape.width))), shape = SHAPES.reduce((a, b) => (like(b) < like(a) ? b : a));
  const plan = stretch(dugIn(shape, STEPS.find((step) => step >= most) ?? most), shape, width, height, below);
  for (const { id, lost, kin } of chambers) {
    if (had.has(id)) continue;
    const free = plan.spots.flatMap((_, seat) => (seat === LOST || taken.has(seat) ? [] : [seat])), on = (seat: number) => [...taken].filter(([other]) => other !== LOST && plan.spots[other].limb === plan.spots[seat].limb).map(([, who]) => kinOf.get(who));
    const beside = kin === undefined ? undefined : free.find((seat) => on(seat).includes(kin)) ?? free.find((seat) => !on(seat).length);
    taken.set(lost ? LOST : beside ?? free[0], id);
  }
  const rooms = [...taken].sort((a, b) => a[0] - b[0]).map(([seat, id]): Room => { const { flat: _, thick: __, ...room } = plan.spots[seat]; return { id, seat, ...room }; });
  const [main, ...limbs] = plan.tunnels;
  // a branch is dug to its end, or to the neck of its last chamber while nobody is there
  const tunnels = limbs.flatMap((tunnel): Tunnel[] => {
    const { line, from, to, limb } = tunnel, ways = rooms.filter((room) => room.limb === limb).map(({ branch: { line: [[x, y]] } }) => line.findIndex((p) => p[0] === x && p[1] === y)), end = Math.max(...ways);
    return ways.length ? [{ ...tunnel, line: line.slice(0, end + 1), to: lerp(from, to, end / (line.length - 1)) }] : [];
  });
  return { ...plan, rooms, tunnels: [main, ...tunnels] };
}
