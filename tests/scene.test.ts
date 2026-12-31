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
/** Margins that leave the land a narrow strip, as an open sheet does in a narrow window, `Home.tsx`. */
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

test("helper: the page hears each time it breaks, as an error that nobody caught", () => {
  const { ask, last } = helper(), heard: unknown[] = [], page = globalThis as { dispatchEvent?: unknown; ErrorEvent?: unknown }, before = page.ErrorEvent;
  page.dispatchEvent = (event: unknown) => heard.push(event);
  page.ErrorEvent = class { constructor(type: string, { message, filename }: ErrorEventInit) { Object.assign(this, { type, message, filename }); } };
  ask("raise", "raise"); last().break(); last().break();
  delete page.dispatchEvent; page.ErrorEvent = before;
  assert.deepEqual(heard.map((event) => ({ ...event as object })), Array(2).fill({ type: "error", message: "broken", filename: "ui/src/scene/helper.ts" }));
});

test("helper: a land that cannot be raised is tried twice and said once", () => {
  const { said, ask, last } = helper();
  ask("raise", "raise"); last().break(); last().break();
  assert.deepEqual(said, ["raise failed"]);
  ask("nest", "nest"); last().answer();
  assert.deepEqual(said, ["raise failed", "nest done"]);
});

// ---------------------------------------------------------------- who lives in a nest
(globalThis as { Path2D: unknown }).Path2D = class {}; // the bodies are made of them, and nothing is drawn here
const { placeNest, shift } = await import("../ui/src/scene/nestPlaces.ts");
const { placeTree } = await import("../ui/src/scene/nestTree.ts");
const { Colony, FIRST, largerIn, PITCH, sizeIn } = await import("../ui/src/scene/colony.ts");
const { waysOf } = await import("../ui/src/scene/road.ts");
const { long, RIB, seen, sub } = await import("../ui/src/scene/cave.ts");
const { BALL, Parts } = await import("../ui/src/scene/body.ts");
const { grownBy, moundOf, pile } = await import("../ui/src/scene/garden.ts");
const { apart } = await import("../ui/src/scene/walk.ts");
const dug = (count: number, width = 1366, height = 718, tree = false) => {
  const plan = (tree ? placeTree : placeNest)(Array.from({ length: count }, (_, id) => ({ id })), width, height, 140), dir = plan.mouth < width / 2 ? 1 : -1, beds = plan.rooms.map((room) => ({ mound: moundOf(room, grownBy(3)) }));
  return { plan, beds, ways: plan.rooms.map((room, i) => waysOf(plan, room, { dir, far: FIRST + 800 }, beds[i])) };
};

for (const tree of [false, true]) for (const [width, height] of [[1920, 940], [1366, 718], [900, 546], [473, 546]]) for (const count of tree ? [1, 8, 20] : [1, 4, 8, 15])
  test(`${tree ? "tree" : "nest"}: with ${count} parts at ${width} by ${height} every way is whole, from the ground to its chamber`, () => {
    const { plan, ways } = dug(count, width, height, tree), middle = ({ a, b }: { a: number[]; b: number[] }) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    plan.rooms.forEach((room, i) => {
      const { ground, deep, under } = ways[i], [x, y] = room.branch.line[0], from = middle(ground.ribs[Math.round(ground.fork / RIB)]);
      // a side tunnel begins inside of the one it comes from, and is dug from there
      assert.ok(plan.tunnels.some(({ line, from: thick }) => line.some(([a, b]) => Math.hypot(a - x, b - y) < thick)), `the tunnel of ${room.id} joins no other`);
      assert.ok(Math.hypot(from[0] - x, from[1] - y) < 8, `the tunnel of ${room.id} is dug ${Math.hypot(from[0] - x, from[1] - y)} from where it begins`);
      for (const road of [ground, deep, under]) {
        for (const v of [0.05, 0.5, 0.95]) for (let d = RIB; d <= road.length; d += RIB) assert.ok(long(sub(road.point(d, v), road.point(d - RIB, v))) < 16, `the way to ${room.id} breaks at ${d}`);
      }
      for (const road of [ground, under]) assert.ok(road.door < road.floor[0] && road.floor[1] < road.length, `the places in ${room.id}, ${room.half} wide, come one after the other: ${road.inside} ${road.door} ${road.floor} ${road.length}`);
    });
  });

type Told = import("../ui/src/scene/types.ts").Leaf;
/** An invented project of `count` parts, and a minute of its life in a second. */
const colony = (count: number, tree = false) => {
  const { plan, ways, beds } = dug(count, 1366, 718, tree);
  const homes = plan.rooms.map((room, i) => ({ part: `p${room.id}`, room, seed: room.seat, ways: ways[i], bed: beds[i] }));
  const c = Object.assign(new Colony(), { whole: sizeIn(plan), larger: largerIn(plan) }), told = new Map<string | null, number | null>(homes.map((h) => [h.part, 3]));
  const tell = (leaves: Partial<Told>[], seen = true, moves = true, read = false) => c.set(leaves.map((l, i) => ({ id: i + 1, title: "Inventada", part: "p0", state: "runs", work: null, ai: null, cut: 0, ...l })), homes, told, seen, moves, read);
  /** Steps on, and holds that nobody comes, goes or jumps in sight, and that no piece of a leaf is made or lost. */
  const live = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += 1 / 30) {
      const before = new Map(c.ants.map((a) => [a, seen(a.at)]));
      c.step(1 / 30);
      each?.();
      for (const a of c.ants) { const is = seen(a.at), was = before.get(a); if (!was) { assert.ok(is[1] > 718, `${a.duty} appears in sight`); continue; } assert.ok(Math.hypot(is[0] - was[0], is[1] - was[1]) < 12, `${a.duty} jumps from ${was} to ${is}`); before.delete(a); }
      for (const [a, [, y]] of before) assert.ok(y > 718, `${a.duty} disappears in sight`);
    }
  };
  /** All but the small ones, which live on each garden. */
  const others = () => c.ants.filter((a) => a.duty !== "tender"), duties = () => others().map((a) => a.duty).sort(), hidden = () => others().every((a) => a.duty === "lookout" || seen(a.at)[1] > 718);
  return { c, tell, live, told, hidden, others, duties };
};

