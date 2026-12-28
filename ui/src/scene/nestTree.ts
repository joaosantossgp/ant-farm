/** Where the tunnels and the chambers of a nest go when it is a tree (#248): one main tunnel, long branches from both its sides, and the
 * chambers along each of them on a short neck, above it and below. The places come from the window alone, so a nest that grows moves nobody.
 * Pure: no drawing, no clock, chance with a seed. */
import { chance, clamp, lerp, type Point } from "./math.ts";
import { FLOOR, smooth, type NestPlan, type Room, type Tunnel } from "./nestPlaces.ts";

/** `lost`: what belongs nowhere, which has a place of its own. `kin`: parts with the same word share a branch while it has room. */
export type Hung = { id: number; lost?: boolean; kin?: string };
/** The long branches: the side of the main tunnel, the row from the top, and how far behind the glass. On each side a near one is beside a far
 * one, so that large and small chambers fit between each other. */
const LIMBS = [{ side: -1, row: 0, back: 0 }, { side: 1, row: 1, back: 0 }, { side: 1, row: 2, back: 0.8 }, { side: -1, row: 1, back: 1 }, { side: 1, row: 0, back: 0.6 }, { side: -1, row: 2, back: 0 }];
/** The branches that are filled first, and the ones after them. */
const EARLY = [[0, 1], [2, 3]], LATE = [[4, 5]];
/** For the name of a chamber, over it or under it. */
const NAME = 33;
/** The size of what is far, beside what is at the glass. */
export const sizeAt = (back = 0) => 1 - back * 0.25;

/** On a branch, `at` 0 is the first chamber from the main tunnel, under it; 1 the next one, over it; and so on. */
type Seat = { limb: number; at: number };
/** Every place, in the order they are taken, with `cells` pairs of chambers on a branch. The last one is for what belongs nowhere. */
function seatsOf(cells: number): Seat[] {
  const seats: Seat[] = [];
  for (const pairs of [EARLY, LATE]) for (let cell = 0; cell < cells; cell++) for (const pair of pairs) for (const k of [0, 1]) for (const limb of pair) seats.push({ limb, at: cell * 2 + k });
  const [lost] = seats.splice(seats.findIndex(({ limb, at }) => limb === 5 && at === 1), 1);
  return [...seats, lost];
}

/** Which place each chamber has. `had`: the ones that keep theirs. */
function sit(chambers: Hung[], seats: Seat[], had: Map<number, number>): Map<number, number> {
  const taken = new Map([...had].map(([id, seat]) => [seat, id])), kinOf = new Map(chambers.map(({ id, kin }) => [id, kin])), last = seats.length - 1;
  for (const { id, lost, kin } of chambers) {
    if (had.has(id)) continue;
    const free = seats.flatMap((_, i) => (i === last || taken.has(i) ? [] : [i])), on = (seat: number) => [...taken].filter(([other]) => other !== last && seats[other].limb === seats[seat].limb).map(([, who]) => kinOf.get(who));
    const beside = kin === undefined ? undefined : free.find((i) => on(i).includes(kin)) ?? free.find((i) => !on(i).length);
    taken.set(lost ? last : beside ?? free[0], id);
  }
  return new Map([...taken].map(([seat, id]) => [id, seat]));
}

/** A place for each chamber. With `before`, the plan on screen, each keeps its place, also in a window of another size. Only more than the
 * branches hold digs all of it again. `below`: how far the main tunnel goes on under the plan. */
