import { useEffect, useRef, useState, type ReactNode } from "react";

import { callWords } from "@/lib/day";

import { Key } from "./OutlineButton";
import { useFocusBack } from "./useFocusBack";

type Props = {
  open: boolean;
  /** The pointer over the pin opens it and away from it closes it; a click changes it. */
  onOpen: (open: boolean) => void;
  /** Opened by a key or by the list: the pointer that passes does not close it. */
  held?: boolean;
  /** How many things wait for the person, and whether more may, where nobody read it. */
  waits: number; unknown: boolean;
  /** The drawing of all the projects. It says its own size. */
  children: ReactNode;
};

/** The open map takes the keyboard, or the arrows and Enter go on in what is under it. Not from a field, when only the pointer passes over the pin. */
function Unfolded({ held, children }: { held: boolean; children: ReactNode }) {
  const [typing] = useState(() => !held && Boolean(document.activeElement?.matches("input, textarea"))), frame = useRef<HTMLElement>(null);
  useFocusBack(frame);
  return <section ref={typing ? undefined : frame} tabIndex={-1} aria-label="Mapa" className="overflow-hidden rounded-[0.8rem] border border-edge bg-ground shadow-panel outline-none!">{children}</section>;
}

/** All the projects, small: a pin that opens into the map. The frame only; the drawing belongs to the scene. */
export function SmallMap({ open, onOpen, held = false, waits, unknown, children }: Props) {
  const closing = useRef(0);
  useEffect(() => () => window.clearTimeout(closing.current), []);
  return (
    <div
      className="part relative shrink-0"
      onPointerEnter={(event) => { window.clearTimeout(closing.current); if (event.pointerType === "mouse") onOpen(true); }}
      onPointerLeave={(event) => { if (event.pointerType === "mouse" && !held) closing.current = window.setTimeout(() => onOpen(false), 180); }}
    >
      <button
        type="button" aria-expanded={open} aria-label={waits || unknown ? `Mapa, ${callWords(waits, unknown)}` : "Mapa"}
        onClick={(event) => { if (event.detail === 0 || !open || held) onOpen(!open); }} // the pointer that clicks has opened it already, unless it was held
        className="relative flex h-control items-center gap-[0.6em] rounded-control border border-edge bg-cave pl-[0.5rem] pr-[0.7rem] transition-colors hover:border-line aria-expanded:border-hot aria-expanded:text-hot"
      >
        <svg viewBox="0 0 42 27" width="42" height="27" fill="none" strokeWidth="1.1" aria-hidden="true">
          <path className="stroke-soft" opacity=".8" d="M1 9C6 4 11 5 15 8S25 13 31 8 38 5 41 6M1 15C7 10 11 11 15 13S26 19 32 14 39 11 41 12M1 21C8 17 13 18 18 20S29 25 34 21 39 18 41 18" />
          <ellipse className="fill-hot" cx="9" cy="16" rx="2.6" ry="2" /><ellipse className="fill-hot" cx="22" cy="8" rx="2" ry="1.5" /><ellipse className="fill-need" cx="32" cy="18" rx="3.2" ry="2.5" />
        </svg>
        <Key>M</Key>
        {waits || unknown ? <b className="absolute -right-[7px] -top-[8px] h-[1.5rem] min-w-[1.5rem] rounded-full bg-need px-[0.35rem] text-center text-note/[1.5rem] font-bold text-on-need">{waits || "?"}</b> : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-full z-20 origin-[calc(100%-40px)_0] pt-[8px] transition-[scale,opacity] duration-200 starting:scale-[0.14] starting:opacity-0">
          <Unfolded held={held}>{children}</Unfolded>
        </div>
      ) : null}
    </div>
  );
}
