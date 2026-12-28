/** The three ways to see how a project is built (issue 44), without a page: no file is lost on the way to the screen, and the grains lie well. */
import assert from "node:assert/strict";
import { test } from "node:test";

import { heap, radiusOf, scaleFor } from "../ui/src/structure/heap.ts";
import { filesOf, foldersOf, looseOf, rowsOf, treeOf, wayTo, type Folder, type Raw } from "../ui/src/structure/tree.ts";

const task = { id: 1, title: "Cupom", work: "carrier" as const, ai: "Claude", paths: ["shop/deep/er/a.ts"] };
const raw = (many = 40): Raw => ({
  name: "Loja", invented: true, grew: 400, read: "", tasks: [task],
  parts: [{ name: "Vitrine", about: null, paths: ["shop/window"] }, { name: "Loja", about: "Vende", paths: ["shop", "README.md"] }, { name: "Vazia", about: null, paths: ["nothing"] }],
  lines: { "shop/window": "What is seen" },
  files: [["shop/window/a.css", 10, 900, 1, 1, null], ["shop/lock.json", 9e5, null, 1, 1, null], ["README.md", 10, 5, 90, 0, "Read me"], ["other/x.py", 1, 7, 3, 0, null], ["shop/deep/er/a.ts", 10, 3, 0, 9, null], ["shop/deep/er/b.ts", 10, 30, 0, 9, null],
    ...Array.from({ length: many }, (_, i): Raw["files"][number] => [`shop/many/f${i}.ts`, 100, 10 + i, i, 0, null])],
});
const paths = (f: Folder) => [...filesOf(f)].map((file) => file.path).sort();

test("every file is in one place, the longest path wins, and one of no part is said", () => {
  const { files } = raw(), root = treeOf(raw()), [shop, window] = root.folders; // the largest first
  assert.deepEqual(paths(root), files.map(([path]) => path).sort());
  assert.deepEqual(root.folders.map((f) => f.name), ["Loja", "Vitrine", "Sem lugar certo"]);
  assert.deepEqual(paths(window), ["shop/window/a.css"]);
  assert.equal(window.grew, 1);
  assert.equal(shop.folders.some((f) => f.tasks[0] === task), true);
  assert.deepEqual(wayTo(window.files[0]).map((f) => f.name), ["Loja", "Vitrine"]);
});
test("what does not fit is gathered, never dropped, and who works is always seen", () => {
  const [part] = treeOf(raw()).folders;
  for (const most of [3, 4, 9]) {
    const rows = rowsOf(part, most), seen = rows.flatMap((n) => (n.kind === "file" ? [n.path] : paths(n)));
    assert.ok(rows.length <= most);
    assert.deepEqual(seen.sort(), paths(part));
    assert.ok(rows.some((n) => n.tasks.length));
  }
  const shown = [...foldersOf(part, 2), looseOf(part)!];
  assert.deepEqual(shown.flatMap(paths).sort(), paths(part));
});
test("grains lie inside the hollow, and none over another", () => {
  const dome = { half: 118, tall: 72, floor: 40 };
  for (const many of [1, 7, 60, 150]) {
    const lines = Array.from({ length: many }, (_, i) => 900 / (i + 1)), scale = scaleFor(lines, dome), seats = heap(lines.map((n) => radiusOf(n, scale, dome)), dome)!;
    assert.equal(seats.length, many);
    for (const [i, a] of seats.entries()) {
      assert.ok(a.y - a.r > -0.01 && Math.hypot(a.x / dome.half, (a.y - dome.floor) / dome.tall) < 1);
      for (const b of seats.slice(0, i)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r - 2.5, `${many}: ${Math.hypot(a.x - b.x, a.y - b.y)} < ${a.r + b.r}`);
    }
  }
});
