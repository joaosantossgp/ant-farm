/** The other end of `helper.ts`: heavy pictures, away from the page's own time. */
import { paintEarth, raiseEarth } from "./earth.ts";
import { paintHills, raiseHills } from "./hills.ts";
import { paintView, raise, type Heights, type View } from "./ground.ts";
import { placeNest, type NestPlan } from "./nestPlaces.ts";
import { paintNest, type NestOrder } from "./nestGround.ts";

export type NestAsk = Omit<NestOrder, "plan"> & { rooms: { id: number }[]; planWidth: number; planHeight: number; before?: NestPlan };
/** What can be asked, and what comes back. */
export type Jobs = {
  raise: [Heights, ReturnType<typeof raise>];
  view: [View, ImageBitmap];
  nest: [NestAsk, { plan: NestPlan; picture: ImageBitmap }];
};
const work: { [K in keyof Jobs]: (ask: Jobs[K][0]) => Jobs[K][1] } = {
  raise: (ask) => (ask.kind === "hills" ? raiseHills(ask) : ask.kind === "earth" || ask.kind === "light" ? raiseEarth(ask) : raise(ask)),
  view: (ask) => (ask.kind === "hills" ? paintHills(ask) : ask.kind === "earth" || ask.kind === "light" ? paintEarth(ask) : paintView(ask)),
  nest: ({ rooms, planWidth, planHeight, before, ...order }) => {
    const plan = placeNest(rooms, planWidth, planHeight, before);
    return { plan, picture: paintNest({ ...order, plan }) };
  },
};

/** `gc` is there because `BROWSER` in ant_farm/__main__.py asks for it. The answer goes first. */
const port = self as unknown as { onmessage: (e: MessageEvent<[keyof Jobs, never]>) => void; postMessage(message: unknown, move: Transferable[]): void; gc?: () => void };
port.onmessage = ({ data: [kind, ask] }) => {
  const done = work[kind](ask);
  port.postMessage(done, done instanceof ImageBitmap ? [done] : "picture" in done ? [done.picture] : []);
  port.gc?.();
};
