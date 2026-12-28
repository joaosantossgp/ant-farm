/** The other end of `helper.ts`: heavy pictures, away from the page's own time. */
import { paintView, raise, type Heights, type View } from "./ground.ts";
import { placeNest, smaller, type Big, type NestPlan } from "./nestPlaces.ts";
import { paintNest, type NestOrder } from "./nestGround.ts";

export type NestAsk = Omit<NestOrder, "plan"> & { planWidth: number; planHeight: number; before?: NestPlan; big?: Big;
  /** Dug already: only its picture is asked for. */
  ready?: NestPlan;
  /** Seen from inside the ground: no grass, and the main tunnel comes from over the window. */
  deep?: true;
  /** `share`: of the largest chamber. 0 keeps its place and digs nothing. */
  rooms: { id: number; share?: number }[];
};
/** What can be asked, and what comes back. */
export type Jobs = {
  raise: [Heights, ReturnType<typeof raise>];
  view: [View, ImageBitmap];
  nest: [NestAsk, { plan: NestPlan; picture: ImageBitmap }];
};
const work: { [K in keyof Jobs]: (ask: Jobs[K][0]) => Jobs[K][1] } = {
  raise,
  view: paintView,
  nest: ({ rooms, planWidth, planHeight, before, big, ready, deep, ...order }) => {
    if (ready) return { plan: ready, picture: paintNest({ ...order, plan: ready }) };
    const plan = placeNest(rooms, planWidth, planHeight, before, big), shares = new Map(rooms.map(({ id, share = 1 }) => [id, share]));
    plan.rooms = plan.rooms.filter(({ id }) => shares.get(id)).map((room) => (shares.get(room.id) === 1 ? room : smaller(room, shares.get(room.id)!)));
    if (deep) { plan.tunnels.find((t) => t.line[0][0] === plan.mouth)!.line.unshift([plan.mouth, -90]); plan.base = -90; }
    return { plan, picture: paintNest({ ...order, plan }) };
  },
};

const port = self as unknown as { onmessage: (e: MessageEvent<[keyof Jobs, never]>) => void; postMessage(message: unknown, move: Transferable[]): void };
port.onmessage = ({ data: [kind, ask] }) => {
  const done = work[kind](ask);
  port.postMessage(done, done instanceof ImageBitmap ? [done] : "picture" in done ? [done.picture] : []);
};
