import { forwardRef } from "react";
import type { ButtonHTMLAttributes } from "react";

import { Icon, type IconName } from "./Icon";

const LOOK = {
  primary: "border-[var(--color-action-primary)] bg-[var(--color-action-primary)] text-[var(--color-text-inverse)]",
  secondary: "border-[var(--color-border-default)] bg-transparent text-[var(--color-text-primary)]",
  ghost: "border-transparent bg-transparent text-[var(--color-text-secondary)]",
  danger: "border-[var(--color-state-err)] bg-[var(--color-state-err)] text-[var(--color-text-inverse)]",
};

// 28 px by hand: the root font is 13 px, so `h-7` is not 28.
const SIZE = {
  xs: "h-[22px] px-2 text-sm",
  sm: "h-[28px] px-3 text-sm",
  md: "h-8 px-4 text-base",
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Before the words. */
  icon?: IconName;
  /** `link` reads as text inside a line or a row: it takes the size of the text around it, and ignores `size`. */
  variant?: keyof typeof LOOK | "link";
  size?: keyof typeof SIZE;
  loading?: boolean;
};

/** Sends the form around it only with `type="submit"`; the browser's own default would, unasked. */
export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { type = "button", variant = "secondary", size = "sm", loading = false, disabled, icon, className = "", children, ...rest },
  ref,
) {
  const look = variant === "link"
    ? "rounded-sm text-[var(--color-text-secondary)] underline decoration-[var(--color-text-tertiary)] underline-offset-[3px] transition-colors enabled:hover:text-[var(--color-text-primary)] enabled:hover:decoration-current"
    : `justify-center rounded-md border font-sans font-medium ${LOOK[variant]} ${SIZE[size]}`;
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 ${look} ${className}`}
      {...rest}
    >
      {loading ? (
        <span aria-hidden="true" className="font-mono text-xs">
          ●●●
        </span>
      ) : icon ? <Icon name={icon} size={size === "xs" ? 12 : 14} /> : null}
      {children}
    </button>
  );
});
