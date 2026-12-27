import type { CSSProperties, ReactNode } from "react";

type PanelProps = {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  style?: CSSProperties;
  headingLevel?: 2 | 3 | 4;
  "aria-label"?: string;
};

/** A titled group of a page. It has no box: a line above it, drawn by `page-group` (index.css), and space. */
export function Panel({ title, subtitle, actions, children, footer, className = "", style, headingLevel = 2, "aria-label": ariaLabel }: PanelProps) {
  const Heading = `h${headingLevel}` as const;
  const column = style?.display === "flex" ? "flex min-h-0 flex-1 flex-col" : "";
  return (
    <article className={`page-group ${className}`} aria-label={!title ? ariaLabel : undefined} style={style}>
      {title || subtitle || actions ? (
        <header className="mb-2 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            {title ? <Heading className="text-base font-semibold text-[var(--color-text-primary)]">{title}</Heading> : null}
            {subtitle ? <p className="text-xs text-[var(--color-text-tertiary)]">{subtitle}</p> : null}
          </div>
          {actions ? <div className="shrink-0">{actions}</div> : null}
        </header>
      ) : null}
      <div className={`min-w-0 ${column}`}>{children}</div>
      {footer ? <footer className="pt-3 text-xs text-[var(--color-text-tertiary)]">{footer}</footer> : null}
    </article>
  );
}
