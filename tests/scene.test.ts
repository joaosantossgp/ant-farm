/** The parts of the scene that need no page, run by Node itself: from where the land is looked at, how far the ground goes, and the helper that breaks. */
import assert from "node:assert/strict";
import { test } from "node:test";

import { Camera, type Eye, type Rect } from "../ui/src/scene/camera.ts";
import { isInside } from "../ui/src/scene/contours.ts";
import { paintView, raise, widen } from "../ui/src/scene/ground.ts";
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

/** The painted soil, kept as lines: enough of a canvas for `paintView`, that Node does not have. */
const soil = (eye: Eye, width: number, height: number) => {
  const painted: Float32Array[][] = [], pen: Record<string, unknown> = { fill: (path: { lines: number[][] }) => { if (pen.fillStyle === "soil") painted.push(path.lines.filter((p) => p.length).map((p) => Float32Array.from(p))); } };
  Object.assign(globalThis, {
    Path2D: class { lines: number[][] = []; moveTo() { this.lines.push([]); } quadraticCurveTo(x: number, y: number) { this.lines.at(-1)!.push(x, y); } lineTo() {} bezierCurveTo() {} closePath() {} },
    OffscreenCanvas: class { getContext() { return new Proxy(pen, { get: (all, name: string) => all[name] ?? (() => {}) }); } transferToImageBitmap() {} },
  });
  paintView({ x: eye.x, y: eye.y, zoom: eye.z, width, height, scale: 1, light: false, sky: "", ink: "", colors: { red: "soil" } as never });
  return (x: number, y: number) => painted.some((lines) => lines.filter((p) => isInside(p, x, y)).length % 2);
};
const raised = (count: number, reach: Rect) => raise({ hills: [...placeLand(Array.from({ length: count }, (_, i) => ({ id: `invented-${i}`, star: null }))).values()].map(([x, y], i) => ({ x, y, size: 45, turn: i, height: 0.8, soil: "red" as never })), trails: [], reach });
/** The margins of the page with the list open, `Home.tsx`, at 1366 wide. */
const LISTED = { left: 978, top: 64, right: 18, bottom: 50 };
const opened = (count: number, width: number, height: number, left: number) => { const { c } = land(count, 0, width, height); c.margin = { ...LISTED, left }; c.jump(c.whole()); return c; };

for (const [count, width, height, left] of [[40, 1366, 768, LISTED.left], [40, 1366, 768, 18], [40, 1250, 720, 1032], [3, 1366, 768, LISTED.left]])
  test(`ground: ${count} projects at ${width} by ${height}, ${left} covered: it reaches the edges wherever the camera stops`, () => {
    const c = opened(count, width, height, left), { z } = c.whole();
    raised(count, c.reach);
    for (const near of [1, 1.2, 1.46, 2]) for (const x of [-1e6, 1e6]) for (const y of [-1e6, 1e6]) {
      const eye = c.within({ x, y, z: Math.min(3.2, z * near) }), has = soil(eye, width, height);
      for (let i = 0; i <= 12; i++) for (const [X, Y] of [[i / 12, 0], [i / 12, 1], [0, i / 12], [1, i / 12]])
        assert.ok(has(eye.x + ((X - 0.5) * width) / eye.z, eye.y + ((Y - 0.5) * height) / eye.z), `${near} times nearer, at ${X}, ${Y} of the window`);
    }
  });

test("camera: with 40 projects the window sees past the ground when the list opens, and not when it closes", () => {
  const c = opened(40, 1366, 768, 18), closed = c.reach;
  assert.equal(c.seesPast(closed), false);
  c.margin = LISTED;
  assert.equal(c.seesPast(closed), true);
  const listed = c.reach;
  c.margin = { ...LISTED, left: 18 };
  assert.equal(c.seesPast(listed), false);
});

test("ground: only an open list asks for more points, and for half as many again at the most", () => {
  const near = { x: -660, y: -440, step: 5, nx: 585, ny: 324 }, points = (count: number, left: number) => { const { grid } = widen(near, opened(count, 1366, 768, left).reach); return (grid.nx * grid.ny) / (near.nx * near.ny); };
  assert.equal(points(3, 18), 1);
  assert.equal(points(40, 18), 1);
  assert.ok(points(40, LISTED.left) > 1 && points(40, LISTED.left) < 1.55, `${points(40, LISTED.left)}`);
  const { atX, atY } = widen(near, opened(40, 1366, 768, LISTED.left).reach);
  assert.deepEqual([-660, 0, 2260].map(atX), [-660, 0, 2260]);
  assert.deepEqual([-440, 0, 1175].map(atY), [-440, 0, 1175]);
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

const { crest, placeHills, riseOf, roadOf, rowsFor } = await import("../ui/src/scene/hills.ts");
for (const count of [1, 3, 7, 40, 90])
  test(`hills: ${count} projects: each has room for its nest, stands on its hill, and who has a star is nearest`, () => {
    const plots = Array.from({ length: count }, (_, i) => ({ id: `invented-${i}`, star: i === count - 1 ? 0 : null })), seats = placeHills(plots, () => 45), rows = rowsFor(count), all = [...seats.values()];
    assert.equal(seats.size, count);
    assert.equal(seats.get(plots.at(-1)!.id)!.row, 0);
    all.forEach(({ at: [x, y], row, s }, i) => {
      assert.ok(Math.abs(crest(x, row, rows[row]) - riseOf(45, s) - y) < 1e-9);
      for (const o of all.slice(0, i)) if (o.row === row) assert.ok(Math.abs(o.at[0] - x) > 150, `${o.at[0]} and ${x}`);
      // the chambers go down to about 100 under a mouth, and the next hill comes in front of them
      if (row) assert.ok(crest(x, row - 1, rows[row - 1]) - y > 105 * s, `${crest(x, row - 1, rows[row - 1]) - y} at row ${row}`);
      for (const p of roadOf([x, y], row, s, count, 45, 1)) assert.ok(Math.abs(p[1] - y) < 60 * s);
    });
  });

test("earth: far from what was dug nothing is asked, and it grows with the distance", async () => {
  const { around } = await import("../ui/src/scene/earth.ts"), grid = { x: 0, y: 0, step: 5, nx: 60, ny: 60 }, f = around([{ x: 150, y: 150, X: 150, Y: 150, r: 10, k: 1 }], grid, 80, 0), at = (x: number) => f[30 * 60 + x / 5];
  assert.ok(at(150) < 0 && Math.abs(at(180) - 20) < 1e-3 && at(200) > at(180));
  assert.equal(at(280), 80);
});
