/** All that is painted once of a view of a nest: the soil at the glass, what one sees behind it, and the light of each chamber. Runs in the helper. */
import { dirOf, throatOf, tubeOf, waysOf } from "./road.ts";
import { moundOf } from "./garden.ts";
import { pictureOf, type Point } from "./math.ts";
import { haze } from "./matter.ts";
import { lampOf, paintCave, type Shine, type Tube } from "./nestCave.ts";
import { paintGround, type NestOrder } from "./nestGround.ts";
import { RIB, type Sheet } from "./cave.ts";

export type NestPicture = { front: ImageBitmap; back: ImageBitmap; shines: Shine[] };
/** `grown`: of the garden of each chamber, by its id; null has none. */
export function paintNest(order: NestOrder, grown: Map<number, number | null>): NestPicture {
  const { plan } = order, out = { dir: dirOf(plan), far: 90 }, whole = (sheet: Sheet): Tube => ({ sheet, from: 0, room: null, mound: null, lamp: null });
  const tubes = [whole(throatOf(plan)), ...plan.tunnels.map((t) => whole(tubeOf(plan, t)))];
  for (const room of plan.rooms) {
    const size = grown.get(room.id) ?? null, mound = size === null ? null : moundOf(room, size), { ground } = waysOf(plan, room, out, { mound });
    tubes.push({ sheet: ground, from: ground.fork, room, mound, lamp: lampOf(room) });
  }
  const { back, shines } = paintCave(order, tubes), dug = tubes.map(({ sheet, from }) => outline(sheet, from)), { front } = paintGround(order, dug);
  // the throat is the first of them, then the tunnels, then the chambers
  for (const { limb, back: far, line: [start] } of plan.tunnels) if (far) haze(front.getContext("2d")!, order, dug.filter((_, i) => i > 0 && (plan.tunnels[i - 1] ?? plan.rooms[i - 1 - plan.tunnels.length]).limb === limb), start, far);
  return { front: pictureOf(front), back, shines };
}
/** What it leaves open at the glass. */
export function outline(sheet: Sheet, from: number): Point[] {
  const ribs = sheet.ribs.slice(Math.floor(from / RIB));
  return [...ribs.map((r) => r.a), ...ribs.reverse().map((r) => r.b)];
}
