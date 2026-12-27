import { useEffect, useState } from "react";

/** How the person likes the page. The same shape as `Look` of `ui/src/scene/types.ts`. `letter`: px. */
export type Look = { mode: "dark" | "light"; motion: "normal" | "little"; letter: number; spacing: "tight" | "normal" | "wide" };

export const LETTERS = { small: 12.8, normal: 14.5, large: 17.6 };
const STORED = "ant_farm.look";
/** What the owner chose in the visual rounds. */
const FIRST: Look = { mode: "dark", motion: "normal", letter: LETTERS.small, spacing: "wide" };

/** What was stored, each value only when it is one of ours. */
function readLook(): Look {
  let kept: Partial<Look> = {};
  try {
    kept = (JSON.parse(window.localStorage.getItem(STORED) ?? "{}") as Partial<Look> | null) ?? {};
  } catch { /* unreadable or not allowed: the first look */ }
  return {
    mode: kept.mode === "light" ? "light" : FIRST.mode,
    motion: kept.motion === "little" ? "little" : FIRST.motion,
    letter: Object.values(LETTERS).find((size) => size === kept.letter) ?? FIRST.letter,
    spacing: kept.spacing === "tight" || kept.spacing === "normal" ? kept.spacing : FIRST.spacing,
  };
}

/** The look in use, on the root of the page where tokens.css reads it, and how to change it. One part of the page uses it: the root screen, and until then the page of parts of dev mode.
 * shortcut: the window runs in private mode, so its storage goes away when it closes. Python has to keep it for the next opening. */
export function useLook(): [Look, (look: Look) => void] {
  const [look, setLook] = useState(readLook);
  useEffect(() => {
    const root = document.documentElement, { mode, motion, spacing } = look;
    Object.assign(root.dataset, { mode, motion, spacing });
    root.style.setProperty("--letter", `${look.letter}px`);
    try {
      window.localStorage.setItem(STORED, JSON.stringify(look));
    } catch { /* it still holds while the window is open */ }
  }, [look]);
  return [look, setLook];
}