test("parts: a leaf called, cut, worked and laid, and nobody appears or disappears in sight", () => {
  const { c, tell, live, told, hidden, duties } = colony(3), job = () => [...c.jobs.values()][0];
  tell([{ state: "queued" }], false);
  tell([{ state: "called" }]);
  assert.ok(hidden());
  live(5);
  const lookout = c.ants.find((a) => a.duty === "lookout")!, at = c.ants[0].home.ways.deep.onGround(job().at);
  assert.ok(Math.abs(lookout.d - at) < 60, "the lookout is at the leaf within seconds of the click");
  tell([{ work: "scout" }]);
  live(25);
  assert.ok(job().met && job().left === 1 && job().pile === 0);
  for (let cut = 0; cut <= 1; cut += 0.1) { tell([{ work: "carrier", cut }]); live(4); assert.ok(job().pile <= cut + 0.35); }
  const pile = job().pile;
  tell([{ work: "gardener", cut: 1 }]);
  assert.equal(job().pile, pile, "a change of stage brings nothing in by itself");
  live(30);
  tell([{ work: "soldier", cut: 1 }]);
  live(15);
  assert.ok(job().left === 0 && job().pile > 0.97, `${job().left} ${job().pile}`);
  told.set("p0", 4);
  tell([{ state: "done", cut: 1 }]);
  assert.equal(c.shown("p0"), 3, "the grain is counted when it is laid");
  let glowed = false;
  live(60, () => { glowed ||= c.glows.length === 1; });
  assert.ok(glowed && c.shown("p0") === 4);
  tell([]);
  live(30);
  assert.deepEqual([c.jobs.size, duties()], [0, ["lookout"]]);
});

test("parts: refused, the leaf stays; stopped, its pieces go back out", () => {
  const { c, tell, live, others, duties } = colony(3), job = () => [...c.jobs.values()][0];
  tell([{ state: "queued" }], false);
  tell([{ state: "called" }]);
  live(4);
  tell([{ state: "queued" }]);
  live(40);
  assert.ok(job().left === 1 && job().pile === 0 && others().length === 1);
  tell([{ work: "carrier", cut: 0.7 }]);
  live(60);
  assert.ok(job().pile > 0.4);
  tell([{ state: "queued" }]);
  assert.ok(job().pile > 0.4);
  live(90);
  assert.ok(job().left > 0.99 && job().pile === 0 && others().length === 1, `${job().left} ${job().pile} ${duties()}`);
});

test("parts: opened in the middle, everybody is in place at once; two tasks of a part have a pile each", () => {
  const { c, tell, live } = colony(14);
  tell([{ work: "carrier", cut: 0.5 }, { state: "waits", cut: 0.4 }, { part: "p1", work: "gardener", cut: 1 }, { part: "p2", work: "soldier", cut: 1 }, { part: "p3", work: "scout" }], false);
  const [a, b] = c.jobs.values(), of = (duty: string) => c.ants.find((ant) => ant.duty === duty)!;
  assert.notEqual(a.spot, b.spot);
  assert.ok(of("caller").inRoom && of("gardener").inRoom && of("scout").onGround);
  assert.ok(of("soldier").arrived);
  live(20);
  const still = colony(3);
  still.tell([{ work: "carrier", cut: 0.5 }], false, false);
  still.tell([{ work: "gardener", cut: 1 }], true, false);
  assert.deepEqual(still.duties(), ["gardener", "lookout"], "with little movement nobody walks there");
});

test("parts: one calls for each side of a chamber, however many wait there, and the next one when that is answered", () => {
  const { c, tell, live } = colony(3), five = Array.from({ length: 5 }, () => ({ state: "waits", cut: 1 }) as const), callers = () => c.ants.filter((a) => a.duty === "caller" && !a.retires).map((a) => a.job!.leaf.id);
  tell(five, false);
  assert.equal(new Set([...c.jobs.values()].map((j) => j.spot)).size, 5, "a place for each pile");
  assert.deepEqual([callers(), [...c.jobs.values()].filter((j) => !j.quiet).map((j) => j.leaf.id)], [[1, 2], [1, 2]]);
  tell([{ work: "gardener", cut: 1 }, ...five.slice(1)]);
  live(30);
  assert.deepEqual(callers().sort(), [2, 3]);
});

test("parts: who leaves the queue gets a place that no other pile of its chamber has", () => {
  for (const [state, count] of [["waits", 5], ["runs", 2]] as const) {
    const { c, tell, live } = colony(3), of = (on: number) => Array.from({ length: count }, (_, i) => (i < on ? { state, work: state === "runs" ? "carrier" as const : null, cut: 0.5 } : { state: "queued" as const }));
    tell(of(0), false);
    for (let on = 1; on <= count; on++) { tell(of(on)); live(5); } // one after another
    const jobs = [...c.jobs.values()];
    assert.deepEqual(jobs.map((j) => j.spot), Array.from({ length: count }, (_, i) => i), state);
    assert.equal(c.ants.filter((a) => a.duty === "caller").length, state === "waits" ? 2 : 0);
    const together = colony(3);
    together.tell(of(0), false);
    together.tell(of(count));
    assert.equal(new Set([...together.c.jobs.values()].map((j) => j.spot)).size, count, `${state} at once`);
  }
});

test("parts: a grain is laid once, however long it is told; one let in while nobody looked is only a grain", () => {
  const { c, tell, live, told } = colony(3), done = { state: "done", cut: 1 } as const;
  tell([{ work: "soldier", cut: 1 }], false);
  told.set("p0", 4);
  const glows = new Set();
  for (let i = 0; i < 40; i++) { tell([done]); live(3, () => c.glows.forEach((glow) => glows.add(glow))); }
  assert.deepEqual([glows.size, c.jobs.size, c.shown("p0")], [1, 0, 4]);
  const later = colony(3);
  later.tell([done], false);
  later.tell([done]);
  later.live(10);
  assert.deepEqual([later.c.jobs.size, later.c.shown("p0")], [0, 3]);
});

test("parts: a task that nobody tells any more goes away without a grain, and waits a while to be told again", () => {
  const { c, tell, live, hidden, duties } = colony(3), job = () => [...c.jobs.values()][0];
  tell([{ work: "soldier", cut: 1 }], false);
  tell([]);
  live(40);
  assert.ok(hidden() && job().pile > 0.97, "its ants went home, and what they brought stays");
  assert.equal(c.shown("p0"), 3);
  tell([{ state: "waits", cut: 1 }]);
  live(20);
  assert.deepEqual(duties(), ["caller", "lookout"]);
  tell([]);
  live(120);
  assert.deepEqual([c.jobs.size, c.glows.length, c.shown("p0")], [0, 0, 3]);
});

