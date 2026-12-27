import type { ReactNode } from "react";

/** Every icon of the app, one family: outlines of 1.5 on a grid of 16, in the color of the text around them. */
const ICONS = {
  close: <path d="m4 4 8 8M12 4l-8 8" />,
  "chevron-down": <path d="m4 6 4 4 4-4" />,
  "chevron-up": <path d="m4 10 4-4 4 4" />,
  "chevron-right": <path d="m6 4 4 4-4 4" />,
  refresh: <><path d="M13.5 8a5.5 5.5 0 1 1-1.35-3.6" /><path d="M13.5 2.75V5.5h-2.75" /></>,
  open: <path d="M9 3h4v4M13 3 7.5 8.5M11 9.5V13H3V5h3.5" />,
  sliders: <><path d="M2.5 4.5h2.1M7.4 4.5h6.1M2.5 8h6.6M11.9 8h1.6M2.5 11.5h1.1M6.4 11.5h7.1" /><circle cx="6" cy="4.5" r="1.4" /><circle cx="10.5" cy="8" r="1.4" /><circle cx="5" cy="11.5" r="1.4" /></>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;

type Props = {
  name: IconName;
  /** px. 14 in a control, 12 beside small text. */
  size?: number;
  className?: string;
};

/** Never alone: it sits beside its words, or inside a control with an `aria-label`. */
export function Icon({ name, size = 14, className = "" }: Props) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}>
      {ICONS[name]}
    </svg>
  );
}
