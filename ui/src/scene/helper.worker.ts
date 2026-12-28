/** The other end of `helper.ts`: heavy pictures, away from the page's own time. */
import { paintView, raise, type Heights, type View } from "./ground.ts";
import { placeNest, shift, smaller, type NestPlan } from "./nestPlaces.ts";
import { paintNest, type NestPicture } from "./nestPicture.ts";
import type { NestOrder } from "./nestGround.ts";

export type NestAsk = Omit<NestOrder, "plan"> & { planLeft: number; planWidth: number; planHeight: number; before?: NestPlan;
  /** `share`: of the largest chamber. 0 keeps its place and digs nothing. `grown`: how large its garden is; null when nobody knows. */
  rooms: { id: number; share: number; grown: number | null }[];
  /** Dug before, and only another view of it is asked. */
  plan?: NestPlan;
};
/** What can be asked, and what comes back. */
export type Jobs = {
  raise: [Heights, ReturnType<typeof raise>];
  view: [View, ImageBitmap];
  nest: [NestAsk, NestPicture & { plan: NestPlan }];
};
const work: { [K in keyof Jobs]: (ask: Jobs[K][0]) => Jobs[K][1] } = {
  raise,
  view: paintView,
  nest: ({ rooms, planLeft, planWidth, planHeight, before, plan: dug, ...order }) => {
    const plan = dug ?? shift(placeNest(rooms, planWidth, planHeight, order.height - planHeight + 90, before && shift(before, 0)), planLeft), shares = new Map(rooms.map(({ id, share }) => [id, share]));
    if (!dug) plan.rooms = plan.rooms.filter(({ id }) => shares.get(id)).map((room) => (shares.get(room.id) === 1 ? room : smaller(room, shares.get(room.id)!)));
    return { plan, ...paintNest({ ...order, plan }, new Map(rooms.map(({ id, grown }) => [id, grown]))) };
  },
};

/** `gc` is there because `BROWSER` in ant_farm/__main__.py asks for it. The answer goes first. */
const port = self as unknown as { onmessage: (e: MessageEvent<[keyof Jobs, never]>) => void; postMessage(message: unknown, move: Transferable[]): void; gc?: () => void };
port.onmessage = ({ data: [kind, ask] }) => {
  const done = work[kind](ask);
  port.postMessage(done, done instanceof ImageBitmap ? [done] : "front" in done ? [done.front, done.back, ...done.shines.map(({ picture }) => picture)] : []);
  port.gc?.();
};
