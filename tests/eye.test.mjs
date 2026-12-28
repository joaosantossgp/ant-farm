// What the eye finds in a view, with boxes written here in the place of a browser. test_kit.py runs it.
import assert from "node:assert/strict";
import { test } from "node:test";

import { eye } from "./eye.mjs";

const LOOK = { overflowX: "visible", overflowY: "visible", position: "static", backgroundColor: "rgba(0, 0, 0, 0)", pointerEvents: "auto" };
const PLATE = { backgroundColor: "rgb(0, 0, 0)" }, CLIP = { overflowX: "hidden", overflowY: "hidden" }, LIST = { overflowX: "auto", overflowY: "auto" };
const rectOf = ([left, top, width, height]) => ({ left, top, right: left + width, bottom: top + height });

/** One element: its box as [x, y, width, height]. `words` are its own, at `lines`, or in the whole box; the rest are its style and what is in it. */
class Box {
  constructor(tag, box, { words, lines = [box], title, label, hidden = false, full = box, ...style } = {}, ...children) {
    const inner = words ? [{ nodeType: 3, data: words, lines: lines.map(rectOf) }] : [];
    Object.assign(this, { tag, rect: rectOf(box), words: words ?? "", title, label, hidden, style: { ...LOOK, ...style }, children, childNodes: [...inner, ...children], parentElement: null });
    Object.assign(this, { clientWidth: box[2], clientHeight: box[3], scrollWidth: full[2], scrollHeight: full[3] });
    for (const child of children) child.parentElement = this;
  }
  get textContent() { return this.words + this.children.map((child) => child.textContent).join(""); }
  getBoundingClientRect() { return this.rect; }
  getAttribute(name) { return { title: this.title, "aria-label": this.label }[name] ?? null; }
  checkVisibility() { return !this.hidden && (this.parentElement?.checkVisibility() ?? true); }
  contains(other) { return other === this || this.children.some((child) => child.contains(other)); }
  querySelectorAll() { return this.children.flatMap((child) => [child, ...child.querySelectorAll("*")]); }
  matches(selector) { return selector === "[title]" ? this.title !== undefined : selector.split(", ").some((one) => one.replace("[href]", "") === this.tag); }
  closest(selector) { return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null; }
}
const box = (...given) => new Box(...given);

/** The faults of a window of 900 x 600 with these in it. */
function look(children, page = 900) {
  Object.assign(globalThis, { innerWidth: 900, innerHeight: 600, getComputedStyle: ({ style }) => style });
  globalThis.document = {
    body: box("body", [0, 0, 900, 600], CLIP, ...children), documentElement: { scrollWidth: page, clientWidth: 900 },
    createRange: () => ({ selectNodeContents(node) { this.node = node; }, getClientRects() { return this.node.lines; } }),
  };
  return (0, eval)(`(${eye})()`); // as text, as the browser gets it
}
const rules = (...children) => look(children).map(({ rule }) => rule);

test("words that are cut are told, with what and where, and those whole under the pointer are not", () => {
  const long = { words: "Uma tarefa de nome comprido", lines: [[10, 10, 200, 20]], full: [0, 0, 200, 20], ...CLIP };
  assert.deepEqual(look([box("p", [10, 10, 100, 20], long)]), [{ rule: "cut", what: "Uma tarefa de nome comprido", where: [10, 10, 100, 20] }]);
  assert.deepEqual(rules(box("p", [10, 10, 100, 20], { ...long, title: "Uma tarefa" })), ["cut"]); // not the whole
  assert.deepEqual(rules(box("p", [10, 10, 100, 20], { ...long, title: "A próxima: Uma tarefa de nome comprido" })), []);
  assert.deepEqual(rules(box("p", [10, 10, 200, 20], long)), []); // it fits
  const tip = box("span", [0, 0, 0, 0], { words: "Uma tarefa de nome comprido · roda", lines: [], hidden: true });
  assert.deepEqual(rules(box("button", [10, 10, 100, 30], {}, box("span", [10, 10, 100, 20], long), tip)), []);
});

