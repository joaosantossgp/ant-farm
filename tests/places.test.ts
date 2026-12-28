/** The places of the scene, run by Node itself. All projects, parts and tasks are invented. */
import assert from "node:assert/strict";
import { test } from "node:test";

import { chance } from "../ui/src/scene/math.ts";
import { placeNest, shift, smaller, type NestPlan } from "../ui/src/scene/nestPlaces.ts";
import { placeWords, type Rect, type Spot } from "../ui/src/scene/nestTags.ts";
import { placeTree } from "../ui/src/scene/nestTree.ts";
import { farness, FEW, placeLand, ROOM } from "../ui/src/scene/places.ts";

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
  // a dome over a flat floor
  const gap = (r: NestPlan["rooms"][0], x: number, y: number) => Math.max(y - r.floor, Math.hypot(Math.max(0, Math.abs(x - r.x) - (r.half - r.tall)), y - r.y) - r.tall);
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

for (const [width, height] of [[1536, 756], [1366, 714], [938, 714], [900, 546], [473, 546], [340, 526]]) for (const count of [1, 4, 8, 15])
  test(`nest of ${count} at ${width} x ${height}: no fault, and one more moves nobody`, () => {
    const plan = placeNest(chambers(count), width, height, 140);
    assert.equal(plan.rooms.length, count);
    assert.deepEqual(faults(plan), []);
    assert.deepEqual(placeNest(chambers(count), width, height, 140), plan);
    const more = placeNest(chambers(count + 1), width, height, 140, plan);
    assert.deepEqual(faults(more), []);
    if (more.spots[0].x === plan.spots[0].x) for (const [id, at] of where(plan)) assert.deepEqual(where(more).get(id), at);
    else assert.ok(count > 4 && width < 1000, "there is soil for one more"); // in a small window all of it is dug again
  });

test("nest: parts that come and go leave the others where they are", () => {
  const next = chance(3);
  let list = chambers(5), plan = placeNest(list, 1536, 756), id = 900;
  for (let i = 0; i < 25; i++) {
    list = next() < 0.5 && list.length > 2 ? list.filter((_, j) => j !== Math.floor(next() * list.length)) : [{ id: id++ }, ...list].slice(0, 8);
    const then = placeNest(list, 1536, 756, 0, plan), old = where(plan);
    assert.deepEqual(faults(then), []);
    for (const room of then.rooms) if (old.has(room.id)) assert.deepEqual([room.x, room.y], old.get(room.id));
    plan = then;
  }
});

test("nest: beside what covers the left it is the same nest, and it comes back whole", () => {
  const plan = placeNest(chambers(5), 700, 660, 140), there = shift(plan, 313), at = (one: NestPlan) => [one.mouth, ...one.rooms.flatMap(({ x, branch }) => [x, branch.line[0][0]]), one.spots[4].x, one.tunnels[0].line[9][0]];
  assert.deepEqual([there.left, there.width, there.rooms.map(({ y, half }) => [y, half])], [313, 700, plan.rooms.map(({ y, half }) => [y, half])]);
  at(there).forEach((x, i) => assert.ok(Math.abs(x - 313 - at(plan)[i]) < 1e-9));
  assert.ok(there.rooms.every(({ x, half }) => x - half > 313 && x + half < 1013));
  assert.equal(shift(there, 313), there);
  const back = where(shift(there, 0));
  for (const [id, [x, y]] of where(plan)) assert.ok(Math.abs(back.get(id)![0] - x) < 1e-9 && back.get(id)![1] === y);
});

