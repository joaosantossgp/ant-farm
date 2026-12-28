import { useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from "react";

/** Gives the focus to `first` when the part appears, and back to where it was when the part goes, unless the person moved it elsewhere. */
export function useFocusBack(first: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const before = document.activeElement, holder = first.current?.closest("section");
    first.current?.focus({ preventScroll: true });
    return () => {
      if (before instanceof HTMLElement && (holder?.contains(document.activeElement) || document.activeElement === document.body)) before.focus({ preventScroll: true });
    };
  }, []); // eslint-disable-line -- once: it is about the part, not about its values
}

/** When what had the keyboard goes away under it, as a button that was clicked does, the keyboard goes on from `holder`, and not from the top
 * of the page. `holder` needs a `tabIndex`, or `to` says what takes it. */
export function useFocusKept(holder: RefObject<HTMLElement | null>, to = () => holder.current) {
  const inside = useRef(false);
  useLayoutEffect(() => {
    const look = ({ target }: Event) => { inside.current = target instanceof Node && Boolean(holder.current?.contains(target)); };
    for (const name of ["focusin", "pointerdown"]) document.addEventListener(name, look);
    return () => { for (const name of ["focusin", "pointerdown"]) document.removeEventListener(name, look); };
  }, [holder]);
  useLayoutEffect(() => { if (inside.current && document.activeElement === document.body) to()?.focus({ preventScroll: true }); });
}

/** The arrows go from button to button of a part, one that can also begin in the part itself. */
export function walkButtons(event: KeyboardEvent, holder: HTMLElement) {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!step || event.target instanceof HTMLTextAreaElement) return;
  event.preventDefault(); // or the land behind moves too
  const all = [...holder.querySelectorAll<HTMLElement>("button:not([data-close]), textarea")], at = all.indexOf(document.activeElement as HTMLElement);
  all[Math.max(0, Math.min(all.length - 1, at + step))]?.focus();
}
