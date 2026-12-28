/** Where each project sits on the land. Pure: the same projects in the same order give the same places. */
import { chance, seedOf, type Point } from "./math.ts";

export const LAND = { width: 1600, height: 720 };
const CENTER: Point = [LAND.width / 2, LAND.height / 2 + 4];
/** Half of the room a project needs for its mouth and its name. */
export const ROOM = { width: 75, height: 51 };
/** The first seats wait for a star, so that putting one on moves nobody away from the middle. */
const FOR_STARS = 3;
/** Up to this many projects sit closer together, in two rows, so that all of their cards fit in the window at once. The first
 * three seats are those of every land. Who has no star begins in the other row, so that a star finds its seat free. Up to
 * three stay in one row, with or without stars: two rows of cards do not fit in a low window. */
export const FEW = 6;
const CLOSE: Point[] = [[0, 0], [-156, 13], [156, -13], [82, -121], [-84, -109], [238, -122]].map(([x, y]) => [CENTER[0] + x, CENTER[1] + y]);
const ROW = 3, NO_STAR = [3, 4, 5, 2, 1, 0];
/** How many seats further out a project may land, by its own name: neighbours in the list are not always neighbours here. */
const SPREAD = 8;

/** How far from the middle, on a land wider than tall. */
export const farness = ([x, y]: Point) => Math.hypot(((x - CENTER[0]) / LAND.width) ** 2, ((y - CENTER[1]) / LAND.height) ** 2) ** 0.5;

const seats: Point[] = [[0, 0], [-156, 13], [156, -13]].map(([x, y]) => [CENTER[0] + x, CENTER[1] + y]);
const draw = chance(29);
/** The seats grow outwards from the middle, one by one, so a longer list never changes the start of a shorter one. */
function seat(index: number): Point {
  while (seats.length <= index) {
    const edge = Math.max(...seats.map(farness));
    let best: Point | null = null;
    for (let reach = 0.2; !best; reach += 0.1) {
      for (let i = 0; i < 700; i++) {
        const at: Point = [CENTER[0] + (draw() * 2 - 1) * (edge + reach) * LAND.width, CENTER[1] + (draw() * 2 - 1) * (edge + reach) * LAND.height];
        const wide = ROOM.width * 2 + 14 + draw() * 24, tall = ROOM.height * 2 + 14 + draw() * 20;
        if ((!best || farness(at) < farness(best)) && seats.every(([x, y]) => Math.abs(x - at[0]) >= wide || Math.abs(y - at[1]) >= tall)) best = at;
      }
    }
    seats.push(best);
  }
  return seats[index];
}

/** One more project at the end of the list moves none of the others, and a new star moves whoever sat on its seat. The
 * exception: from FEW to one more, all but the first three stars move once, to the seats of a land that can grow. From three to four, who has no star
 * moves to the other row. And
 * among few, who loses a neighbour without a star may move up. */
export function placeLand(plots: { id: string; star: number | null }[]): Map<string, Point> {
  const places = new Map<string, Point>(), taken = new Set<number>(), few = plots.length <= FEW;
  const sit = (id: string, index: number) => { taken.add(index); places.set(id, few ? CLOSE[index] : seat(index)); };
  plots.filter((plot) => plot.star !== null).sort((a, b) => a.star! - b.star!).forEach((plot, i) => sit(plot.id, i));
  for (const plot of plots) {
    if (plot.star !== null) continue;
    if (few) { sit(plot.id, NO_STAR.find((i) => !taken.has(i) && (i < ROW || plots.length > ROW))!); continue; }
    const own = chance(seedOf(plot.id));
    let best = -1, least = Infinity;
    for (let i = FOR_STARS, free = 0; free <= SPREAD; i++) {
      const cost = i + own() * SPREAD;
      if (taken.has(i)) continue;
      free++;
      if (cost < least) [least, best] = [cost, i];
    }
    sit(plot.id, best);
  }
  return places;
}
