import { forwardRef } from "react";
import type { ButtonHTMLAttributes } from "react";

const SIZE = { xs: "h-5 w-5 text-xs", sm: "h-6 w-6 text-sm", md: "h-[28px] w-[28px] text-base" };

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  size?: keyof typeof SIZE;
  /** Required: screen-reader-visible label for the icon-only control. */
  "aria-label": string;
};

export const IconButton = forwardRef<HTMLButtonElement, Props>(function IconButton({ type = "button", size = "sm", className = "", children, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center rounded-sm text-[var(--color-text-secondary)] transition-colors enabled:hover:bg-[var(--color-surface-3)] enabled:hover:text-[var(--color-text-primary)] disabled:cursor-not-allowed disabled:opacity-50 ${SIZE[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
});