test("parts: when the part of a task is known, what was brought in is taken there by the way outside", () => {
  const { c, tell, live } = colony(3), job = () => [...c.jobs.values()][0];
  tell([{ part: "p1", work: "carrier", cut: 0.6 }], false);
  const [before] = c.jobs.values();
  tell([{ part: "p2", work: "carrier", cut: 0.6 }]);
  assert.ok(job() === before && job().pile > 0.5, "nothing goes from one chamber to another by itself");
  live(120);
  assert.equal(job().home.part, "p2");
  assert.ok(job().pile > 0.4 && c.ants.every((a) => a.duty === "lookout" || a.duty === "tender" || a.job === job()), `${job().pile}`);
  const outside = colony(3);
  outside.tell([{ part: "p1", work: "scout" }], false);
  outside.tell([{ part: "p2", work: "scout" }]);
  outside.live(1);
  assert.deepEqual([...outside.c.jobs.values()].map((j) => [j.home.part, j.left, j.falls]), [["p2", 1, 0]], "the leaf stays where it lies");
});

test("parts: with the building over nobody carries a leaf that is not there", () => {
  const { c, tell, live, duties } = colony(3);
  tell([{ work: null, cut: 0.9 }], false);
  tell([{ work: null, cut: 1 }]);
  live(60);
  assert.deepEqual([duties(), [...c.jobs.values()][0].left], [["gardener", "lookout"], 0]);
});

test("parts: who is at work keeps its place on the ground, and many leaves lie closer", () => {
  const { c, tell } = colony(3), at = () => [...c.jobs.values()].map((j) => j.at), step = () => { for (let i = 0; i < 300; i++) c.step(1 / 30); };
  tell([{ work: "scout" }, { work: "scout" }, { state: "queued" }], false);
  assert.deepEqual(at(), [0, 1, 2].map((i) => FIRST + i * PITCH));
  tell([{ id: 2, state: "waits" }, { id: 1, work: "scout" }, { id: 3, state: "called" }]);
  step();
  assert.deepEqual([...c.jobs.values()].sort((a, b) => a.at - b.at).map((j) => j.leaf.id), [1, 2, 3]);
  c.pitch = 30;
  tell([{ work: "scout" }, { work: "scout" }, { state: "queued" }]);
  step();
  assert.ok(Math.abs(Math.max(...at()) - FIRST - 60) < 1);
});

test("parts: a start that gets no sign in the end: the scout waits a little, and goes home", () => {
  const { c, tell, live, hidden } = colony(3);
  tell([{ state: "called" }], false);
  tell([{ state: "queued" }]);
  live(2);
  assert.equal(c.ants.find((a) => a.duty === "scout")!.retires, false, "the answer may be a second behind");
  live(30);
  assert.ok(hidden());
});

test("parts: a leaf is never cut ahead of what is told, however long the building takes", () => {
  for (const usual of [60, Infinity]) { // minutes; nobody knows how long: the page tells 0 to the end
    const { c, tell, live } = colony(3), job = () => [...c.jobs.values()][0];
    tell([{ work: "carrier" }], false);
    for (let minute = 0; minute < 40; minute++) {
      const cut = Math.round((minute / usual) * 100) / 100;
      tell([{ work: "carrier", cut }]);
      const walked = new Set<number>();
      live(60, () => c.ants.forEach((a) => { if (a.duty === "carrier") walked.add(Math.round(a.d / 50)); }));
      assert.ok(walked.size > 3, "nobody stands still for a minute");
      const away = 1 - job().left;
      assert.ok(away < cut + 0.02 && away > cut - 0.06 && job().pile <= away, `minute ${minute}: told ${cut}, cut ${away}, inside ${job().pile}`);
    }
  }
});

test("parts: corrected after the review, with nothing left outside: nobody carries a leaf that is not there", () => {
  const { c, tell, live, duties, others } = colony(3), job = () => [...c.jobs.values()][0];
  tell([{ work: "soldier", cut: 1 }], false);
  tell([{ work: "carrier", cut: 0.95 }]);
  live(120, () => assert.ok(!others().some((a) => a.load)));
  assert.deepEqual([duties(), job().left, job().pile], [["gardener", "lookout"], 0, 1]);
});

test("parts: told again after a gap, a task goes on, and what is let in becomes a grain", () => {
  for (const state of ["waits", "failed", "runs"] as const) for (const cut of [0, 0.5]) for (const gap of [0.5, 2, 6]) {
    const { c, tell, live, told } = colony(3);
    tell([{ state, cut, work: "carrier" }], false);
    live(4);
    tell([]);
    live(gap);
    told.set("p0", 4);
    for (let t = 0; t < 40; t++) { tell([{ state: "done", cut: 1 }]); live(4); }
    assert.deepEqual([c.jobs.size, c.shown("p0")], [0, 4], `${state} ${cut} after ${gap} s`);
  }
});

test("parts: whatever it waits for, a task that goes back to the queue has its pieces taken out, each time", () => {
  const { c, tell, live } = colony(3), job = () => [...c.jobs.values()][0], out = () => { live(90); assert.ok(job().left > 0.99 && job().pile === 0, `${job().left} ${job().pile}`); };
  tell([{ state: "waits", cut: 0.6 }], false); // nobody who carries is there
  tell([{ state: "queued" }]);
  live(3);
  tell([{ work: "carrier", cut: 0.6 }]); // answered, before they are out
  live(60);
  tell([{ state: "waits", cut: 0.6 }]);
  live(60);
  tell([{ state: "queued" }]);
  out();
});

// ---------------------------------------------------------------- how an ant walks, and minds the others
/** Eight ants of three tasks at work, for `seconds`: `each` is told every step. */
const crowd = (seconds: number, each: (ants: InstanceType<typeof Colony>["ants"], t: number) => void) => {
  const { c, tell, live } = colony(5);
  let t = 0;
  tell([{ work: "carrier", cut: 0.2 }, { part: "p1", work: "carrier", cut: 0.3 }, { part: "p2", work: "carrier", cut: 0.1 }], false);
  for (let cut = 0.3; t < seconds; cut = Math.min(0.9, cut + 0.02)) { tell([{ work: "carrier", cut }, { part: "p1", work: "carrier", cut }, { part: "p2", work: "carrier", cut }]); live(5, () => { t += 1 / 30; each(c.ants.filter((a) => !a.waits), t); }); }
};

