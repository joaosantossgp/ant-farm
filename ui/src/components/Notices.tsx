import { useId, useState, type ReactNode } from "react";

import { Button } from "./Button";

import { StateBanner } from "./StateBanner";

export type NoticeItem = {
  key: string;
  variant: "error" | "warning" | "success" | "info";
  title?: string;
  message: ReactNode;
  /** The raw reason, behind "Details". */
  details?: ReactNode;
  action?: ReactNode;
  onRetry?: () => void;
  /** How it looks with no other beside it, when that is not a dense `StateBanner`. */
  alone?: ReactNode;
};

/** Worst first. The word goes with the sign and the color: none of them is the only cue. */
const KINDS = {
  error: { sign: "!", word: "Error", color: "var(--color-state-err)" },
  warning: { sign: "▲", word: "Warning", color: "var(--color-state-warn)" },
  success: { sign: "●", word: "Done", color: "var(--color-state-ok)" },
  info: { sign: "–", word: "Note", color: "var(--color-text-secondary)" },
} as const;
const RANK = Object.keys(KINDS) as NoticeItem["variant"][];

function Line({ item }: { item: NoticeItem }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const kind = KINDS[item.variant];
  return (
    <div role={item.variant === "error" ? "alert" : "status"} className="flex items-baseline gap-x-2 text-sm">
      <span className="flex w-22 shrink-0 gap-x-2 font-medium" style={{ color: kind.color }}>
        <span aria-hidden="true" className="w-3.5 text-center font-mono">{kind.sign}</span>{kind.word}
      </span>
      <div className="min-w-0 flex-1 text-[var(--color-text-secondary)]">
        {item.title ? <span className="font-medium text-[var(--color-text-primary)]">{item.title}. </span> : null}{item.message}
        {item.details ? (
          <>
            {" "}<Button variant="link" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>Details</Button>
            <div id={id} hidden={!open} className="mt-1 break-words text-xs">{item.details}</div>
          </>
        ) : null}
      </div>
      {item.action || item.onRetry ? (
        <div className="flex shrink-0 items-center gap-2">
          {item.action}
          {item.onRetry ? <Button size="xs" onClick={item.onRetry}>Retry</Button> : null}
        </div>
      ) : null}
    </div>
  );
}

function Alone({ item: { variant, title, alone, message, details, action, onRetry } }: { item: NoticeItem }) {
  if (alone) return alone;
  const note = variant === "info";
  return <StateBanner size="dense" variant={note ? "warning" : variant} title={title ?? (note ? "Note" : undefined)} message={message} details={details} action={action} onRetry={onRetry} />;
}

/** The notices of a screen or a panel: one is a box of its own, several share one box, a line each, the worst first. */
export function Notices({ items, className }: { items: NoticeItem[]; className?: string }) {
  if (!items.length) return null;
  if (items.length === 1) return <div className={className}><Alone item={items[0]} /></div>;
  const sorted = [...items].sort((a, b) => RANK.indexOf(a.variant) - RANK.indexOf(b.variant));
  const worst = sorted[0].variant;
  return (
    <div
      className={`shrink-0 space-y-1.5 rounded-md border px-3 py-2 ${className ?? ""}`}
      style={{
        borderColor: worst === "info" ? "var(--color-border-default)" : KINDS[worst].color,
        background: worst === "info" ? "var(--color-surface-2)" : `color-mix(in srgb, ${KINDS[worst].color} var(--state-fill), var(--color-surface-2))`,
      }}
    >
      {sorted.map((item) => <Line key={item.key} item={item} />)}
    </div>
  );
}
