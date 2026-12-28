/** The places of the scene, run by Node itself. All projects and tasks are invented. */
import assert from "node:assert/strict";
import { test } from "node:test";

import { chance } from "../ui/src/scene/math.ts";
import { placeNest, type NestPlan } from "../ui/src/scene/nestPlaces.ts";
import { farness, FEW, placeLand, ROOM } from "../ui/src/scene/places.ts";

const COUNTS = [1, 2, 6, 12, 40];
const plots = (count: number, stars: number[] = []) => Array.from({ length: count }, (_, i) => ({ id: `invented-${i}`, star: stars.includes(i) ? stars.indexOf(i) : null }));
const chambers = (count: number) => Array.from({ length: count }, (_, i) => ({ id: 100 + i * 7 }));

for (const count of [1, 2, 4, 5, 6, 7, 12, 40]) {
  test(`land of ${count}: nobody covers another, and one more moves nobody${count === FEW ? " with a star" : ""}`, () => {
    const places = placeLand(plots(count, [3, 0])), at = [...places.values()];
    assert.equal(at.length, count);
    for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++)
      assert.ok(Math.abs(at[i][0] - at[j][0]) >= ROOM.width * 2 || Math.abs(at[i][1] - at[j][1]) >= ROOM.height * 2, `${i} covers ${j}`);
    const more = placeLand(plots(count + 1, [3, 0]));
    for (const [id, place] of places) if (count !== FEW || id === "invented-0" || id === "invented-3") assert.deepEqual(more.get(id), place);
    assert.deepEqual(placeLand(plots(count, [3, 0])), places);
  });
}

test("land: stars sit nearest the middle, in their order", () => {
  const places = placeLand(plots(40, [31, 7, 19, 2, 25])), far = (i: number) => farness(places.get(`invented-${i}`)!);
  const stars = [31, 7, 19, 2, 25].map(far), others = Array.from({ length: 40 }, (_, i) => i).filter((i) => ![31, 7, 19, 2, 25].includes(i)).map(far);
  const hair = 0.005; // the seats grow by trying points, so two of them may be swapped by a few pixels
  stars.slice(1).forEach((star, i) => assert.ok(star >= stars[i] - hair));
  assert.ok(Math.max(...stars) <= Math.min(...others) + hair);
});

test("land: nobody, and many more than a window holds", () => {
  assert.equal(placeLand([]).size, 0);
  assert.equal(new Set([...placeLand(plots(120)).values()].map(String)).size, 120);
});

/** What an eye would see as a fault. */
function faults(plan: NestPlan): string[] {
  const { rooms, tunnels, base, width, height } = plan, found: string[] = [];
  const gap = (r: NestPlan["rooms"][0], x: number, y: number) => Math.hypot(Math.max(0, Math.abs(x - r.x) - (r.half - r.tall)), y - r.y) - r.tall;
  rooms.forEach((r, i) => {
    if (r.x - r.half < 4 || r.x + r.half > width - 4 || r.floor > height - 4 || r.y - r.tall < base) found.push(`${i} over the edge`);
    rooms.forEach((o, j) => {
      const near = Math.max(o.x - o.half + o.tall, Math.min(o.x + o.half - o.tall, r.x));
      if (j > i && gap(r, near, o.y) - o.tall < 5) found.push(`${i} covers ${j}`);
      if (j !== i && o.branch.line.some(([x, y]) => gap(r, x, y) < o.branch.from)) found.push(`the way to ${j} crosses ${i}`);
    });
    tunnels.forEach((t) => { if (t.line.some(([x, y]) => gap(r, x, y) < Math.max(t.from, t.to))) found.push(`a tunnel crosses ${i}`); });
  });
  return found;
}
const where = (plan: NestPlan) => new Map(plan.rooms.map(({ id, x, y }) => [id, [x, y]]));

for (const [width, height] of [[1536, 756], [1366, 650], [560, 430]]) {
  for (const count of COUNTS) {
    if (width === 560 && count === 40) continue; // below: no soil is left there for one more
    test(`nest of ${count} at ${width} x ${height}: no fault, and one more moves nobody`, () => {
      const plan = placeNest(chambers(count), width, height);
      assert.equal(plan.rooms.length, count);
      assert.deepEqual(faults(plan), []);
      assert.deepEqual(placeNest(chambers(count), width, height), plan);
      const more = placeNest(chambers(count + 1), width, height, plan);
      assert.deepEqual(faults(more), []);
      for (const [id, at] of where(plan)) assert.deepEqual(where(more).get(id), at);
    });
  }
}

test("nest of 40 in the smallest window: small, and still no fault", () => assert.deepEqual(faults(placeNest(chambers(40), 560, 430)), []));

test("nest: tasks that come and go leave the others where they are", () => {
  const next = chance(3);
  let list = chambers(5), plan = placeNest(list, 1536, 756), id = 900;
  for (let i = 0; i < 25; i++) {
    list = next() < 0.5 && list.length > 2 ? list.filter((_, j) => j !== Math.floor(next() * list.length)) : [{ id: id++ }, ...list].slice(0, 8);
    const then = placeNest(list, 1536, 756, plan), old = where(plan);
    assert.deepEqual(faults(then), []);
    for (const room of then.rooms) if (old.has(room.id)) assert.deepEqual([room.x, room.y], old.get(room.id));
    plan = then;
  }
});

test("nest: nobody inside", () => assert.deepEqual(placeNest([], 1536, 756).rooms, []));