test("ants: a foot on the ground stays where it is, three of them are always down, and more under a load", () => {
  const feet = new Map<object, { p: number[]; up: boolean }[]>(), down = { leaf: [0, 0], none: [0, 0] };
  crowd(60, (ants) => {
    for (const ant of ants) {
      const now = ant.feet.map((f) => ({ p: [...f.p], up: f.up })), was = feet.get(ant), count = now.filter((f) => !f.up).length;
      feet.set(ant, now);
      if (!was) continue;
      now.forEach((foot, i) => { if (!foot.up && !was[i].up) assert.deepEqual(foot.p, was[i].p, `a foot of the ${ant.duty} slides`); });
      assert.ok(count >= 3, `the ${ant.duty} stands on ${count} feet`);
      if (ant.speed > 20 * ant.size) { const of = down[ant.load === "leaf" ? "leaf" : "none"]; of[0] += count; of[1]++; }
    }
  });
  assert.ok(down.leaf[1] > 500 && down.none[1] > 500, "with a leaf and with none they walk");
  assert.ok(down.leaf[0] / down.leaf[1] > down.none[0] / down.none[1] + 0.3, "who carries keeps more feet down");
});

test("ants: they go out, cut, carry the piece down to the pile, meet and clean themselves, and who carries is slower", () => {
  const speeds = { leaf: [0, 0], none: [0, 0] }, went = new Set<number>(), out = new Map<object, boolean>(), waste = new Set<object>();
  let met = 0, cleaned = 0, pairs = 0, through = 0;
  crowd(240, (ants) => {
    for (const ant of ants) {
      if (ant.load === "leaf" && ant.onGround) out.set(ant, true);
      if (ant.load === "leaf" && ant.inRoom && out.get(ant)) { went.add(ant.job!.leaf.id); out.delete(ant); }
      if (ant.greets > 0) met++;
      if (ant.clean > 0.6) cleaned++;
      if (ant.load === "waste") waste.add(ant);
      if (ant.duty === "carrier" && ant.speed > 20 * ant.size) { const of = speeds[ant.load === "leaf" ? "leaf" : "none"]; of[0] += ant.speed / ant.size; of[1]++; }
    }
    ants.forEach((a, i) => ants.slice(0, i).forEach((b) => { pairs++; if (long(sub(a.at, b.at)) < 9 * (a.size + b.size)) through++; }));
  });
  assert.deepEqual([...went].sort(), [1, 2, 3], "of each task somebody brought a piece from its leaf into its chamber");
  assert.ok(met > 30 && cleaned > 30 && waste.size, `met ${met}, cleaned ${cleaned}, took waste out ${waste.size}`);
  assert.ok(speeds.leaf[0] / speeds.leaf[1] < 0.9 * (speeds.none[0] / speeds.none[1]), "who carries is slower");
  assert.ok(through / pairs < 0.002, `${through} of ${pairs} pairs lie one in the other`);
});

test("tree: larger ants bring pieces to near and far chambers, the smallest walk under the domes too, and nobody jumps",() => {
  const { rooms } = dug(20, 1366, 718, true).plan, far = rooms.filter(({ back }) => back).map(({ id }) => id), of = [0, 1, 4, ...far.slice(0, 2)];
  const { c, tell, live } = colony(20, true), went = new Map<number, number>(), had = new Map<object, string | null>();
  let dome = 0;
  const tasks = (cut: number) => of.map((part) => ({ part: `p${part}`, work: "carrier" as const, cut }));
  assert.equal(of.length, 5, "some of them hang far behind the glass");
  tell(tasks(0.2), false);
  assert.ok(c.ants.find((a) => a.duty === "carrier")!.size > sizeIn(dug(20).plan) * 0.82 * 1.1, "larger than in the other nest with as many parts");
  for (let t = 0; t < 40; t++) {
    tell(tasks(Math.min(0.9, 0.2 + t * 0.02)));
    live(5, () => { for (const a of c.ants) {
      if (a.duty === "carrier") { if (had.get(a) === "leaf" && !a.load) went.set(a.job!.leaf.id, (went.get(a.job!.leaf.id) ?? 0) + 1); had.set(a, a.load); }
      if (a.duty === "tender" && a.inRoom && Math.abs(a.v - a.road.lane(a.d, 0)) > 0.6) dome++;
    } });
  }
  assert.ok(went.size === of.length && [...went.values()].every((n) => n >= 2), `pieces brought: ${[...went.values()]}`);
  assert.ok(dome > 1000, `steps under the dome: ${dome}`);
});

test("tree: the plates of the names stand out from soil and forest as today, and the forest is darker than a chamber with its lamp", async () => {
  const { coatOf, colorsOf, contrast, forestOf, MATTER, rgb, soilAt, SOILS, tones } = await import("../ui/src/scene/soils.ts"), { LAYERS } = await import("../ui/src/scene/matter.ts");
  const hexOf = (v: number[]) => "#" + v.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join(""), light = (hex: string) => contrast(hex, "#000000");
  const least: Record<string, number[]> = {};
  for (const mode of ["dark", "light"] as const) {
    const pale = mode === "light", { plate, line } = tones(mode), { heap, moss, litter, floor, ...rest } = forestOf(pale), forest = [...Object.values(rest), ...moss, ...litter, ...floor, hexOf(heap.split(",").map(Number))];
    /** A plate has a ground and an edge: it is seen by the one that differs more from what is under it. */
    const seenOn = (ground: string) => Math.max(contrast(plate, ground), contrast(line, ground));
    const now: number[] = [], then: number[] = [];
    for (const soil of Object.keys(SOILS)) for (let depth = 0; depth <= 1; depth += 0.02) {
      const bare = soilAt(soil, pale, depth);
      now.push(seenOn(bare));
      const dark = MATTER.dark.split(",").map(Number), much = LAYERS.findLast(([from]) => from <= depth)?.[1] ?? 0.3;
      then.push(seenOn(hexOf(rgb(bare).map((v, i) => v + (dark[i] - v) * much))));
    }
    least[mode] = [contrast(line, plate), Math.min(...now), Math.min(...then), Math.min(...forest.map(seenOn)), Math.min(...["claude", "codex", "gemini", "local", null].flatMap((ai) => floor.map((ground) => contrast(coatOf(ai).color, ground))))].map((v) => Math.round(v * 100) / 100);
    const [, before, soil, over, ant] = least[mode];
    assert.ok(soil >= before && soil >= 3 && over >= before && ant >= 3, JSON.stringify(least));
    const strip = forest.reduce((sum, hex) => sum + light(hex), 0) / forest.length;
    for (const [name, { wet }] of Object.entries(SOILS)) {
      const { day, runs } = colorsOf(pale), wall = hexOf(rgb(wet).map((v, i) => (v * 1.06 + 14) * (0.3 * day[i] + 0.5 * runs[i])));
      assert.ok(strip < light(wall), `${mode}, ${name}: ${strip} and ${light(wall)}`);
    }
  }
});