// ---- The nest as a tree
const hung = (count: number, kin?: string[]) => [...Array.from({ length: count }, (_, id) => ({ id, kin: kin?.[id] })), { id: 99, lost: true }];
for (const [width, height] of [[1920, 940], [1536, 756], [1366, 664], [1053, 664], [900, 546], [473, 546], [340, 526]])
  test(`tree at ${width} x ${height}: from 1 part to 20 no fault, and nobody ever moves`, () => {
    let before: NestPlan | undefined;
    for (let count = 1; count <= 20; count++) {
      const plan = placeTree(hung(count), width, height, 140, before);
      assert.equal(plan.rooms.length, count + 1);
      assert.deepEqual(faults(plan), [], `${count} parts`);
      assert.deepEqual(placeTree(hung(count), width, height, 140).rooms, plan.rooms, "opened anew it is the same");
      if (before && before.spots.length === plan.spots.length) for (const [id, at] of where(before)) assert.deepEqual(where(plan).get(id), at);
      else assert.ok(!before || width < 640, "there is a place for each of 20 parts from the start");
      for (const { line: [[x, y]] } of plan.tunnels.slice(1)) assert.ok(plan.tunnels[0].line.some(([a, b]) => Math.hypot(a - x, b - y) < 1e-6), "a branch leaves the main tunnel");
      before = plan;
    }
    assert.equal(new Set(before!.rooms.map(({ limb }) => limb)).size, 6);
  });

test("tree: parts that belong together share a branch, and one that leaves moves nobody", () => {
  const words = ["a", "b", "a", "b", "c", "a", "b", "c"], plan = placeTree(hung(8, words), 1366, 664), limbs = new Map(words.map((word) => [word, new Set<number>()]));
  for (const { id, limb } of plan.rooms) limbs.get(words[id])?.add(limb!);
  assert.deepEqual([...limbs.values()].map(({ size }) => size), [1, 1, 1]);
  assert.equal(new Set([...limbs.values()].flatMap((one) => [...one])).size, 3, "each word has a branch of its own");
  const less = placeTree(hung(8, words).filter(({ id }) => id !== 3), 1366, 664, 0, plan), old = where(plan);
  for (const [id, at] of where(less)) assert.deepEqual(at, old.get(id));
});

test("tree: what is farther behind the glass is smaller, and every chamber keeps its place when it is dug smaller", () => {
  const { rooms } = placeTree(hung(20), 1366, 664), far = [...rooms].sort((a, b) => a.back! - b.back!);
  far.slice(1).forEach((room, i) => assert.ok(room.half <= far[i].half));
  assert.ok(far.at(-1)!.half < far[0].half * 0.8);
  for (const room of rooms) { const less = smaller(room, 0.66); assert.ok(Math.abs(less.x - room.x) < room.half * 0.35 && less.floor <= room.floor); }
});

// ---- The words of a nest
const NAMES: [name: string, share: number][] = [
  ["Telas", 1], ["Dados", 0.95], ["Testes", 0.85], ["Documentos", 0.8], ["Relatórios", 0.9], ["Site", 0.85], ["Entrada", 0.8], ["Cadastro", 0.85], ["Avisos", 0.75], ["Busca", 0.8], ["Pagamentos", 0.9], ["Tradução", 0.75], ["Impressão", 0.75], ["Ajuda", 0.75],
];
/** The part of each of nine tasks, as they come. */
const BUSY = [0, 0, 1, 2, -1, 1, 3, 2, 4];
/** The words of a nest with `count` parts and `tasks` at work, in a window as the page gives it, with the size of the letters `letter`. */
function worded(count: number, tasks: number, width: number, height: number, letter: number, busy = BUSY, tree = false) {
  const bottom = height - Math.round(letter * 4.2), plan = tree ? placeTree(hung(count), width, bottom, 140) : placeNest(chambers(count + 1), width, bottom, 140), chip = Math.max(28, letter * 1.9), here = Array(count + 1).fill(0);
  for (const part of busy.slice(0, tasks)) here[part < 0 ? count : part % count]++;
  const words = plan.rooms.map((room, i) => ({
    room: smaller(room, NAMES[i]?.[1] ?? 0.66), name: { width: i < count ? NAMES[i % NAMES.length][0].length * 0.6 * letter + 4.2 * letter : 9.5 * letter, height: Math.max(24, letter * 1.75) },
    tasks: here[i] ? [{ width: 15 * letter, height: here[i] * (chip + 3) }, { width: 15 * letter, height: chip }, { width: Math.min(4, here[i]) * (chip + 3), height: Math.ceil(here[i] / 4) * (chip + 3) }] : null,
    calls: busy.slice(0, tasks).indexOf(i < count ? i : -1) % 2 === 0, // of some of them somebody waits for the person
  }));
  const dir = plan.mouth < width / 2 ? 1 : -1, end = plan.mouth + dir * 400, ground: Rect = [Math.min(plan.mouth, end), plan.base - 44, Math.max(plan.mouth, end), plan.base + 4];
  return { spots: placeWords(words, [6, 64, width - 6, bottom], [ground]), ground, bottom, bodies: words.map(({ room: r }): Rect => [r.x - r.half * 0.6, r.y - r.tall * 0.3, r.x + r.half * 0.6, r.floor]) };
}
const meet = (a: Rect, b: Rect) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const boxes = (spots: Spot[]) => spots.flatMap(({ name, tasks }) => [name, tasks]).filter((box) => box !== null);

