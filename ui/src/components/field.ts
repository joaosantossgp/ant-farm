/** The line under a field. An invalid one says so with `aria-invalid`.
 * In use, the line turns orange and twice as thick: the color alone is too close to the grey. */
export const FIELD =
  "border-b border-[var(--color-border-strong)] bg-transparent text-[var(--color-text-primary)] outline-hidden! transition-colors focus-within:border-[var(--color-action-primary)] focus-within:shadow-[0_1px_0_var(--color-action-primary)] aria-invalid:border-[var(--color-state-err)] disabled:cursor-not-allowed disabled:opacity-50";

// By hand, as in Button: the root font is 13 px, so `h-7` is not 28.
export const FIELD_SIZE = {
  xs: "h-[22px] px-1.5 text-xs",
  sm: "h-[28px] px-2 text-sm",
  md: "h-8 px-2.5 text-base",
};
export type FieldSize = keyof typeof FIELD_SIZE;
