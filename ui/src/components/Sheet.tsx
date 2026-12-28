import { createContext, useContext, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";

import { into, show, type Stack, type View } from "@/lib/sheet";

import { Icon, type IconName } from "./Icon";
import { Key } from "./OutlineButton";
import { useFocusKept, walkButtons } from "./useFocusBack";

/** The width of the sheet, in letters: the same for all that opens, and what `Home.tsx` tells the drawing. */
export const SHEET = 30;

type Place = {
  /** It is the one that shows. Under it, those it was opened from wait as they were, with what was typed in them. */
  on: boolean;
  /** It was opened from another one, and Esc goes back there. */
  deep: boolean;
  /** It takes the keyboard when it opens. What shows by itself does not. */
  takes: boolean;
  onBack: () => void; onClose: () => void;
};
/** Where a sheet is, told by `Home.tsx` to what is drawn in it. */
export const InSheet = createContext<Place>({ on: true, deep: false, takes: false, onBack: () => {}, onClose: () => {} });

type Props = {
  title: string;
  /** Its whole title, when it is another under the pointer. */
  under?: string;
  icon?: IconName; look?: string;
  /** A few quiet words beside the title. */
  beside?: string;
  /** Around it: only what waits or failed has another color. */
  edge?: string;
  /** Stays in sight over what scrolls, and under it. */
  top?: ReactNode; foot?: ReactNode;
  /** What takes the keyboard when it opens. Without it, what scrolls, for the arrows. */
  first?: RefObject<HTMLElement | null>;
  /** The arrows go from button to button. */
  walks?: boolean;
  /** How what scrolls is laid out. */
  inner?: string;
  /** What scrolls. */
  body?: RefObject<HTMLDivElement | null>;
  onKeyDown?: (event: KeyboardEvent) => void;
  children: ReactNode;
};

/** The one frame of all that a click opens: what it is, in one line, how to close it, and what it holds. As tall as that, up to the window. */
export function Sheet({ title, under = title, icon, look = "text-soft", beside, edge = "border-frame", top, foot, first, walks = false, inner = "p-panel", body, onKeyDown, children }: Props) {
  const { on, deep, takes, onBack, onClose } = useContext(InSheet), own = useRef<HTMLElement>(null), self = useRef<HTMLDivElement>(null), scrolls = body ?? self;
  useLayoutEffect(() => { if (takes) (first?.current ?? scrolls.current)?.focus({ preventScroll: true }); }, []); // eslint-disable-line -- once: when it opens
  useFocusKept(own, () => scrolls.current);
  const quiet = "flex h-[max(24px,2.4rem)] shrink-0 items-center gap-[0.45rem] rounded-control px-[0.4rem] text-soft hover:text-line";
  return (
    <section
      ref={own} hidden={!on} aria-label={title} onKeyDown={(event) => { onKeyDown?.(event); if (walks && !event.defaultPrevented) walkButtons(event, own.current!); }}
      className={`part pointer-events-auto flex min-h-0 flex-col overflow-hidden rounded-panel border bg-cave shadow-panel outline-none! ${edge}`}
    >
      <header className="flex h-[max(38px,3.3rem)] shrink-0 items-center gap-[0.6rem] border-b border-rule pl-panel pr-[0.7rem]">
        {deep ? <button type="button" data-close="" aria-label="Voltar" title="Voltar" onClick={onBack} className={`-ml-[0.5rem] ${quiet}`}><Icon name="arrow-left" /><Key>Esc</Key></button> : null}
        {icon ? <Icon name={icon} className={`shrink-0 ${look}`} /> : null}
        <h2 className={`truncate text-name font-semibold ${beside ? "max-w-[70%] shrink-0" : "min-w-0"}`} title={under}>{title}</h2>
        <small className="min-w-0 flex-1 truncate text-note text-soft" title={beside}>{beside}</small>
        <button type="button" data-close="" aria-label="Fechar" title="Fechar" onClick={onClose} className={quiet}>{deep ? null : <Key>Esc</Key>}<Icon name="x" /></button>
      </header>
      {top}
      <div ref={scrolls} data-body="" tabIndex={-1} className={`outline-none! scroll-thin min-h-0 overflow-y-auto ${inner}`}>{children}</div>
      {foot}
    </section>
  );
}

/** What the sheet holds, and where the keyboard goes when it opens, goes back and closes. `stack` null: nothing was opened or closed here yet, so what
 * waits for the person may show by itself. */
export function useSheets(holder: RefObject<HTMLElement | null>) {
  const [kept, setStack] = useState<Stack | null>(null), stack = kept ?? [], openers = useRef<(Element | null)[]>([]), before = useRef(0);
  const put = (to: Stack | null) => { // what opened the first one is where the keyboard ends, also after others took its place
    if (!holder.current?.contains(document.activeElement)) openers.current = [document.activeElement];
    setStack(to);
  };
  useLayoutEffect(() => {
    const opener = openers.current[stack.length];
    if (stack.length < before.current && document.activeElement === document.body && opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    before.current = stack.length;
  });
  useFocusKept(holder, () => holder.current?.querySelector<HTMLElement>("section:not([hidden]) > [data-body]") ?? null);
  return {
    stack: kept, put,
    show: (view: View) => put(show(stack, view)),
    into: (view: View) => { openers.current[stack.length] = document.activeElement; setStack(into(stack, view)); },
    back: () => setStack(stack.slice(0, -1)),
    close: () => setStack([]),
  };
}
