import { useCallback, useEffect, useRef, useState } from "react";

import { callBridge, type Settings } from "./bridge";
import { keep } from "./keep";

/** How the person likes the page. The same shape as `Look` of `ui/src/scene/types.ts`. `letter`: px. */
export type Look = { mode: "dark" | "light"; motion: "normal" | "little"; letter: number; spacing: "tight" | "normal" | "wide" };

export const LETTERS = { small: 12.8, normal: 14.5, large: 17.6 };

/** What ui/public/look.js put on the page, and for the rest what the owner chose in the visual rounds. */
function first(): Look {
  const { dataset, style } = document.documentElement, { mode = "dark", motion = "normal", spacing = "wide" } = dataset as Partial<Look>;
  return { mode, motion, spacing, letter: parseFloat(style.getPropertyValue("--letter")) || LETTERS.small };
}

/** What the person chose, with the look on the root of the page, where tokens.css reads it. `chosen` is null until the
 * file was read, or could not be. `problem`: why the choices are not being kept (null: they are). Once, at the root. */
export function useSettings(): { look: Look; chosen: Settings | null; change: (changes: Settings) => void; problem: string | null } {
  const [start] = useState(first);
  const [{ chosen, problem }, setKept] = useState<{ chosen: Settings | null; problem: string | null }>({ chosen: null, problem: null });
  const [look, setLook] = useState(start);
  const send = useRef<(changes: Settings) => void>(() => {});
  useEffect(() => {
    send.current = keep(callBridge, (found, problem) => {
      const { mode = start.mode, motion = start.motion, letter = start.letter, spacing = start.spacing } = found;
      setKept({ chosen: found, problem });
      setLook((now) => (now.mode === mode && now.motion === motion && now.letter === letter && now.spacing === spacing ? now : { mode, motion, letter, spacing }));
    });
  }, [start]);
  useEffect(() => {
    const root = document.documentElement, { mode, motion, spacing } = look;
    Object.assign(root.dataset, { mode, motion, spacing });
    root.style.setProperty("--letter", `${look.letter}px`);
  }, [look]);
  return { look, chosen, change: useCallback((changes) => send.current(changes), []), problem };
}
