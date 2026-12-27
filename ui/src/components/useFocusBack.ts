import { useLayoutEffect, type RefObject } from "react";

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
