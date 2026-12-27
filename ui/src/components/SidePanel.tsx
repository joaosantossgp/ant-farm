import { useEffect, useRef, type ReactNode } from "react";

import { Icon } from "./Icon";
import { IconButton } from "./IconButton";

/** Holds a list and the panel at its right; below 1024 px the panel goes under the list. Each scrolls by itself. */
export const BESIDE = "flex flex-1 flex-col gap-4 lg:min-h-0 lg:flex-row lg:gap-6";

type Props = {
  /** For screen readers: what it is the detail of. */
  label: string;
  title: ReactNode;
  /** One quiet line above the title: the kind of thing. */
  kicker?: ReactNode;
  /** Below the title: what else says which one it is. */
  about?: ReactNode;
  /** Before the title, as a portrait. */
  lead?: ReactNode;
  /** Beside the close button. */
  actions?: ReactNode;
  onClose: () => void;
  /** Opened from the keyboard: the panel takes the focus, so the same key cannot press what is inside. */
  takeFocus?: boolean;
  className?: string;
  children: ReactNode;
};

/** The detail of what is open in the list beside it, a sibling in a `BESIDE` holder. Its button or Esc closes it and gives the focus back to the row. */
export function SidePanel({ label, title, kicker, about, lead, actions, onClose, takeFocus = false, className = "", children }: Props) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (takeFocus) ref.current?.focus({ preventScroll: true });
  }, [label, takeFocus]);

  const close = () => {
    const panel = ref.current;
    const active = document.activeElement;
    const pressed = [...(panel?.parentElement?.querySelectorAll<HTMLElement>('[aria-pressed="true"]') ?? [])].find((row) => !panel?.contains(row));
    onClose();
    // Not taken from a field being typed in.
    if (!active || active === document.body || panel?.contains(active)) pressed?.focus({ preventScroll: true });
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault(); // Esc also empties a search field: this one only closes the panel.
      close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <aside ref={ref} tabIndex={-1} aria-label={label} className={`flex min-h-0 w-full shrink-0 flex-col gap-4 overflow-hidden border-t border-[var(--color-border-default)] pt-4 outline-none! max-lg:max-h-[50vh] lg:w-[400px] lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0 ${className}`}>
      <header className="flex items-start gap-3">
        {lead}
        <div className="min-w-0 flex-1 text-xs text-[var(--color-text-tertiary)]">
          {kicker ? <p>{kicker}</p> : null}
          <h2 className="text-base font-semibold text-[var(--color-text-primary)]">{title}</h2>
          {about}
        </div>
        {actions}
        <IconButton type="button" onClick={close} aria-label="Close detail" title="Close (Esc)"><Icon name="close" /></IconButton>
      </header>
      {children}
    </aside>
  );
}