export function placeTree(chambers: Hung[], width: number, height: number, below = 0, before?: NestPlan): NestPlan {
  const count = chambers.filter(({ lost }) => !lost).length, cells = Math.max(width < 640 ? 1 : 2, Math.ceil((count + 1) / (LIMBS.length * 2))), seats = seatsOf(cells);
  const kept = before?.tree && before.spots.length === seats.length ? before.rooms.filter(({ id }) => chambers.some((c) => c.id === id)) : [];
  const places = sit(chambers, seats, new Map(kept.map(({ id, seat }) => [id, seat])));

  const base = clamp(height * 0.17, 74, 132), depth = height - base, mouth = width * 0.47, next = chance(248);
  // as large as the two chambers and the two necks of a cell, and the four rows of a side, let it be
  const q = clamp(Math.min(((mouth - 40) / cells - 24) / 4.7, (depth - 176) / 6.6), 8, 92), thick = clamp(q * 0.26, 5, 20), gap = clamp(q * 0.2, 5, 14);
  const start = thick * 1.3 + 22, cell = (mouth - start - 10) / cells, fall = q * 0.34;
  const main: Tunnel = { line: smooth([[mouth, base - 6], [mouth + 3, base + depth * 0.08], ...[0.24, 0.42, 0.6, 0.78, 0.94].map((d, i): Point => [mouth + (i % 2 ? 9 : -9) * (0.6 + next() * 0.4), base + depth * d]), [mouth, height + below]]), from: thick * 1.3, to: thick * 0.9 };
  const row = q * 0.94 + gap + thick, first = base + 20 + NAME + row, pitch = (height - 10 - NAME - row - fall - first) / 2;

  const limbs = LIMBS.map(({ side, row: nth, back }, limb) => {
    const size = q * sizeAt(back), t = thick * sizeAt(back) * 0.92, neck = clamp(size * 0.2, 4, 13), wave = next() * 6;
    const at = (u: number) => mouth + side * (start + u * cell), level = (u: number) => first + nth * pitch + (fall * u) / cells + Math.sin(u * 2.6 + wave) * q * 0.05;
    const from = nearest(main.line, 1, level(0) - q * 0.45), points: Point[] = [from, [lerp(from[0], at(0), 0.55), level(0) - q * 0.2]];
    for (let u = 0; u <= cells; u += 0.25) points.push([at(u), level(u)]);
    const line = smooth(points, 5);
    const spots = Array.from({ length: cells * 2 }, (_, i) => {
      const over = i % 2 === 1, tall = size * 0.6, x = at((i + 0.5) / 2 + (next() - 0.5) * 0.03) + side * (neck + 4) * 0.5, door = x - side * size * 0.93;
      const [X, Y] = nearest(line, 0, door - side * (size * 0.07 + neck + 5)), y = over ? Y - t - gap - size * FLOOR : Y + t + gap + tall, sill = y + size * 0.12;
      // along the wall of the chamber, and in by its side, near the floor
      const way = Array.from({ length: 13 }, (_, k): Point => { const v = k / 12, w = 1 - v, bend = (a: number, b: number, c: number, d: number) => w * w * w * a + 3 * w * w * v * b + 3 * w * v * v * c + v * v * v * d; return [bend(X, X, lerp(door, X, 0.9), door), bend(Y, lerp(Y, sill, 0.6), sill, sill)]; });
      return { x, y, half: size, tall, flat: size - tall, thick: neck, floor: y + size * FLOOR, back, limb, branch: { line: way, from: neck * 1.05, to: neck * 0.9, back } };
    });
    return { line, t, back, spots, reach: (last: number) => line.filter(([x]) => side * (x - at((last + 0.5) / 2 + 0.12)) <= 0) };
  });
  const rooms = [...places].sort((a, b) => a[1] - b[1]).map(([id, seat]): Room => { const { flat: _, thick: __, ...room } = limbs[seats[seat].limb].spots[seats[seat].at]; return { id, seat, ...room }; });
  // a branch is dug as far as its last chamber
  const tunnels = limbs.flatMap(({ reach, t, back }, limb): Tunnel[] => {
    const held = rooms.filter((room) => room.limb === limb).map(({ seat }) => seats[seat].at);
    return held.length ? [{ line: reach(Math.max(...held)), from: t, to: t * 0.72, back }] : [];
  });
  return { left: 0, width, height, base, mouth: main.line[0][0], tunnels: [main, ...tunnels], spots: seats.map(({ limb, at }) => limbs[limb].spots[at]), rooms, tree: true };
}
/** The point of a line that is nearest to `to`, by its x (0) or its y (1). */
const nearest = (line: Point[], axis: 0 | 1, to: number) => line.reduce((a, b) => (Math.abs(b[axis] - to) < Math.abs(a[axis] - to) ? b : a));