for (const [width, height] of [[1920, 1000], [1366, 768], [938, 768], [900, 600], [473, 600]]) for (const count of [3, 7, 14])
  test(`words: ${count} parts at ${width} x ${height}, with 0 to 9 tasks: every name is there, and covers no name, no sign, no leaf and not the bar`, () => {
    for (const tasks of [0, 1, 4, 9]) for (const letter of [12.8, 14.5]) {
      const { spots, ground, bottom, bodies } = worded(count, tasks, width, height, letter), all = boxes(spots);
      assert.ok(spots.every(({ name }) => name), `a name is lost with ${tasks} tasks`);
      all.forEach((box, i) => {
        assert.ok(!all.slice(0, i).some((other) => meet(box, other)) && !meet(box, ground), `${tasks} tasks: a word covers another`);
        assert.ok(box[0] >= 0 && box[2] <= width && box[3] <= bottom, "a word leaves the window");
      });
      // in the smallest ones a name may lie over a part of a chamber
      if (width > 900) for (const { name } of spots) assert.ok(!bodies.some((body) => meet(name!, body)), `${tasks} tasks: a name covers a chamber`);
    }
  });

for (const [width, height] of [[1920, 1000], [1366, 768], [1053, 768]]) for (const count of [1, 8, 20])
  test(`words of a tree: ${count} parts at ${width} x ${height}: every name is there, and covers no other word and no chamber`, () => {
    for (const tasks of [0, 4, 9]) for (const letter of [12.8, 14.5]) {
      const { spots, ground, bodies } = worded(count, tasks, width, height, letter, BUSY, true), all = boxes(spots);
      assert.ok(spots.every(({ name }) => name), `a name is lost with ${tasks} tasks`);
      all.forEach((box, i) => assert.ok(!all.slice(0, i).some((other) => meet(box, other)) && !meet(box, ground), `${tasks} tasks: a word covers another`));
      for (const { name } of spots) assert.ok(!bodies.some((body) => meet(name!, body)), `${tasks} tasks: a name covers a chamber`);
    }
  });

test("words: with room, tasks show whole; with none for a name, it is cut short or left out, and covers nothing", () => {
  assert.ok(worded(3, 4, 1366, 768, 12.8).spots.every(({ tasks, form }) => !tasks || form === 0));
  const { spots } = worded(14, 9, 340, 526, 17.6), names = spots.map(({ name }) => name).filter((name) => name !== null);
  assert.ok(names.length > 5 && names.length < 15, `${names.length}`);
  names.forEach((name, i) => assert.ok(!names.slice(0, i).some((other) => meet(name, other)) && !spots.some(({ tasks }) => tasks && meet(name, tasks))));
});

test("words: five tasks that belong nowhere say the first one's name at the least", () => {
  for (const [width, height] of [[1920, 1000], [1366, 768]]) for (const count of [3, 7, 11]) for (const letter of [12.8, 14.5]) {
    const { spots } = worded(count, 5, width, height, letter, [-1, -1, -1, -1, -1]), { form } = spots.find(({ tasks }) => tasks)!;
    assert.ok(form < 2, `${count} parts at ${width}: only their signs`);
  }
});
