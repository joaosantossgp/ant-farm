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
const { placeNest } = await import("../ui/src/scene/nestPlaces.ts");
const { rim, surface } = await import("../ui/src/scene/nestGround.ts");
const { Colony, FIRST, PITCH } = await import("../ui/src/scene/colony.ts");
const { waysOf } = await import("../ui/src/scene/road.ts");
const dug = (count: number, width = 1366, height = 718) => {
  const plan = placeNest(Array.from({ length: count }, (_, id) => ({ id })), width, height, 140), dir = plan.mouth < width / 2 ? 1 : -1;
  return { plan, ways: plan.rooms.map((room) => waysOf(plan, room, 64, { dir, far: FIRST + 800 })) };
};

for (const [width, height] of [[1366, 718], [900, 546], [473, 546]]) for (const count of [1, 4, 8, 15])
  test(`nest: with ${count} parts at ${width} by ${height} no body goes through the soil`, () => {
    const { plan, ways } = dug(count, width, height);
    plan.rooms.forEach((room, i) => {
      const edge = rim(room);
      const inRoom = (x: number, y: number) => edge.reduce((odd, [a, b], k) => { const [c, d] = edge.at(k - 1)!; return (b > y) !== (d > y) && x < ((c - a) * (y - b)) / (d - b) + a ? !odd : odd; }, false);
      const soil = (x: number, y: number) => (inRoom(x, y) ? 0 : Math.max(0, Math.min(y - surface(plan, x), ...edge.map(([a, b]) => Math.hypot(a - x, b - y)),
        ...[...plan.tunnels, room.branch].flatMap((t) => t.line.map(([a, b], k) => Math.hypot(a - x, b - y) - (t.from + ((t.to - t.from) * k) / (t.line.length - 1)))))));
      for (const road of [ways[i].ground, ways[i].under]) {
        for (let d = road === ways[i].ground ? road.onGround(90) : 0; d < road.floor[1]; d += 5) {
          const s = road.size(d, room.half * 0.0062), { x, y, angle, roll } = road.at(d, 1, 30 * s), cos = Math.cos(angle) * s, sin = Math.sin(angle) * s, flat = Math.max(0.3, Math.abs(roll));
          // the tail, the head, the back and the feet
          for (const [u, v] of [[-48, -26], [44, -26], [0, -44], [-30, 0], [30, 0]]) assert.ok(soil(x + cos * u - sin * v * flat, y + sin * u + cos * v * flat) < 8.5, `room ${room.id} at ${d} of ${road.length}`);
        }
        assert.ok(road.door[0] <= road.door[1] && road.door[1] < road.floor[0], "the places come one after the other");
      }
    });
  });

type Told = import("../ui/src/scene/types.ts").Leaf;
/** An invented project of `count` parts, and a minute of its life in a second. */
const colony = (count: number) => {
  const { plan, ways } = dug(count);
  const homes = plan.rooms.map((room, i) => ({ part: `p${room.id}`, room, seed: room.seat, ways: ways[i], garden: { half: 24, height: 20 } })) as ConstructorParameters<typeof import("../ui/src/scene/colony.ts").Job>[1][];
  const c = new Colony(), told = new Map<string | null, number | null>(homes.map((h) => [h.part, 3]));
  const tell = (leaves: Partial<Told>[], seen = true, moves = true, read = false) => c.set(leaves.map((l, i) => ({ id: i + 1, title: "Inventada", part: "p0", state: "runs", work: null, ai: null, cut: 0, ...l })), homes, told, seen, moves, read);
  /** Steps on, and holds that nobody comes, goes or jumps in sight, and that no piece of a leaf is made or lost. */
  const live = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += 1 / 30) {
      const before = new Map(c.ants.map((a) => [a, a.stand]));
      c.step(1 / 30);
      each?.();
      for (const a of c.ants) { const is = a.stand, was = before.get(a); if (!was) { assert.ok(is.y > 718, `${a.duty} appears in sight`); continue; } assert.ok(Math.hypot(is.x - was.x, is.y - was.y) < 12, `${a.duty} jumps from ${was.x},${was.y} to ${is.x},${is.y}`); before.delete(a); }
      for (const [a, { y }] of before) assert.ok(y > 718, `${a.duty} disappears in sight`);
    }
  };
  const hidden = () => c.ants.filter((a) => a.duty !== "lookout").every((a) => a.stand.y > 718);
  return { c, tell, live, told, hidden };
};

test("parts: a leaf called, cut, worked and laid, and nobody appears or disappears in sight", () => {
  const { c, tell, live, told, hidden } = colony(3), job = () => [...c.jobs.values()][0];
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
  assert.deepEqual([c.jobs.size, c.ants.map((a) => a.duty)], [0, ["lookout"]]);
});

test("parts: refused, the leaf stays; stopped, its pieces go back out", () => {
  const { c, tell, live } = colony(3), job = () => [...c.jobs.values()][0];
  tell([{ state: "queued" }], false);
  tell([{ state: "called" }]);
  live(4);
  tell([{ state: "queued" }]);
  live(40);
  assert.ok(job().left === 1 && job().pile === 0 && c.ants.length === 1);
  tell([{ work: "carrier", cut: 0.7 }]);
  live(60);
  assert.ok(job().pile > 0.4);
  tell([{ state: "queued" }]);
  assert.ok(job().pile > 0.4);
  live(90);
  assert.ok(job().left > 0.99 && job().pile === 0 && c.ants.length === 1, `${job().left} ${job().pile} ${c.ants.map((a) => a.duty)}`);
});

