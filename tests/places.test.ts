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
  const { rooms, tunnels, base, width, height, tree } = plan, found: string[] = [];
  // only in a tree may something pass close under the flat floor, or along the thin end of a tunnel, whose walls `cut` of `road.ts` draws up to 14% wider
  const gap = (r: NestPlan["rooms"][0], x: number, y: number) => Math.max(tree ? y - r.floor : -Infinity, Math.hypot(Math.max(0, Math.abs(x - r.x) - (r.half - r.tall)), y - r.y) - r.tall);
  rooms.forEach((r, i) => {
    if (r.x - r.half < 4 || r.x + r.half > width - 4 || r.floor > height - 4 || r.y - r.tall < base) found.push(`${i} over the edge`);
    rooms.forEach((o, j) => {
      const near = Math.max(o.x - o.half + o.tall, Math.min(o.x + o.half - o.tall, r.x));
      if (j > i && gap(r, near, o.y) - o.tall < 5) found.push(`${i} covers ${j}`);
      if (j !== i && o.branch.line.some(([x, y]) => gap(r, x, y) < o.branch.from)) found.push(`the way to ${j} crosses ${i}`);
    });
    tunnels.forEach(({ line, from, to }) => { if (line.some(([x, y], n) => gap(r, x, y) < (tree ? (from + ((to - from) * n) / (line.length - 1)) * 1.14 : Math.max(from, to)))) found.push(`a tunnel crosses ${i}`); });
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
      assert.deepEqual(faults(plan), [], `${count} parts\n${map(plan)}`);
      assert.deepEqual(placeTree(hung(count), width, height, 140).rooms, plan.rooms, "opened anew it is the same");
      if (before) for (const [id, at] of doors(before)) assert.ok(Math.hypot(at[0] - doors(plan).get(id)![0], at[1] - doors(plan).get(id)![1]) < 1e-6, `the door of ${id} moves with ${count} parts`);
      if (before?.spots.length === plan.spots.length) for (const [id, at] of where(before)) assert.deepEqual(where(plan).get(id), at);
      before = plan;
    }
    assert.ok(new Set(before!.rooms.map(({ limb }) => limb)).size >= 4, "branches behind the others too");
    assert.deepEqual(faults(placeTree(hung(30), width, height, 140)), [], "more than there is a step for");
  });
/** Where the tunnel of a chamber opens into it: it stays, also when the chamber gets smaller. */
const doors = (plan: NestPlan) => new Map(plan.rooms.map(({ id, branch }) => [id, branch.line.at(-1)!]));
/** The nest in letters, for who reads what failed. */
function map({ width, height, base, tunnels, rooms }: NestPlan): string {
  const rows = Array.from({ length: Math.ceil(height / 16) }, () => Array(Math.ceil(width / 8)).fill(" ")), put = (x: number, y: number, sign: string) => { const row = rows[Math.floor(y / 16)]; if (row && x >= 0 && x < width) row[Math.floor(x / 8)] = sign; };
  for (let x = 0; x < width; x += 8) put(x, base, "_");
  for (const { line } of [...tunnels, ...rooms.map(({ branch }) => branch)]) for (const [x, y] of line) put(x, y, "#");
  rooms.forEach(({ x, y, half, tall, floor }, i) => { for (let a = -half; a <= half; a += 8) for (let b = y - tall; b <= floor; b += 8) if (((a / half) ** 2) + (Math.min(0, b - y) / tall) ** 2 <= 1) put(x + a, b, String.fromCharCode(97 + i)); });
  return rows.map((row) => row.join("")).join("\n");
}

