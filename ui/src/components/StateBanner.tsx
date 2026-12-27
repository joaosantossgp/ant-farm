import type { ReactNode } from "react";

import { Button } from "./Button";

import { Details } from "./Details";

/**
 * The state of a panel: loading, empty, warning or error. The sign goes with the color, so the color is never the only
 * cue. Several at once go in `Notices`.
 */

type Variant = "loading" | "empty" | "success" | "warning" | "error";

type Props = {
  variant: Variant;
  title?: string;
  message?: ReactNode;
  /** Only meaningful for `error`. */
  onRetry?: () => void;
  /** Optional control at the right of the title, before Retry. */
  action?: ReactNode;
  /** Technical text (a raw error message), shown behind a "Details" toggle. */
  details?: ReactNode;
  /** Optional slot below body. */
  children?: ReactNode;
  /** Visual size — default is `comfortable`. `dense` is for inline cells. */
  size?: "dense" | "comfortable";
};

/** A state color washed over the surface by the look's `--state-fill` (index.css): none in the dark looks. */
const tint = (color: string) => `color-mix(in srgb, ${color} var(--state-fill), var(--color-surface-2))`;

const VARIANTS: Record<
  Variant,
  { glyph: string; defaultTitle: string; color: string; border: string; bg: string; role: "status" | "alert" }
> = {
  loading: {
    glyph: "◌",
    defaultTitle: "Loading…",
    color: "var(--color-text-secondary)",
    border: "var(--color-border-subtle)",
    bg: "var(--color-surface-2)",
    role: "status",
  },
  empty: {
    glyph: "—",
    defaultTitle: "No data",
    color: "var(--color-text-secondary)",
    border: "var(--color-border-subtle)",
    bg: "var(--color-surface-2)",
    role: "status",
  },
  success: {
    glyph: "●",
    defaultTitle: "Complete",
    color: "var(--color-state-ok)",
    border: "var(--color-state-ok)",
    bg: tint("var(--color-state-ok)"),
    role: "status",
  },
  warning: {
    glyph: "▲",
    defaultTitle: "Warning",
    color: "var(--color-state-warn)",
    border: "var(--color-state-warn)",
    bg: tint("var(--color-state-warn)"),
    role: "status",
  },
  error: {
    glyph: "!",
    defaultTitle: "Error",
    color: "var(--color-state-err)",
    border: "var(--color-state-err)",
    bg: tint("var(--color-state-err)"),
    role: "alert",
  },
};

export function StateBanner({
  variant,
  title,
  message,
  onRetry,
  action,
  details,
  children,
  size = "comfortable",
}: Props) {
  const v = VARIANTS[variant];
  const shownTitle = title ?? v.defaultTitle;
  const pad = size === "dense" ? "12px 16px" : "16px 20px";

  return (
    <div
      role={v.role}
      aria-live={v.role === "status" ? "polite" : undefined}
      style={{
        background: v.bg,
        border: `1px solid ${v.border}`,
        borderRadius: "var(--radius-md)",
        padding: pad,
        display: "flex",
        flexDirection: "column",
        gap: 8,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span
          aria-hidden="true"
          className="font-mono"
          style={{
            color: v.color,
            fontSize: "var(--text-base)",
            width: 14,
            textAlign: "center",
          }}
        >
          {v.glyph}
        </span>
        <span
          style={{
            color: v.color,
            fontSize: "var(--text-sm)",
            fontWeight: 500,
          }}
        >
          {shownTitle}
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {action}
          {onRetry && variant === "error" ? <Button size="xs" onClick={onRetry}>Retry</Button> : null}
        </div>
      </div>
      {message ? (
        <p
          style={{
            color: "var(--color-text-secondary)",
            fontSize: "var(--text-sm)",
            margin: 0,
          }}
        >
          {message}
        </p>
      ) : null}
      {details ? <Details>{details}</Details> : null}
      {children}
    </div>
  );
}