test("tree: the haze over what is far is darker than a wall with no lamp, on every soil and in both modes", async () => {
  const { haze } = await import("../ui/src/scene/matter.ts"), { colorsOf, contrast, rgb, SOILS } = await import("../ui/src/scene/soils.ts"), before = globalThis.OffscreenCanvas;
  const light = (v: number[]) => contrast("#" + v.map((x) => Math.round(x).toString(16).padStart(2, "0")).join(""), "#000000");
  let ink = "";
  const pen: object = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: (_, key, value) => { if (key === "fillStyle" && typeof value === "string") ink = value; return true; } });
  Object.assign(globalThis, { OffscreenCanvas: class { getContext() { return pen; } } });
  try {
    for (const pale of [false, true]) for (const [soil, { wet }] of Object.entries(SOILS)) {
      haze(pen as never, { plan: { base: 0, height: 100 }, width: 100, height: 100, scale: 1, view: { k: 1, x: 0, y: 0 }, soil, light: pale } as never, [[[40, 40], [60, 40], [50, 60]]], [40, 40], 1);
      // the skin of the walls, in the least light of the day that `dayAt` leaves far down
      const { day } = colorsOf(pale), wall = rgb(wet).map((v, i) => (v * 1.06 + 14) * 0.27 * day[i]), veil = ink.match(/\d+/g)!.map(Number);
      assert.ok(light(veil) < light(wall), `${pale ? "light" : "dark"}, ${soil}: ${veil} over ${wall.map(Math.round)}`);
    }
  } finally { Object.assign(globalThis, { OffscreenCanvas: before }); }
});

test("tree: the soil is cut out of the middle of every chamber, and nothing of it stays there", async () => {
  const { paintGround, rim } = await import("../ui/src/scene/nestGround.ts"), before = { canvas: globalThis.OffscreenCanvas, path: globalThis.Path2D }, plan = placeTree(Array.from({ length: 8 }, (_, id) => ({ id })), 1366, 720, 140);
  const cuts: { lines: Float32Array[]; whole: boolean }[] = [];
  /** Enough of a canvas to find the hole: what is filled white can be read back, and each cut is kept with its brush. */
  class Canvas {
    width: number; height: number;
    constructor(width: number, height: number) { this.width = width; this.height = height; }
    getContext() {
      const { width, height } = this, points = new Uint8ClampedArray(width * height * 4);
      let to = [1, 0, 0, 1, 0, 0], line: number[] = [];
      const pen: Record<string, unknown> = {
        setTransform: (...all: number[]) => { to = all; }, beginPath: () => { line = []; }, lineTo: (x: number, y: number) => line.push(x * to[0] + to[4], y * to[3] + to[5]),
        getImageData: () => ({ data: points.slice() }), createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        fill: (path?: { lines: number[][] }) => {
          if (path && pen.globalCompositeOperation === "destination-out") cuts.push({ lines: path.lines.map((p) => Float32Array.from(p)), whole: /^#\w+$/.test(String(pen.fillStyle)) });
          if (path || pen.fillStyle !== "#fff") return;
          const shape = Float32Array.from(line);
          for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (isInside(shape, x + 0.5, y + 0.5)) points[(y * width + x) * 4 + 3] = 255;
        },
      };
      return new Proxy(pen, { get: (all, key: string) => all[key] ?? (() => ({ addColorStop() {} })) });
    }
  }
  Object.assign(globalThis, { OffscreenCanvas: Canvas, Path2D: class { lines: number[][] = []; moveTo() { this.lines.push([]); } quadraticCurveTo(x: number, y: number) { this.lines.at(-1)!.push(x, y); } lineTo() {} closePath() {} } });
  try { paintGround({ plan, width: 1366, height: 720, scale: 0.5, view: { k: 1, x: 0, y: 0 }, soil: "massape", light: false }, plan.rooms.map(rim)); }
  finally { Object.assign(globalThis, { OffscreenCanvas: before.canvas, Path2D: before.path }); }
  assert.equal(plan.rooms.length, 8);
  for (const { id, x, y } of plan.rooms) assert.ok(cuts.some(({ lines, whole }) => whole && lines.filter((p) => isInside(p, x, y)).length % 2), `the soil lies over chamber ${id}`);
});

test("ants: who waits for the scout stands in no way of who carries", () => {
  const { c, tell, live } = colony(5), had = new Map<object, string | null>(), pieces = new Map<object, number>();
  tell([{ work: "scout" }, { work: "carrier", cut: 0.5 }, { part: "p1", work: "carrier", cut: 0.3 }], false);
  const wait = () => c.ants.filter((a) => a.duty === "carrier" && a.job!.leaf.id === 1);
  live(240, () => {
    assert.ok(wait().length && wait().every((a) => a.inRoom), "they wait in their chamber");
    for (const a of c.ants) if (a.duty === "carrier" && a.job!.leaf.id !== 1) { if (had.get(a) === "leaf" && !a.load) pieces.set(a, (pieces.get(a) ?? 0) + 1); had.set(a, a.load); }
  });
  assert.ok(pieces.size === 6 && [...pieces.values()].every((n) => n >= 3), `pieces brought in four minutes: ${[...pieces.values()]}`);
});

test("ants: two that are pushed into one another come apart", () => {
  const { c, tell } = colony(3);
  tell([{ work: "carrier", cut: 0.5 }], false);
  const [a, b] = c.ants.filter((ant) => ant.duty === "carrier");
  Object.assign(b, { way: a.way, d: a.d + 2, v: a.v }); b.settle();
  const near = long(sub(a.at, b.at));
  for (let i = 0; i < 60; i++) { apart([a, b], 1 / 30); a.settle(); b.settle(); }
  assert.ok(long(sub(a.at, b.at)) > near + 8 * a.size);
});

test("tree: all of it is painted from afar and from near, by day and by night, and no number and no color is missing", async () => {
  const { paintNest } = await import("../ui/src/scene/nestPicture.ts"), before = { canvas: globalThis.OffscreenCanvas, image: globalThis.ImageData, path: globalThis.Path2D };
  let drawn = 0, veils = 0, discs: string[] = [];
  const holds = (what: PropertyKey, values: unknown[]) => { drawn++; if (what === "createRadialGradient") discs.push(values.slice(0, 2).join()); for (const v of values) assert.ok(typeof v === "number" ? Number.isFinite(v) : typeof v !== "string" || !/NaN|undefined/.test(v), `${String(what)}: ${values}`); };
  const points = (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) });
  const brush: object = new Proxy({}, {
    get: (_, key) => key === "getImageData" ? (_x: number, _y: number, w: number, h: number) => points(w, h) : key === "createImageData" ? points : (...values: unknown[]) => { holds(key, values); return { addColorStop: (at: number, color: string) => { holds(key, [at, color]); assert.ok(at >= 0 && at <= 1); } }; },
    set: (_, key, value) => { holds(key, [value]); if (key === "globalAlpha" && value > 0 && value <= 0.36) veils++; return true; },
  });
  Object.assign(globalThis, { ImageData: class {}, Path2D: class { moveTo() {} lineTo() {} quadraticCurveTo() {} closePath() {} }, OffscreenCanvas: class { width: number; height: number; constructor(w: number, h: number) { this.width = w; this.height = h; } getContext() { return brush; } transferToImageBitmap() { return {}; } } });
  try {
    for (const count of [1, 20]) for (const light of [false, true]) for (const view of [{ k: 1, x: 0, y: 0 }, { k: 4, x: -900, y: -1200 }]) {
      const plan = shift(placeTree([...Array.from({ length: count }, (_, id) => ({ id })), { id: 99, lost: true }], 1053, 664, 140), 313);
      drawn = veils = 0; discs = [];
      paintNest({ plan, width: 1366, height: 720, scale: 0.5, view, soil: "massape", light }, new Map(plan.rooms.map(({ id }) => [id, id === 99 ? null : 0.5])));
      assert.ok(drawn > 10000, `${drawn}`);
      const far = plan.tunnels.filter(({ back }) => back);
      assert.ok(count === 1 || far.length, "some branches are far");
      assert.ok(veils >= far.length && far.every(({ line: [start] }) => discs.includes(start.join())), "each has its haze, which begins where it leaves the main tunnel");
    }
  } finally { Object.assign(globalThis, { OffscreenCanvas: before.canvas, ImageData: before.image, Path2D: before.path }); }
});