for (const [width, height] of [[1920, 940], [1366, 664], [1053, 664], [900, 546]])
  test(`tree at ${width} x ${height}: a branch leaves the main tunnel at a slant, bends, gets thinner, and ends in a chamber`, () => {
    const turn = (line: number[][], i: number, reach = 4) => { const a = line[Math.max(0, i - reach)], b = line[Math.min(line.length - 1, i + reach)]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
    const apart = (a: number, b: number) => { const d = Math.abs(a - b) % (2 * Math.PI); return Math.min(d, 2 * Math.PI - d) * (180 / Math.PI); };
    for (let count = 1; count <= 20; count++) {
      const plan = placeTree(hung(count), width, height, 140), [main, ...limbs] = plan.tunnels;
      assert.ok(Math.max(...main.line.map(([x]) => x)) - Math.min(...main.line.map(([x]) => x)) > width * 0.12, "the main tunnel leans");
      for (const { line, from, to, limb } of limbs) {
        const at = main.line.findIndex(([x, y]) => Math.hypot(x - line[0][0], y - line[0][1]) < 1e-6), leaves = apart(turn(line, 4), turn(main.line, at));
        assert.ok(at > 0, "it begins in the main tunnel");
        assert.ok(leaves > 15 && leaves < 120 && line[10][1] - line[0][1] > Math.abs(line[10][0] - line[0][0]) * 0.15, `branch ${limb} leaves at ${leaves.toFixed()} degrees\n${map(plan)}`);
        const [last, before] = [line.at(-1)!, line.at(-3)!], on = plan.rooms.filter(({ branch: { line: [[x, y]] } }) => x === last[0] && y === last[1]);
        assert.ok(on.length > 0 && to < from, `branch ${limb} ends in no chamber with ${count} parts`);
        if (on.some((room) => plan.rooms.indexOf(room) < 3)) assert.ok(apart(Math.atan2(last[1] - before[1], last[0] - before[0]), turn(on[0].branch.line, 0)) < 25, "and goes on into it with no corner");
        for (let i = 4; i < line.length - 4; i++) assert.ok(apart(turn(line, i - 2, 2), turn(line, i + 2, 2)) < 40, `branch ${limb} has a corner`);
        assert.ok(Math.max(...line.map((_, i) => turn(line, i) * 57.3).map((v) => apart(v / 57.3, turn(line, 0)))) > 10, `branch ${limb} is straight`);
      }
      const sides = plan.rooms.filter(({ limb }) => limb !== undefined).map(({ y, branch: { line: [[, from]] } }) => Math.sign(from - y));
      if (count >= 8) assert.ok(sides.includes(1) && sides.includes(-1), "chambers hang over the branches and under them");
    }
  });

test("tree: a chamber is as large as in the other nest, a little smaller with 20 parts, and as much of the window is used", () => {
  const wide = ({ rooms }: NestPlan) => Math.max(...rooms.map(({ x, half }) => x + half)) - Math.min(...rooms.map(({ x, half }) => x - half)), least = ({ rooms }: NestPlan) => Math.min(...rooms.map(({ half }) => half)), short: string[] = [];
  for (const [width, height] of [[1920, 940], [1536, 756], [1366, 664], [1280, 617], [1053, 664]]) for (const [count, share] of [[1, 0.92], [4, 0.92], [8, 0.99], [20, 0.8]]) {
    const now = placeNest(chambers(count + 1), width, height, 140), tree = placeTree(hung(count), width, height, 140);
    if (least(tree) < least(now) * share || wide(tree) < wide(now) * 0.9) short.push(`${count} parts at ${width}: ${least(tree).toFixed()} and ${least(now).toFixed()}, ${wide(tree).toFixed()} and ${wide(now).toFixed()} wide\n${map(tree)}`);
  }
  assert.deepEqual(short, [], short.join("\n"));
});

test("tree: parts that belong together share a branch, and one that leaves moves nobody", () => {
  const words = ["a", "b", "a", "b", "c", "c"], plan = placeTree(hung(6, words), 1366, 664), limbs = new Map(words.map((word) => [word, new Set<number>()]));
  for (const { id, limb } of plan.rooms) limbs.get(words[id])?.add(limb!);
  assert.deepEqual([...limbs.values()].map(({ size }) => size), [1, 1, 1]);
  assert.equal(new Set([...limbs.values()].flatMap((one) => [...one])).size, 3, "each word has a branch of its own");
  const less = placeTree(hung(6, words).filter(({ id }) => id !== 3), 1366, 664, 0, plan), old = where(plan);
  for (const [id, at] of where(less)) assert.deepEqual(at, old.get(id));
});

test("tree: what belongs nowhere has the number after the last part, as in `nest.ts`, and with one part more or less nobody takes its place", () => {
  const numbered = (count: number) => [...hung(count).slice(0, -1), { id: count, lost: true }];
  for (const [had, has] of [[7, 8], [8, 7]]) {
    const old = placeTree(numbered(had), 1366, 664), plan = placeTree(numbered(has), 1366, 664, 0, old), then = where(old), now = where(plan);
    assert.deepEqual([...now.keys()].sort((a, b) => a - b), Array.from({ length: has + 1 }, (_, id) => id), "each has a chamber");
    assert.deepEqual(now.get(has), then.get(had), "what belongs nowhere stays");
    for (let id = 0; id < 7; id++) assert.deepEqual(now.get(id), then.get(id));
    assert.deepEqual(faults(plan), []);
  }
});

test("tree: what is farther behind the glass is smaller, and every chamber keeps its place when it is dug smaller", () => {
  const { rooms, tunnels: [, ...limbs] } = placeTree(hung(20), 1366, 664), near = limbs.filter(({ back }) => !back), far = limbs.filter(({ back }) => back), half = (on: typeof limbs) => { const all = rooms.filter(({ limb }) => on.some((one) => one.limb === limb)); return all.reduce((sum, room) => sum + room.half, 0) / all.length; };
  assert.ok(near.length === 3 && far.length > 0 && far.every(({ from }) => near.every((one) => from < one.from * 0.9)) && half(far) < half(near));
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
