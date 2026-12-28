/** How the ants with depth behave, run by Node itself: no page and no drawing. */
import assert from "node:assert/strict";
import { test } from "node:test";

import { LEGS } from "../ui/src/depth/body.ts";
import { END, LIP, long, place, point, sub, type V3 } from "../ui/src/depth/cave.ts";
import { Swarm, type Ant } from "../ui/src/depth/swarm.ts";

const DT = 1 / 60, colors = [[200, 100, 60], [90, 90, 90]];
function live(swarm: Swarm, seconds: number, each: (t: number) => void = () => {}): void { for (let i = 0; i < seconds * 60; i++) { swarm.step(DT); each(i * DT); } }
/** How near the middles of two bodies are, over the room both need. */
const nearness = (a: Ant, b: Ant): number => { let least = 1e9; for (const x of [26, 0, -36]) for (const y of [26, 0, -36]) least = Math.min(least, long(sub(a.tip(x), b.tip(y)))); return least / (12 * (a.size + b.size)); };

for (const count of [8, 30]) test(`${count} ants: feet hold the ground, nobody goes through another, all stay in the nest`, () => {
  const swarm = new Swarm(count, colors), before = swarm.ants.map((a) => a.feet.map((f) => ({ p: f.p, up: f.up })));
  let slid = 0, held = 0, inside = 0, pairs = 0, worst = 9;
  live(swarm, 60, () => {
    swarm.ants.forEach((a, i) => a.feet.forEach((f, j) => {
      if (!f.up && !before[i][j].up) { held++; slid = Math.max(slid, long(sub(f.p, before[i][j].p))); }
      before[i][j] = { p: f.p, up: f.up };
      assert.ok(f.p.every(Number.isFinite) && a.at.every(Number.isFinite));
    }));
    for (const a of swarm.ants) for (const b of swarm.ants) if (a.seed < b.seed && a.d > 120 && b.d > 120) { const n = nearness(a, b); pairs++; worst = Math.min(worst, n); if (n < 0.75) inside++; }
    for (const a of swarm.ants) assert.ok(a.d > LIP - 50 || a.up[1] < -0.7, `upside down at ${a.d.toFixed(0)}, ${a.v.toFixed(2)}`);
    for (const a of swarm.ants) assert.ok(a.d >= 0 && a.d <= END && a.v > 0 && a.v < 0.7);
  });
  assert.ok(held > 1000); assert.ok(slid < 0.01, `a foot on the ground slid ${slid}`);
  assert.ok(inside / pairs < 0.002, `${((inside / pairs) * 100).toFixed(2)}% of the pairs overlap, worst ${worst.toFixed(2)}`);
});

test("legs step in two tripods, and more feet are down with a load", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].filter((i) => LEGS[i].set === 0), [0, 3, 4]);
  const swarm = new Swarm(8, colors), down = { leaf: [0, 0], none: [0, 0] };
  live(swarm, 60, () => { for (const a of swarm.ants) if (a.kind === "carrier" && a.speed > 25) { const n = a.feet.filter((f) => !f.up).length, to = a.load ? down.leaf : down.none; to[0] += n; to[1]++; assert.ok(n >= 3, `only ${n} feet down`); } });
  assert.ok(down.leaf[0] / down.leaf[1] > down.none[0] / down.none[1]);
});

test("who carries is slower and keeps its way, and leaves arrive", () => {
  const swarm = new Swarm(8, colors), speed = { leaf: [0, 0], none: [0, 0] }; let aside = 0, came = 0, had = new Set<Ant>();
  live(swarm, 90, () => { for (const a of swarm.ants) if (a.kind === "carrier") {
    if (a.speed > 10) { const to = a.load ? speed.leaf : speed.none; to[0] += a.speed; to[1]++; }
    if (a.load && a.aside > 0 && a.greets > 0) aside++;
    if (a.load) had.add(a); else if (had.delete(a)) came++;
  } });
  assert.ok(speed.leaf[0] / speed.leaf[1] < 0.9 * (speed.none[0] / speed.none[1]));
  assert.equal(aside, 0); assert.ok(came >= 6, `${came} leaves arrived`);
});

test("they meet and touch feelers, they stop on the way, and they clean themselves", () => {
  const swarm = new Swarm(8, colors); let met = 0, stopped = 0, clean = 0;
  live(swarm, 90, () => { for (const a of swarm.ants) { met += +(a.greets > 0); stopped += +(a.stops > 0); clean += +(a.clean > 0.9); } });
  assert.ok(met > 60 && stopped > 200 && clean > 60, `${met} ${stopped} ${clean}`);
});

test("while the task waits, nobody cuts; the soldier stands by the pile", () => {
  const swarm = new Swarm(8, colors); swarm.set("waits"); live(swarm, 40);
  assert.ok(swarm.ants.every((a) => a.kind !== "carrier" || !a.load));
  const soldier = swarm.ants.find((a) => a.kind === "soldier")!; assert.ok(soldier.rested > 0 && soldier.speed < 1);
});

test("the sheet has no fold: up looks into the nest everywhere one walks", () => {
  for (let d = 40; d < END - 40; d += 7) for (const v of [0.06, 0.12, 0.2, 0.35, 0.5]) {
    const { p, up } = place(d, v), next = point(d + 2, v); assert.ok(long(up) > 0.99); assert.ok(long(sub(next, p)) < 14, `${d} ${v}`);
    const over: V3 = [p[0] + up[0] * 12, p[1] + up[1] * 12, p[2] + up[2] * 12]; assert.ok(over[2] > p[2] - 9 && over[2] <= 14, `${d} ${v}`);
  }
});