// ---------------------------------------------------------------- a nest without a page: what it tells, and never what it draws
const laid: unknown[][] = [], turned: number[] = [];
let screen: object;
const pen: object = new Proxy({}, { get: (_, key) => (key === "canvas" ? screen : key === "drawImage" ? (_: unknown, ...at: unknown[]) => laid.push(at) : key === "rotate" ? (by: number) => turned.push(by) : () => pen), set: () => true });
class Box {
  className = ""; style = {}; width = 0; height = 0; classList = { add() {}, remove() {}, toggle() {} };
  hears = new Map<string, (e: object) => void>();
  addEventListener(name: string, then: (e: object) => void) { this.hears.set(name, then); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 90, height: 24 }; }
  getContext() { return pen; }
  contains() { return false; }
  replaceChildren() {}
  remove() {}
}
const nested = async (motion: "normal" | "little") => {
  Object.assign(globalThis, { Path2D: class { moveTo() {} lineTo() {} quadraticCurveTo() {} bezierCurveTo() {} closePath() {} arc() {} ellipse() {} rect() {} }, OffscreenCanvas: Box, document: { createElement: () => new Box(), activeElement: null }, requestAnimationFrame: () => 1, cancelAnimationFrame() {} });
  const { Nest } = await import("../ui/src/scene/nest.ts"), canvas = new Box(), over: (number | null)[] = [], tags: number[][] = [], said: (string | null | undefined)[] = [];
  const picture = () => ({ width: 1366, height: 768, close() {} }), asked: { scale: number; k: number }[] = [];
  screen = canvas;
  // while it is busy only the newest order waits, as in helper.ts
  const helper = { busy: false, waits: () => {}, free() { const { waits } = helper; helper.busy = false; helper.waits = () => {}; waits(); } };
  const dig = { ask: (_: string, __: string, { rooms, planLeft, planWidth, planHeight, before, plan, scale, view }: import("../ui/src/scene/helper.worker.ts").NestAsk, done: (dug: object) => void) => { asked.push({ scale, k: view.k }); const dug = plan ?? shift(placeNest(rooms, planWidth, planHeight, 140, before && shift(before, 0)), planLeft); if (!plan) dug.rooms = dug.rooms.filter(({ id }) => rooms.find((room) => room.id === id)!.share); helper.waits = () => done({ plan: dug, front: picture(), back: picture(), shines: [] }); if (!helper.busy) helper.free(); } };
  const nest = new Nest(canvas as never, new Box() as never, { onOver: (id) => over.push(id), onTags: ({ leaves }) => tags.push([...leaves.keys()]), onPart: (part) => said.push(part), onLeave: () => said.push("out") }, dig as never);
  nest.size(1366, 768, 1);
  const parts = ["a", "b"].map((id) => ({ id, name: id, size: 5, delivered: 3, recent: 0 }));
  const show = (leaves: Partial<Told>[], reading = false, lost = 1) => nest.show({ id: "invented", soil: "red" } as never, { parts, reading, lost: { delivered: lost, recent: 0 }, leaves: leaves.map((leaf, i) => ({ id: i + 1, title: "Inventada", part: "a", state: "queued", work: null, ai: null, cut: 0, ...leaf })) }, { mode: "dark", motion, letter: 16, spacing: "normal" } as never);
  return { nest, show, over, tags, asked, said, helper, hear: (name: string, x = 0, y = 0) => canvas.hears.get(name)!({ clientX: x, clientY: y }) };
};

test("nest: the way out takes the name under the pointer with it", async () => {
  const { nest, show, over, hear } = await nested("little");
  show([{ state: "runs", work: "gardener", cut: 1 }]);
  nest.open();
  for (let y = 60; y < 700 && over.at(-1) !== 1; y += 6) for (let x = 20; x < 1340 && over.at(-1) !== 1; x += 6) hear("pointermove", x, y);
  assert.equal(over.at(-1), 1);
  nest.close();
  assert.equal(over.at(-1), null);
});

test("nest: what was still being read is found in its place, also when its chamber is dug meanwhile", async () => {
  const { nest, show, helper } = await nested("normal"), leaves: Partial<Told>[] = [{ part: null, state: "waits", cut: 0 }];
  show([], true, 0);
  nest.open();
  helper.busy = true;
  show(leaves); // another chamber: the picture is asked for
  show(leaves); // and the page tells again before it is there
  helper.free();
  turned.length = 0;
  nest.paint(0);
  assert.ok(turned.includes(-0.42), "its leaf lies on the ground, and does not turn in the air");
  nest.close();
});

test("nest: no leaf lies under the list at its left nor under the card at its right", async () => {
  const { nest, show, over, hear } = await nested("little");
  nest.margin = { left: 313, top: 64, right: 390, bottom: 54 };
  show(Array(9).fill({}));
  nest.open();
  const found = new Set<number>();
  for (let x = 4; x < 1366; x += 6) for (let y = 40; y < 200; y += 6) { hear("pointermove", x, y); if (over.at(-1) !== null && over.at(-1) !== undefined) found.add(x); }
  assert.ok(found.size > 5 && Math.min(...found) > 313 - 27 && Math.max(...found) < 976 + 27, [...found].join()); // 27: how far from a leaf the pointer finds it
  nest.close();
});

