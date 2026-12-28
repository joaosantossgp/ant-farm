/** Where the words of a nest go: the name of each chamber over it and its tasks under it, never over another name, the sign of a task,
 * a leaf on the ground or the bar. Pure: no page and no drawing. */
import { clamp } from "./math.ts";
import type { Room } from "./nestPlaces.ts";

export type Size = { width: number; height: number };
export type Rect = [left: number, top: number, right: number, bottom: number];
/** `tasks`: of those that are in this chamber, whole and as signs only. null: nobody is there. */
export type Words = { room: Room; name: Size; tasks: { whole: Size; signs: Size } | null };
/** `name`: narrower than it is where it has to be cut short, and null with no room at all. `alone`: there is room for the signs only. */
export type Spot = { name: Rect | null; tasks: Rect | null; alone: boolean };

const GAP = 6, APART = 3;
const shared = (a: Rect, b: Rect) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const wider = ([l, t, r, b]: Rect, by = APART): Rect => [l - by, t - by, r + by, b + by];

/** `free`: where words may be. `taken`: what else is there. `words`: who chooses first comes first. */
export function placeWords(words: Words[], free: Rect, taken: Rect[]): Spot[] {
  const bodies = words.map(({ room: r }): Rect => [r.x - r.half * 0.88, r.y - r.tall * 0.8, r.x + r.half * 0.88, r.floor]);
  /** The best of these places for a box: its middle and its top. null: each would cover something. `own`: whose chamber it is. */
  const best = ({ width: w, height: h }: Size, places: [x: number, y: number][], hard: Rect[], own: number): Rect | null => {
    let found: Rect | null = null, least = Infinity;
    places.forEach(([wantX, wantY], order) => {
      const x = clamp(wantX, free[0] + w / 2, Math.max(free[0] + w / 2, free[2] - w / 2)), y = clamp(wantY, free[1], Math.max(free[1], free[3] - h)), at: Rect = [x - w / 2, y, x + w / 2, y + h], around = wider(at);
      if (hard.some((one) => shared(one, around) > 0)) return;
      const cost = order * 4 + Math.abs(x - wantX) + bodies.reduce((sum, body, i) => sum + shared(body, at) * (i === own ? 0.06 : 0.12), 0);
      if (cost < least) [least, found] = [cost, at];
    });
    return found;
  };
  const under = ({ x, floor }: Room, { width: w, height: h }: Size): [number, number][] => [0, -0.25, 0.25, -0.5, 0.5].flatMap((q): [number, number][] => [[x + q * w, floor + GAP], [x + q * w, floor + GAP + h * 0.5]]);
  const signs: (Rect | null)[] = []; // where the sign of a task is, no name can be
  words.forEach(({ room, tasks }, i) => signs.push(tasks && (best(tasks.signs, under(room, tasks.signs), [...taken, ...signs.filter((s) => s !== null)], i) ?? middle(room, tasks.signs))));
  const names: (Rect | null)[] = words.map(() => null), order = words.map((_, i) => i).sort((a, b) => words[b].name.width - words[a].name.width);
  const place = (i: number, share: number): Rect | null => {
    const { room: r, name } = words[i], w = name.width * share, h = name.height, over = r.y - r.tall - GAP - h, down = (signs[i]?.[3] ?? r.floor) + GAP, beside = r.half + w / 2 + GAP;
    const places: [number, number][] = [0, -0.2, 0.2, -0.4, 0.4, -0.55, 0.55].flatMap((q): [number, number][] => [[r.x + q * w, over], [r.x + q * w, down], [r.x + q * w, over - h * 0.7], [r.x + q * w, over + h * 0.8]]);
    for (const y of [r.y - h, r.floor - h, r.y - r.tall]) places.push([r.x - beside, y], [r.x + beside, y]);
    return best({ width: w, height: h }, places, [...taken, ...signs.filter((s) => s !== null), ...names.filter((s) => s !== null)], i);
  };
  // who finds no place chooses first the next time; in the end a name is cut short, or left out
  for (let tries = 0, shares = [1]; ; tries++) {
    names.fill(null);
    for (const i of order) names[i] = shares.reduce((at: Rect | null, share) => at ?? place(i, share), null);
    const lost = order.find((i) => !names[i]);
    if (lost === undefined || shares.length > 1) break;
    if (tries === words.length) { shares = [1, 0.7, 0.5]; continue; }
    order.splice(order.indexOf(lost), 1);
    order.unshift(lost);
  }
  const spots = words.map((_, i): Spot => ({ name: names[i], tasks: signs[i], alone: true }));
  words.forEach(({ room, tasks }, i) => {
    if (!tasks) return;
    const others = spots.flatMap((s, j) => [s.name, j === i ? null : s.tasks]).filter((s) => s !== null), at = best(tasks.whole, under(room, tasks.whole), [...taken, ...others], i);
    // a list over the chamber of another would hide what happens there
    if (at && bodies.every((body, j) => j === i || shared(body, at) < 120)) Object.assign(spots[i], { tasks: at, alone: false });
  });
  return spots;
}
const middle = ({ x, floor }: Room, { width: w, height: h }: Size): Rect => [x - w / 2, floor + GAP, x + w / 2, floor + GAP + h];
