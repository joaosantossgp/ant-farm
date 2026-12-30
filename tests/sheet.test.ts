/** The way back in the sheet at the right, run by Node itself. */
import assert from "node:assert/strict";
import { test } from "node:test";

import { into, isOpen, show, type View } from "../ui/src/lib/sheet.ts";

const names = (stack: readonly View[]) => stack.map(({ name, id }) => (id === undefined ? name : `${name} ${id}`)).join(" > ");
const more: View = { name: "more" }, tasks: View = { name: "tasks" }, queue: View = { name: "queue" }, task = (id: number): View => ({ name: "task", id });

test("what the page opens takes the place of all, and what is opened inside goes over it", () => {
  assert.equal(names(show([], queue)), "queue");
  assert.equal(names(into(into(into([], more), tasks), task(5))), "more > tasks > task 5");
  assert.equal(names(show([more, tasks, task(5)], queue)), "queue"); // and one Esc closes it
  assert.equal(names(show([task(5)], task(6))), "task 6");
});

test("one that is there already is gone back to, and never there twice", () => {
  assert.equal(names(into([more, tasks, task(5)], tasks)), "more > tasks");
  assert.equal(names(show([more, tasks, task(5)], more)), "more");
  assert.equal(names(into([tasks, task(5)], task(6))), "tasks > task 5 > task 6"); // another task is another thing
});

test("the button of what shows closes it, and only that one is lit", () => {
  assert.equal(names(show([queue], queue)), "");
  assert.equal(names(show([more, queue], queue)), "");
  assert.deepEqual([isOpen([more, tasks], "tasks"), isOpen([more, tasks], "more"), isOpen([{ name: "part", id: null }], "part", null), isOpen([{ name: "part", id: null }], "part", "a"), isOpen([], "more")], [true, false, true, false, false]);
});