test("nest: the pieces of a leaf get smaller and stay pieces, never a ball", () => {
  const sizes = [0, 0.14, 0.2, 0.6, 1].map((chewed) => {
    const parts = new Parts();
    pile(parts, [0, 0, 0], 1, 1, chewed, "98,130,52");
    const axis = (o: number, k: number) => Math.hypot(...parts.balls.slice(o + k, o + k + 3));
    for (let i = 0; i < parts.nb; i++) assert.ok(axis(i * BALL, 9) < 0.3 * axis(i * BALL, 6), `${chewed}: thin`);
    return [parts.nb, axis(0, 6)];
  });
  assert.deepEqual(sizes.map(([many]) => many / sizes[0][0]), [1, 2, 2, 2, 2]);
  assert.ok(sizes[4][1] < 0.75 * sizes[0][1] && sizes[1][1] > 0.98 * sizes[0][1], "cut little by little");
});

test("nest: a chamber from near lies between the list and the sheet, and nothing is dug again for it", async () => {
  const { nest, show, asked, said, hear } = await nested("little");
  nest.margin = { left: 300, top: 64, right: 0, bottom: 60 };
  show([{}]);
  nest.open();
  for (const right of [440, 520]) {
    const before = asked.length;
    nest.near("a", right);
    hear("click", (300 + 1366 - right) / 2, 64 + (708 - 64) * 0.46);
    assert.deepEqual([said.pop(), asked.length - before, asked.at(-1)!.k > 1.4], ["a", 1, true]); // only its picture was asked
  }
  nest.close();
});

test("nest: a turn of the wheel does one thing, however many notches it has", async () => {
  const { nest, show, said, hear } = await nested("little");
  show([{}]);
  nest.open();
  let x = 0, y = 100;
  while (said.at(-1) !== "a") { x += 6; if (x > 1366) { x = 0; y += 6; } hear("click", x, y); }
  const turn = async (deltaY: number) => { said.length = 0; for (let i = 0; i < 3; i++) nest.turn({ deltaY, clientX: x, clientY: y } as WheelEvent); await new Promise((then) => setTimeout(then, 240)); return [...said]; };
  assert.deepEqual(await turn(-100), ["a"], "forward goes near");
  nest.near("a");
  assert.deepEqual(await turn(100), ["a"], "back goes out of the chamber");
  nest.near();
  assert.deepEqual(await turn(100), ["out"], "and then out of the nest");
  nest.close();
});

test("nest: a window that is dragged to another size shows the nest at each step", async () => {
  const { nest, show, helper } = await nested("little"), whole = (width: number) => { laid.length = 0; nest.paint(0); return laid.some((at) => at.length === 8 && at[2] === width && at[3] === 760); };
  show([{}]);
  nest.open();
  helper.busy = true;
  for (const width of [1300, 1290, 1280]) { nest.size(width, 760, 1); assert.ok(whole(width), `${width}, before the pictures`); }
  helper.free();
  nest.size(1270, 760, 1);
  assert.ok(whole(1270), "and with them");
  nest.close();
});

test("nest: who goes near while another nest waits to be dug still gets it", async () => {
  const { nest, show, said, helper, hear } = await nested("little");
  nest.margin = { left: 300, top: 64, right: 0, bottom: 60 };
  show([{}]);
  helper.busy = true;
  nest.margin = { left: 300, top: 64, right: 480, bottom: 60 };
  show([{}]);
  nest.open();
  nest.near("a", 480);
  nest.near();
  helper.free();
  let far = 0;
  for (let x = 300; x < 1366; x += 6) for (let y = 100; y < 700; y += 6) { hear("click", x, y); if (said.length) far = x; said.length = 0; }
  assert.ok(far > 600 && far <= 1366 - 480, `the chambers reach ${far}`);
  nest.close();
});

test("nest: a leaf in the queue keeps its button when its part is known", async () => {
  const { nest, show, tags } = await nested("normal");
  show([{ part: null }, {}]);
  nest.open();
  show([{ part: "b" }, {}]);
  for (let i = 0; i < 90; i++) nest.paint(1 / 30);
  assert.deepEqual(tags.at(-1), [1, 2]);
  nest.close();
});

test("parts: a task whose place was only read now is found at work, and nobody else is disturbed", () => {
  const { c, tell, live, told } = colony(3), job = (id: number) => c.jobs.get(id)!, inside = (id: number) => c.ants.filter((a) => a.job?.leaf.id === id && a.inRoom).length;
  tell([{ work: "carrier", cut: 0.5 }], false);
  live(5);
  const before = c.ants.map((a) => [a, a.d] as const);
  told.set("p2", 4);
  tell([{ work: "carrier", cut: 0.5 }, { part: "p1", work: "gardener", cut: 1 }, { part: "p2", state: "waits", cut: 1 }, { part: "p2", state: "done", cut: 1 }, { part: "p1", state: "queued" }], true, true, true);
  for (const [ant, d] of before) assert.ok(c.ants.includes(ant) && ant.d === d);
  assert.deepEqual([job(2).pile, job(2).left, job(3).pile, job(5).falls], [1, 0, 1, 0]);
  assert.ok(inside(2) && inside(3), "their ants are at work");
  assert.deepEqual([c.jobs.has(4), c.shown("p2")], [false, 4], "what was let in lies already");
  live(10);
  tell([{ work: "carrier", cut: 0.5 }, { part: "p1", work: "gardener", cut: 1 }, { part: "p2", state: "waits", cut: 1 }, { part: "p2", state: "done", cut: 1 }, { part: "p1", state: "queued" }, { part: "p1", work: "gardener", cut: 1 }]);
  assert.equal(inside(6), 0, "from then on who comes is seen coming");
});

test("parts: what was delivered and is not known is not zero", () => {
  const { c, tell, told } = colony(3);
  told.set("p0", null);
  told.set("p1", 0);
  tell([{ state: "queued" }], false);
  assert.deepEqual([c.shown("p0"), c.shown("p1")], [null, 0]);
});

