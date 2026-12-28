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