test("words can be cut by lines, by what they are in, and where the browser gives no box to the rest", () => {
  const two = { words: "Uma linha e outra", lines: [[10, 10, 90, 20], [10, 30, 90, 20]] };
  assert.deepEqual(rules(box("h2", [10, 10, 100, 20], { ...two, ...CLIP })), ["cut"]);
  assert.deepEqual(rules(box("h2", [10, 10, 100, 40], { ...two, ...CLIP })), []);
  assert.deepEqual(rules(box("div", [10, 10, 50, 40], CLIP, box("p", [10, 10, 100, 40], two))), ["cut"]);
  assert.deepEqual(rules(box("p", [10, 10, 100, 20], { words: "Cortada", full: [0, 0, 180, 20], ...CLIP })), ["cut"]);
  assert.deepEqual(rules(box("p", [10, 10, 100, 16], { words: "Linha justa", lines: [[10, 8, 90, 20]], full: [0, 0, 100, 20], ...CLIP })), []);
});

test("what a list scrolls to, what only a screen reader has and what is hidden are not cut", () => {
  const row = box("p", [10, 300, 100, 20], { words: "Mais abaixo" });
  assert.deepEqual(rules(box("div", [10, 10, 100, 100], LIST, row)), []);
  assert.deepEqual(rules(box("span", [10, 10, 1, 1], { words: "na fila", lines: [[10, 10, 60, 20]], position: "absolute", ...CLIP })), []);
  assert.deepEqual(rules(box("p", [10, 10, 10, 20], { words: "Escondida", lines: [[10, 10, 60, 20]], hidden: true, ...CLIP })), []);
});

test("a button or a link under 24 px is told", () => {
  const button = (width, height, more) => box("button", [10, 10, width, height], { label: "Fechar", ...more });
  assert.deepEqual(look([button(20, 30)]), [{ rule: "small", what: "Fechar", where: [10, 10, 20, 30] }]);
  assert.deepEqual(rules(box("a", [10, 10, 80, 18], { words: "Abrir" })), ["small"]);
  assert.deepEqual(rules(button(24, 24)), []);
  assert.deepEqual(rules(button(20, 20, { pointerEvents: "none" })), []); // nothing to click
});

test("two parts with words that lie over each other are told once, and one inside the other is not", () => {
  const card = (x, name) => box("section", [x, 100, 200, 100], { label: name, ...PLATE }, box("p", [x + 10, 110, 180, 20], { words: `Título de ${name}` }), box("p", [x + 10, 140, 180, 20], { words: "Texto" }));
  assert.deepEqual(look([card(100, "A"), card(250, "B")]), [{ rule: "overlap", what: "A", over: "B", where: [250, 100, 50, 100] }]);
  assert.deepEqual(rules(card(100, "A"), card(300, "B")), []);
  assert.deepEqual(rules(box("p", [10, 10, 100, 20], { words: "Um" }), box("p", [60, 15, 100, 20], { words: "Outro" })), ["overlap"]);
  assert.deepEqual(rules(box("p", [10, 10, 400, 20], { words: "Curto", lines: [[10, 10, 50, 20]] }), box("p", [200, 10, 100, 20], { words: "No vazio dele" })), []);
});

test("a part that leaves the window is told, and not again for each word in it", () => {
  const card = (x) => box("section", [x, 100, 200, 100], { label: "Cartão", ...PLATE }, box("p", [x + 10, 110, 180, 20], { words: "Texto" }));
  assert.deepEqual(look([card(800)]), [{ rule: "outside", what: "Cartão", where: [800, 100, 200, 100] }]);
  assert.deepEqual(rules(box("button", [-20, 10, 40, 40], { label: "Mapa" })), ["outside"]);
  assert.deepEqual(rules(card(700)), []);
});

test("a page that scrolls sideways is told", () => {
  assert.deepEqual(look([], 950), [{ rule: "sideways", what: "the page", where: [0, 0, 950, 600] }]);
  assert.deepEqual(look([]), []);
});
