import { useCallback, useEffect, useRef, useState } from "react";

import { callBridge } from "./bridge";
import { keep } from "./keep";

/** How the person likes the page. The same shape as `Look` of `ui/src/scene/types.ts`. `letter`: px. */
export type Look = { mode: "dark" | "light"; motion: "normal" | "little"; letter: number; spacing: "tight" | "normal" | "wide" };

export const LETTERS = { small: 12.8, normal: 14.5, large: 17.6 };
/** What the owner chose in the visual rounds: it holds for what was never changed. */
const FIRST: Look = { mode: "dark", motion: "normal", letter: LETTERS.small, spacing: "wide" };

/** The look in use, on the root of the page where tokens.css reads it, how to change it, and why it is not being kept
 * (null: it is). One part of the page uses it: the root screen, and until then the page of parts of dev mode. */
export function useLook(): [Look, (changes: Partial<Look>) => void, string | null] {
  const [{ look, problem }, setKept] = useState<{ look: Look; problem: string | null }>({ look: FIRST, problem: null });
  const change = useRef<(changes: Partial<Look>) => void>(() => {});
  useEffect(() => { change.current = keep(callBridge, ({ mode, motion, letter, spacing }, problem) => setKept({ look: { mode: mode ?? FIRST.mode, motion: motion ?? FIRST.motion, letter: letter ?? FIRST.letter, spacing: spacing ?? FIRST.spacing }, problem })); }, []);
  useEffect(() => {
    const root = document.documentElement, { mode, motion, spacing } = look;
    Object.assign(root.dataset, { mode, motion, spacing });
    root.style.setProperty("--letter", `${look.letter}px`);
  }, [look]);
  return [look, useCallback((changes) => change.current(changes), []), problem];
}
