import { useCallback, useEffect, useRef, useState } from "react";

import { callBridge } from "./bridge";

/** How the person likes the page. The same shape as `Look` of `ui/src/scene/types.ts`. `letter`: px. */
export type Look = { mode: "dark" | "light"; motion: "normal" | "little"; letter: number; spacing: "tight" | "normal" | "wide" };

export const LETTERS = { small: 12.8, normal: 14.5, large: 17.6 };
/** What the owner chose in the visual rounds: it holds for what was never changed. */
const FIRST: Look = { mode: "dark", motion: "normal", letter: LETTERS.small, spacing: "wide" };

/** The look in use, on the root of the page where tokens.css reads it, how to change it, and why it is not being kept
 * (null: it is). One part of the page uses it: the root screen, and until then the page of parts of dev mode. */
export function useLook(): [Look, (look: Look) => void, string | null] {
  const [look, setLook] = useState(FIRST);
  const [problem, setProblem] = useState<string | null>(null);
  const saved = useRef<Promise<unknown>>(Promise.resolve());
  const changed = useRef(false);
  const failed = (error: unknown) => setProblem(error instanceof Error ? error.message : String(error));
  useEffect(() => {
    callBridge("settings", {}).then(({ mode, motion, letter, spacing }) => {
      if (changed.current) return; // the person was faster than the file
      setLook((now) => ({ mode: mode ?? now.mode, motion: motion ?? now.motion, letter: letter ?? now.letter, spacing: spacing ?? now.spacing }));
    }).catch(failed);
  }, []);
  useEffect(() => {
    const root = document.documentElement, { mode, motion, spacing } = look;
    Object.assign(root.dataset, { mode, motion, spacing });
    root.style.setProperty("--letter", `${look.letter}px`);
  }, [look]);
  const change = useCallback((next: Look) => {
    changed.current = true;
    setLook(next);
    // One after the other: two quick clicks must not land in the wrong order.
    saved.current = saved.current.then(() => callBridge("save_settings", next)).then(() => setProblem(null), failed);
  }, []);
  return [look, change, problem];
}