test("parts: opened in the middle, everybody is in place at once; two tasks of a part have a pile each", () => {
  const { c, tell, live } = colony(14);
  tell([{ work: "carrier", cut: 0.5 }, { state: "waits", cut: 0.4 }, { part: "p1", work: "gardener", cut: 1 }, { part: "p2", work: "soldier", cut: 1 }, { part: "p3", work: "scout" }], false);
  const [a, b] = c.jobs.values(), of = (duty: string) => c.ants.find((ant) => ant.duty === duty)!;
  assert.notEqual(a.spot, b.spot);
  assert.ok(of("caller").inFront && of("gardener").inFront && of("scout").onGround);
  assert.ok(of("soldier").d >= of("soldier").road.door[0] - 1);
  live(20);
  const still = colony(3);
  still.tell([{ work: "carrier", cut: 0.5 }], false, false);
  still.tell([{ work: "gardener", cut: 1 }], true, false);
  assert.deepEqual(still.c.ants.map((ant) => ant.duty).sort(), ["gardener", "lookout"], "with little movement nobody walks there");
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
  const { c, tell, live, hidden } = colony(3), job = () => [...c.jobs.values()][0];
  tell([{ work: "soldier", cut: 1 }], false);
  tell([]);
  live(20);
  assert.ok(hidden() && job().pile > 0.97, "its ants went home, and what they brought stays");
  assert.equal(c.shown("p0"), 3);
  tell([{ state: "waits", cut: 1 }]);
  live(20);
  assert.deepEqual(c.ants.map((a) => a.duty).sort(), ["caller", "lookout"]);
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
  assert.ok(job().pile > 0.4 && c.ants.every((a) => a.duty === "lookout" || a.job === job()), `${job().pile}`);
  const outside = colony(3);
  outside.tell([{ part: "p1", work: "scout" }], false);
  outside.tell([{ part: "p2", work: "scout" }]);
  outside.live(1);
  assert.deepEqual([...outside.c.jobs.values()].map((j) => [j.home.part, j.left, j.falls]), [["p2", 1, 0]], "the leaf stays where it lies");
});

test("parts: with the building over nobody carries a leaf that is not there", () => {
  const { c, tell, live } = colony(3);
  tell([{ work: null, cut: 0.9 }], false);
  tell([{ work: null, cut: 1 }]);
  live(60);
  assert.deepEqual([c.ants.map((a) => a.duty).sort(), [...c.jobs.values()][0].left], [["gardener", "lookout"], 0]);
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
  const { c, tell, live } = colony(3), job = () => [...c.jobs.values()][0];
  tell([{ work: "soldier", cut: 1 }], false);
  tell([{ work: "carrier", cut: 0.95 }]);
  live(120, () => assert.ok(!c.ants.some((a) => a.load)));
  assert.deepEqual([c.ants.map((a) => a.duty).sort(), job().left, job().pile], [["gardener", "lookout"], 0, 1]);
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

// ---------------------------------------------------------------- a nest without a page: what it tells, and never what it draws
const turned: number[] = [], pen: object = new Proxy({}, { get: (_, key) => (key === "canvas" ? { width: 0, height: 0 } : key === "rotate" ? (by: number) => turned.push(by) : () => pen), set: () => true });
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
const nested = async (motion: "normal" | "little", later: (() => void)[] | null = null) => {
  Object.assign(globalThis, { Path2D: class { moveTo() {} lineTo() {} quadraticCurveTo() {} bezierCurveTo() {} closePath() {} arc() {} ellipse() {} }, OffscreenCanvas: Box, document: { createElement: () => new Box(), activeElement: null }, requestAnimationFrame: () => 1, cancelAnimationFrame() {} });
  const { Nest } = await import("../ui/src/scene/nest.ts"), canvas = new Box(), over: (number | null)[] = [], tags: number[][] = [];
  const dig = { ask: (_: string, __: string, { rooms, planWidth, planHeight, before }: import("../ui/src/scene/helper.worker.ts").NestAsk, done: (dug: object) => void) => { const plan = placeNest(rooms, planWidth, planHeight, 140, before), give = () => done({ plan, picture: { width: 1366, height: 768, close() {} } }); plan.rooms = plan.rooms.filter(({ id }) => rooms.find((room) => room.id === id)!.share); if (later) later.push(give); else give(); } };
  const nest = new Nest(canvas as never, new Box() as never, { onOver: (id) => over.push(id), onTags: ({ leaves }) => tags.push([...leaves.keys()]) }, dig as never);
  nest.size(1366, 768, 1);
  const parts = ["a", "b"].map((id) => ({ id, name: id, size: 5, delivered: 3, recent: 0 }));
  const show = (leaves: Partial<Told>[], reading = false, lost = 1) => nest.show({ id: "invented", soil: "red" } as never, { parts, reading, lost: { delivered: lost, recent: 0 }, leaves: leaves.map((leaf, i) => ({ id: i + 1, title: "Inventada", part: "a", state: "queued", work: null, ai: null, cut: 0, ...leaf })) }, { mode: "dark", motion, letter: 16, spacing: "normal" } as never);
  return { nest, show, over, tags, hear: (name: string, x = 0, y = 0) => canvas.hears.get(name)!({ clientX: x, clientY: y }) };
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
  const later: (() => void)[] = [], { nest, show } = await nested("normal", later), leaves: Partial<Told>[] = [{ part: null, state: "waits", cut: 0 }];
  show([], true, 0);
  later.pop()!();
  nest.open();
  show(leaves); // another chamber: the picture is asked for
  show(leaves); // and the page tells again before it is there
  later.pop()!();
  turned.length = 0;
  nest.paint(0);
  assert.ok(turned.includes(-0.42), "its leaf lies on the ground, and does not turn in the air");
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
  const { c, tell, live, told } = colony(3), job = (id: number) => c.jobs.get(id)!, inside = (id: number) => c.ants.filter((a) => a.job?.leaf.id === id && a.stand.y < 718).length;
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
