/** The parts of the scene that need no page, run by Node itself: from where the land is looked at, and the helper that breaks. */
import assert from "node:assert/strict";
import { test } from "node:test";

import { Camera } from "../ui/src/scene/camera.ts";
import { Helper } from "../ui/src/scene/helper.ts";
import { placeLand } from "../ui/src/scene/places.ts";

const camera = (width: number, height: number) => Object.assign(new Camera(), { width, height, mouths: [0, 0, 1500, 800], count: 40 });
/** The land of `count` invented projects in a window with the bars of the page. */
const land = (count: number, stars: number, width: number, height: number) => {
  const at = [...placeLand(Array.from({ length: count }, (_, i) => ({ id: `invented-${i}`, star: i < stars ? i : null }))).values()], xs = at.map((p) => p[0]), ys = at.map((p) => p[1]);
  const c = Object.assign(new Camera(), { width, height, count, margin: { left: 18, top: 64, right: 18, bottom: 50 }, card: { width: 238, height: 211 }, mouths: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
  c.jump(c.whole());
  return { c, at: at.map(([x, y]) => c.toWindow(x, y)) };
};

test("camera: back from a nest it is never farther than all of the land", () => {
  const c = camera(900, 520), near = c.center(700, 400, 2);
  c.jump(c.whole());
  const small = { ...c.eye };
  Object.assign(c, { width: 1536, height: 810 });
  assert.ok(c.isTooFar);
  assert.deepEqual(c.back(small), c.whole());
  assert.deepEqual(c.back(null), c.whole());
  assert.equal(c.back(near).z, 2);
});

for (const count of [1, 2, 3, 6]) for (const [width, height] of [[1366, 720], [1366, 768], [1536, 810]]) for (const stars of [0, 1, count])
  test(`camera: ${count} projects, ${stars} with a star, at ${width} by ${height}: every card fits and none covers another`, () => {
    const { c, at } = land(count, stars, width, height);
    assert.ok(c.eye.z >= 2.3 && c.eye.z <= 2.55 && c.isWhole, `${c.eye.z}`);
    // a card stands beside its mouth, with the name on its head
    const cards = at.map(([x, y]) => [x - 28, y - 122, x + 284, y + 122]);
    for (const [a, b, r, d] of cards) assert.ok(a >= 18 && b >= 64 && r <= width - 18 && d <= height - 50, `${[a, b, r, d]}`);
    cards.forEach((p, i) => { for (const q of cards.slice(0, i)) assert.ok(p[0] >= q[2] || q[0] >= p[2] || p[1] >= q[3] || q[1] >= p[3]); });
    const back = c.within(c.eye);
    assert.ok(Math.hypot(back.x - c.eye.x, back.y - c.eye.y) < 1e-6, "all of the land stays where it is");
  });

test("camera: from seven on all of the names, and nothing else for 12 and 40", () => {
  const { c } = land(7, 3, 1366, 768), of = (count: number) => land(count, 3, 1536, 810).c;
  assert.ok(c.eye.z > 1.5 && c.eye.z < 2, `${c.eye.z}`);
  for (const count of [12, 40]) {
    const many = of(count), [a, b, r, d] = many.mouths;
    assert.equal(many.eye.z, Math.min(1500 / (r - a + 148), 696 / (d - b + 96), 1.5));
  }
});

/** Answers by hand, one job at a time, as the real worker does. */
class FakeWorker {
  static all: FakeWorker[] = [];
  asked: string[] = [];
  onmessage!: (e: { data: string }) => void;
  onerror!: (e: { message: string; preventDefault(): void }) => void;
  constructor() { FakeWorker.all.push(this); }
  postMessage([kind]: [string]) { this.asked.push(kind); }
  terminate() {}
  answer() { this.onmessage({ data: "done" }); }
  break() { this.onerror({ message: "broken", preventDefault() {} }); }
}
const helper = () => {
  FakeWorker.all = [];
  (globalThis as { Worker: unknown }).Worker = FakeWorker;
  const made = new Helper(), said: string[] = [], ask = (seat: "raise" | "nest" | "near", kind: "raise" | "nest" | "view") => made.ask(seat, kind, {} as never, () => said.push(`${seat} done`), () => said.push(`${seat} failed`));
  return { said, ask, last: () => FakeWorker.all.at(-1)! };
};

test("helper: whatever breaks, a new worker is given the land before anything else", () => {
  const { said, ask, last } = helper();
  ask("raise", "raise"); last().answer();
  ask("nest", "nest"); last().break();
  assert.deepEqual(last().asked, ["raise"]);
  last().answer();
  assert.deepEqual(last().asked, ["raise", "nest"]);
  last().break(); // given up, and said
  assert.equal(said.at(-1), "nest failed");
  ask("near", "view");
  assert.deepEqual(last().asked, ["raise"]);
  last().answer(); last().answer();
  assert.deepEqual(said, ["raise done", "raise done", "nest failed", "raise done", "near done"]);
  assert.equal(FakeWorker.all.length, 3);
});

test("helper: a land that cannot be raised is tried twice and said once", () => {
  const { said, ask, last } = helper();
  ask("raise", "raise"); last().break(); last().break();
  assert.deepEqual(said, ["raise failed"]);
  ask("nest", "nest"); last().answer();
  assert.deepEqual(said, ["raise failed", "nest done"]);
});

// ---------------------------------------------------------------- who works in a nest
(globalThis as { Path2D: unknown }).Path2D = class {}; // the bodies are made of them, and nothing is drawn here
const { placeNest } = await import("../ui/src/scene/nestPlaces.ts");
const { rim, surface } = await import("../ui/src/scene/nestGround.ts");
const { Road } = await import("../ui/src/scene/road.ts");
const { placeOf, Workers } = await import("../ui/src/scene/workers.ts");
type Task = { state?: "runs" | "waits" | "failed" | "done"; work: "carrier" | "gardener" | "soldier" | "scout"; ai?: string };
const nest = (count: number, width = 1366, height = 718) => {
  const plan = placeNest(Array.from({ length: count }, (_, i) => ({ id: i + 1 })), width, height), roads = plan.rooms.map((room) => new Road(plan, room, 64)), workers = new Workers();
  const tell = (tasks: Task[], seen: boolean, moves = true) => workers.set(plan.rooms.flatMap((room, i) => {
    const place = placeOf({ id: room.id, title: "", state: "runs", ai: "invented", ...tasks[i] });
    return place ? [{ ...place, room, road: roads[i] }] : [];
  }), plan.rooms, seen, moves);
  return { plan, roads, workers, tell };
};

for (const [width, height] of [[1366, 718], [900, 600]]) for (const count of [1, 4, 12])
  test(`nest: with ${count} tasks at ${width} by ${height} no body goes through the soil`, () => {
    const { plan, roads } = nest(count, width, height);
    plan.rooms.forEach((room, i) => {
      const road = roads[i], edge = rim(room);
      const inRoom = (x: number, y: number) => edge.reduce((odd, [a, b], k) => { const [c, d] = edge.at(k - 1)!; return (b > y) !== (d > y) && x < ((c - a) * (y - b)) / (d - b) + a ? !odd : odd; }, false);
      const soil = (x: number, y: number) => (inRoom(x, y) ? 0 : Math.max(0, Math.min(y - surface(plan, x), ...edge.map(([a, b]) => Math.hypot(a - x, b - y)),
        ...[...plan.tunnels, room.branch].flatMap((t) => t.line.map(([a, b], k) => Math.hypot(a - x, b - y) - (t.from + ((t.to - t.from) * k) / (t.line.length - 1)))))));
      for (let d = road.scouts[1][0]; d < road.floor[1]; d += 5) {
        const s = road.size(d, room.half * 0.0104), { x, y, angle, roll } = road.at(d, 1, 30 * s), cos = Math.cos(angle) * s, sin = Math.sin(angle) * s, flat = Math.max(0.3, Math.abs(roll));
        // the tail, the head, the back and the feet
        for (const [u, v] of [[-48, -26], [44, -26], [0, -44], [-30, 0], [30, 0]]) assert.ok(soil(x + cos * u - sin * v * flat, y + sin * u + cos * v * flat) < 6.5, `room ${room.id} at ${d} of ${road.length}`);
      }
      assert.ok(road.brow < road.scouts[1][0] && road.scouts[0][1] < road.door[0] && road.door[1] < road.floor[0], "the places come one after the other");
    });
  });

test("nest: opened, and with little motion, everybody is in place, each kind in its own", () => {
  for (const moves of [true, false]) {
    const { roads, workers, tell } = nest(4);
    tell([{ work: "carrier" }, { work: "gardener" }, { work: "soldier" }, { work: "scout" }], false, moves);
    const [carrier, gardener, soldier, scout] = workers.all, within = (d: number, [a, b]: readonly [number, number]) => d >= a - 1 && d <= b + 1;
    assert.ok(carrier.d > roads[0].brow && carrier.d < roads[0].floor[0]);
    assert.ok(within(gardener.d, roads[1].floor) && within(soldier.d, roads[2].door) && within(scout.d, roads[3].scouts[0]));
  }
});

test("nest: when the stage changes one goes out, one comes in, they greet once, and nobody jumps", () => {
  const { roads, workers, tell } = nest(1);
  tell([{ work: "carrier" }], false);
  tell([{ work: "gardener" }], true);
  let greeted = 0, seconds = 0;
  const before = new Map(workers.all.map((w) => [w, w.d]));
  for (; seconds < 120 && (workers.all.length > 1 || workers.all[0].d < roads[0].floor[0] - 1); seconds += 1 / 30) {
    workers.step(1 / 30, []);
    assert.ok(workers.all.length <= 2);
    for (const w of workers.all) { assert.ok(Math.abs(w.d - (before.get(w) ?? 0)) < 6); before.set(w, w.d); }
    greeted = Math.max(greeted, ...workers.all.map((w) => w.greets));
  }
  assert.ok(greeted > 1 && seconds < 45, `${seconds}`);
  assert.deepEqual(workers.all.map((w) => w.post.caste), ["gardener"]);
});

test("nest: changes in a row end in the last one, and never more than two for a task", () => {
  const { workers, tell } = nest(1), row = ["gardener", "soldier", "scout", "carrier", "soldier"] as const;
  tell([{ work: "carrier" }], false);
  for (const work of row) { tell([{ work }], true); for (let i = 0; i < 60; i++) { workers.step(1 / 30, []); assert.ok(workers.all.length <= 2); } }
  for (let i = 0; i < 30 * 120; i++) workers.step(1 / 30, []);
  assert.deepEqual(workers.all.map((w) => w.post.caste), ["soldier"]);
});

test("nest: who reviews goes to the call itself, and a task that failed is left", () => {
  const { roads, workers, tell } = nest(1);
  tell([{ work: "soldier" }], false);
  const [soldier] = workers.all;
  tell([{ state: "waits", work: "soldier" }], true);
  for (let i = 0; i < 30 * 30; i++) workers.step(1 / 30, []);
  assert.ok(workers.all[0] === soldier && soldier.calls && soldier.d > roads[0].floor[0]);
  tell([{ state: "failed", work: "soldier" }], true);
  assert.equal(workers.all.length, 1, "it walks out");
  for (let i = 0; i < 30 * 60; i++) workers.step(1 / 30, []);
  assert.equal(workers.all.length, 0);
});
