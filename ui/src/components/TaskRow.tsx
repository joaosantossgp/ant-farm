import type { ReactNode } from "react";

type Props = {
  issue: number;
  title: ReactNode;
  /** Before the number: the place in a queue. */
  lead?: ReactNode;
  /** The quiet line below the title. */
  children?: ReactNode;
  open: boolean;
  onOpen: (issue: number) => void;
};

/** One task of a list. The whole row is the button that opens its steps. */
export function TaskRow({ issue, title, lead, children, open, onOpen }: Props) {
  return (
    <button
      type="button"
      aria-pressed={open}
      onClick={() => onOpen(issue)}
      className={`flex w-full cursor-pointer items-baseline gap-2 border-b border-[var(--color-border-subtle)] px-2 py-1.5 text-left -outline-offset-1! hover:bg-[var(--color-surface-3)] ${open ? "bg-[var(--color-surface-3)] shadow-[inset_2px_0_0_var(--color-action-primary)]" : ""}`}
    >
      {lead}
      <span className="w-11 shrink-0 font-mono text-[var(--color-text-tertiary)]">#{issue}</span>
      <span className="min-w-0 flex-1 wrap-anywhere">
        <span className="block">{title}</span>
        {children ? <span className="block text-xs text-[var(--color-text-tertiary)]">{children}</span> : null}
      </span>
    </button>
  );
}