test("nest: a carrier that opens with the nest has its leaf drawn, though the first frame has no time in it", async () => {
  const { Ant } = await import("../ui/src/scene/colony.ts"), pose = Ant.prototype.pose, poses: ReturnType<typeof pose>[] = [];
  Ant.prototype.pose = function (...how) { const one = pose.apply(this, how); poses.push(one); return one; };
  const { nest, show } = await nested("normal");
  show([{ state: "runs", work: "carrier", cut: 0.5 }]);
  nest.open();
  for (let i = 0; i < 4; i++) nest.paint(1 / 30);
  Ant.prototype.pose = pose;
  nest.close();
  assert.ok(poses.some(({ load }) => load === "leaf") && poses.every(({ sway, at }) => Number.isFinite(sway + at[0])), "a number that is none draws nothing");
});

test("nest: a first picture with few points, then the whole one, and none before one is asked", async () => {
  const { nest, show, asked } = await nested("normal");
  nest.margin = { left: 0, top: 64, right: 400, bottom: 60 };
  assert.deepEqual(asked, []);
  show([{}]);
  assert.deepEqual(asked, [{ scale: 0.5, k: 1 }, { scale: 1, k: 1 }]);
  nest.open();
  show([{ state: "called" }]);
  assert.equal(asked.length, 2, "what changes in it digs nothing again");
  nest.size(3840, 2160, 2);
  assert.ok(asked.at(-1)!.scale < 0.6, "in a very large window the pictures have fewer points than it");
  nest.close();
});

test("nest: near a chamber and back; the wheel goes there, back to all of it, and only then out", async () => {
  const { nest, show, asked, said } = await nested("normal"), wheel = (deltaY: number) => { nest.turn({ deltaY, clientX: 0, clientY: 0 } as WheelEvent); };
  nest.margin = { left: 300, top: 64, right: 0, bottom: 60 };
  show([{}]);
  nest.open();
  nest.loop.start();
  const all = nest.ground!.at(700);
  nest.near("a");
  assert.equal(nest.ground!.at(700), all, "it goes there, and does not jump");
  for (let i = 0; i < 40; i++) nest.paint(1 / 30);
  assert.ok(asked.at(-1)!.k > 1.4 && nest.ground!.at(700) !== all);
  wheel(100);
  assert.deepEqual(said, ["a"], "the page closes what it had open of it");
  nest.near();
  for (let i = 0; i < 40 && nest.ground!.at(700) !== all; i++) { laid.length = 0; nest.paint(1 / 30); }
  assert.equal(nest.ground!.at(700), all);
  assert.ok(laid.some((at) => at.length === 8), "the first frame at rest is drawn whole, or parts of the last one on the way stay");
  await new Promise((done) => setTimeout(done, 240));
  wheel(100);
  assert.deepEqual(said, ["a", "out"]);
  nest.near("a");
  nest.whole();
  assert.equal(nest.ground!.at(700), all, "at once, before the ground closes");
  nest.close();
});

/** A cut over `nested`, with a manual animation clock and a land that counts its frames. */
const cutting = async (motion: "normal" | "little") => {
  let frames: FrameRequestCallback[] = [], now = 1000, closed = 0;
  const setup = await nested(motion);
  Object.assign(globalThis, {
    window: globalThis,
    requestAnimationFrame: (cb: FrameRequestCallback) => { frames.push(cb); return frames.length; },
    cancelAnimationFrame: () => { frames = []; },
  });
  const { Cut } = await import("../ui/src/scene/cut.ts");
  const { nest, show, asked, helper } = setup;
  const stage = { dataset: {} as Record<string, string> }, eye = { x: 0, y: 0, z: 1 };
  const land = {
    canvas: Object.assign(new Box(), { width: 1366, height: 768 }),
    camera: { width: 1366, height: 768, eye, isWhole: true, ahead: () => eye, back: () => eye, center: () => eye, jump() {}, whole: () => eye },
    loop: { start() {}, stop() {}, wake() {} },
    waits: null as (() => boolean) | null, after: null as (() => void) | null, away: false, seen: true, isStale: false,
    letGo() {}, where: () => [600, 400] as [number, number], placeOf: () => [600, 400] as [number, number], portrait() {}, ring() {},
  };
  const cut = new Cut(land as never, nest, stage as never);
  cut.look = { mode: "dark", motion, letter: 16, spacing: "normal" };
  const tick = (count = 1) => { for (let i = 0; i < count; i++) { now += 30; const batch = frames; frames = []; for (const cb of batch) cb(now); } };
  const close = nest.close.bind(nest);
  nest.close = () => { closed++; close(); };
  return { cut, nest, land, stage, show, asked, helper, tick, closed: () => closed };
};

for (const motion of ["little", "normal"] as const)
  test(`cut: entering the same project again after leaving (${motion}) digs it anew, and lets go of its memory while outside`, async () => {
    const { cut, nest, stage, show, asked, helper, tick, closed } = await cutting(motion);
    show([{}]);
    cut.enter("invented");
    tick(30);
    assert.deepEqual([cut.inside, stage.dataset.at], ["invented", "nest"]);
    assert.ok(nest.canvas.width > 0);

    cut.leave();
    tick(30);
    assert.deepEqual([cut.inside, stage.dataset.at, nest.canvas.width, nest.isReady("invented")], [null, "land", 0, false]);
    assert.ok(closed() > 0);
    const outside = asked.length;
    nest.size(1366, 768, 1);
    nest.again();
    assert.equal(asked.length, outside, "nothing is dug while outside");

    helper.busy = true;
    cut.enter("invented");
    assert.ok(asked.length > outside, "entering again asks for a new dig");
    helper.free();
    tick(30);
    assert.deepEqual([cut.inside, stage.dataset.at], ["invented", "nest"]);
    assert.ok(nest.canvas.width > 0);
    cut.stop(); nest.stop();
  });

test("cut: entering again while the ground still closes turns around without digging again", async () => {
  const { cut, nest, stage, show, asked, tick } = await cutting("normal");
  show([{}]);
  cut.enter("invented");
  tick(30);
  assert.equal(stage.dataset.at, "nest");
  const before = asked.length;
  cut.leave();
  tick(4);
  assert.equal(stage.dataset.at, "cut");
  cut.enter("invented");
  assert.equal(asked.length, before);
  tick(30);
  assert.deepEqual([cut.inside, stage.dataset.at], ["invented", "nest"]);
  cut.stop(); nest.stop();
});

test("cut: enter never waits for a project that nobody is digging", async () => {
  const { cut, nest, land, stage, show } = await cutting("little");
  cut.enter("unknown");
  assert.deepEqual([cut.inside, stage.dataset.at, land.waits?.()], [null, "land", false]);
  show([{}]);
  cut.enter("other");
  assert.deepEqual([cut.inside, stage.dataset.at, land.waits?.()], [null, "land", false]);
  cut.stop(); nest.stop();
});
