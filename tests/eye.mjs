/** What tests/pictures.mjs looks for in each view. Runs in the page, sent as text: it can use nothing of this file.
 *
 * Gives a list of { rule, what, where: [x, y, width, height] }, and `over` when two parts lie over each other. The rules:
 * `cut`, words that end short and are not whole under the pointer; `small`, a button or a link under 24 px; `overlap`; `outside`, a part
 * that leaves the window; `sideways`, a page that scrolls to the side. Words drawn on a canvas, such as the names on the land, are not seen. */
export function eye() {
  const wide = innerWidth, high = innerHeight, page = document.documentElement, range = document.createRange(), faults = [];
  const plain = (text) => text.replace(/\s+/g, " ").trim(), nameOf = (el) => plain(el.getAttribute("aria-label") ?? el.textContent).slice(0, 80);
  const tell = (rule, what, { left, top, right, bottom }, more) => faults.push({ rule, what, ...more, where: [left, top, right - left, bottom - top].map(Math.round) });

  const hides = (overflow) => overflow === "hidden" || overflow === "clip";
  /** What is in sight of a box of `el`, null for nothing, and whether some of it is cut. What a list scrolls to is not cut, and the edge of the window has its own rule. */
  const sightOf = (el, { left, top, right, bottom }, words) => {
    const slack = (bottom - top) / 4; // the box of the letters is taller than a tight line
    let cut = false, place = words ? "static" : getComputedStyle(el).position;
    for (let at = words ? el : el.parentElement; at && place !== "fixed"; at = at.parentElement) {
      const { overflowX, overflowY, position } = getComputedStyle(at), box = at.getBoundingClientRect(), escapes = place === "absolute" && position === "static";
      if (position !== "static") place = position;
      if (escapes || (box.left <= 0 && box.top <= 0 && box.right >= wide && box.bottom >= high)) continue;
      if (hides(overflowY) && box.bottom - box.top <= 1) return { box: null, cut: false }; // folded, or only for a screen reader
      if (hides(overflowX)) cut ||= left < box.left - 1 || right > box.right + 1;
      if (hides(overflowY)) cut ||= top < box.top - slack || bottom > box.bottom + slack;
      if (overflowX !== "visible") [left, right] = [Math.max(left, box.left), Math.min(right, box.right)];
      if (overflowY !== "visible") [top, bottom] = [Math.max(top, box.top), Math.min(bottom, box.bottom)];
    }
    return { box: right - left > 1 && bottom - top > 1 ? { left, top, right, bottom } : null, cut };
  };
  /** The browser may give no box to what the three dots stand for, so the element is asked too. */
  const isShort = (el, line) => {
    const { overflowX, overflowY } = getComputedStyle(el);
    return (hides(overflowX) && el.scrollWidth > el.clientWidth + 1) || (hides(overflowY) && el.scrollHeight > el.clientHeight + line / 2);
  };
  /** In a `title`, or in a part of the same button that shows only under the pointer, as in ui/src/components/Tag.tsx. */
  const isWhole = (el, text) => plain(el.closest("[title]")?.getAttribute("title") ?? "").includes(text)
    || [...(el.closest("button, a")?.querySelectorAll("*") ?? [])].some((other) => !other.checkVisibility() && plain(other.textContent).includes(text));

  const all = [...document.body.querySelectorAll("*")].filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
  const worded = new Map(); // each element with words of its own, and the boxes of them in sight
  for (const el of all) {
    const nodes = [...el.childNodes].filter(({ nodeType, data }) => nodeType === 3 && data.trim());
    const drawn = nodes.flatMap((node) => { range.selectNodeContents(node); return [...range.getClientRects()]; }), lines = drawn.map((line) => sightOf(el, line, true));
    const text = plain(nodes.map(({ data }) => data).join("")), boxes = lines.map(({ box }) => box).filter(Boolean);
    if ((lines.some(({ cut }) => cut) || (boxes.length && isShort(el, drawn[0].bottom - drawn[0].top))) && !isWhole(el, text)) tell("cut", text, el.getBoundingClientRect());
    if (boxes.length) worded.set(el, boxes);
  }

  const parts = new Map(); // what has a ground of its own under its words counts whole, the rest only where its words are
  for (const el of all) {
    const ground = !/^rgba\(.*, 0\)$|\/ 0\)$/.test(getComputedStyle(el).backgroundColor) && [...worded.keys()].some((one) => el.contains(one));
    const { box } = ground ? sightOf(el, el.getBoundingClientRect(), false) : {};
    if (box) parts.set(el, [box]);
    else if (worded.has(el)) parts.set(el, worded.get(el));
  }
  const lapOf = (a, b) => {
    if (!a || !b || a.contains(b) || b.contains(a)) return null;
    for (const p of parts.get(a)) for (const q of parts.get(b)) {
      const lap = { left: Math.max(p.left, q.left), top: Math.max(p.top, q.top), right: Math.min(p.right, q.right), bottom: Math.min(p.bottom, q.bottom) };
      if (lap.right - lap.left > 2 && lap.bottom - lap.top > 2) return lap;
    }
    return null;
  };
  const above = (el) => { do el = el.parentElement; while (el && !parts.has(el)); return el; };
  const names = [...parts.keys()];
  names.forEach((a, place) => names.slice(place + 1).forEach((b) => {
    const lap = lapOf(a, b);
    if (lap && !lapOf(above(a), b) && !lapOf(a, above(b))) tell("overlap", nameOf(a), lap, { over: nameOf(b) }); // once, for the largest two, and not for each word in them
  }));

  const buttons = all.filter((el) => el.matches("button, a[href]")), gone = [];
  for (const el of buttons) {
    const box = el.getBoundingClientRect(), short = Math.min(box.right - box.left, box.bottom - box.top);
    if (short < 23.9 && getComputedStyle(el).pointerEvents !== "none") tell("small", nameOf(el), box); // 23.9: a fraction of a pixel is lost in the sums
  }
  for (const el of all) {
    const boxes = parts.get(el) ?? (buttons.includes(el) ? [sightOf(el, el.getBoundingClientRect(), false).box].filter(Boolean) : []);
    const out = boxes.find(({ left, top, right, bottom }) => left < -1 || top < -1 || right > wide + 1 || bottom > high + 1);
    if (!out || gone.some((one) => one.contains(el))) continue;
    gone.push(el);
    tell("outside", nameOf(el), out);
  }
  if (page.scrollWidth > page.clientWidth) tell("sideways", "the page", { left: 0, top: 0, right: page.scrollWidth, bottom: high });
  return faults;
}
