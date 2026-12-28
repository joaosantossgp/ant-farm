import type { ReactNode } from "react";

/** The icons of the new look: Nodo Icons, line style, on a grid of 24, only the ones in use. License (MIT): ui/public/fonts/LICENSES.md. */
const NODO = {
  alert: <><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5" /><circle cx="12" cy="16.25" r=".75" /></>,
  ant: <><circle cx="5" cy="10.5" r="2.25" /><path d="M12.25 12.25A2.25 1.75 0 0 1 10 14a2.25 1.75 0 0 1-2.25-1.75A2.25 1.75 0 0 1 10 10.5a2.25 1.75 0 0 1 2.25 1.75m9 .25a4.5 3.25 0 0 1-4.5 3.25 4.5 3.25 0 0 1-4.5-3.25 4.5 3.25 0 0 1 4.5-3.25 4.5 3.25 0 0 1 4.5 3.25m-17-4.1C4 6.5 5 5 7 4.5m2 9.4-2.25 4.6M10.5 14l1 4.5m0-5 3 4.5" /></>,
  "arrow-left": <path d="M20 12H4M10 6l-6 6 6 6" />,
  "arrow-right": <path d="M4 12h16M14 6l6 6-6 6" />,
  bell: <path d="M6.5 9.5a5.5 5.5 0 0 1 11 0v4.75L19.25 17H4.75l1.75-2.75Zm3.5 10a2 2 0 0 0 4 0" />,
  caret: <path d="m6 9 6 6 6-6" />,
  check: <path d="m4.5 12.5 5 5L19.5 7" />,
  coins: <><circle cx="14.5" cy="14.5" r="6.5" /><path d="M14.5 12v5M5.5 14.62a6.5 6.5 0 0 1-2.34-6.55 6.5 6.5 0 0 1 4.91-4.91 6.5 6.5 0 0 1 6.55 2.34" /></>,
  flask: <><path d="M9.5 3.5h5v5.25l4.9 8.85a2 2 0 0 1-1.75 2.9H6.35a2 2 0 0 1-1.75-2.9l4.9-8.85ZM8 3.5h8M6.6 14h10.8" /><circle cx="12.5" cy="17.25" r=".75" /></>,
  gear: <><path d="m10.48 5.42.27-2.33h2.5l.27 2.33 2.06.86 1.84-1.47 1.77 1.77-1.47 1.84.86 2.06 2.33.27v2.5l-2.33.27-.86 2.06 1.47 1.84-1.77 1.77-1.84-1.47-2.06.86-.27 2.33h-2.5l-.27-2.33-2.06-.86-1.84 1.47-1.77-1.77 1.47-1.84-.86-2.06-2.33-.27v-2.5l2.33-.27.86-2.06-1.47-1.84 1.77-1.77 1.84 1.47Z" /><circle cx="12" cy="12" r="3" /></>,
  grid: <><rect width="7.25" height="7.25" x="3" y="3" rx="2" /><rect width="7.25" height="7.25" x="13.75" y="3" rx="2" /><rect width="7.25" height="7.25" x="3" y="13.75" rx="2" /><rect width="7.25" height="7.25" x="13.75" y="13.75" rx="2" /></>,
  history: <path d="M3.78 9.01a8.75 8.75 0 0 1 9.74-5.63A8.75 8.75 0 0 1 20.75 12a8.75 8.75 0 0 1-7.23 8.62 8.75 8.75 0 0 1-9.74-5.63M2.83 6.97l.95 2.04 2.04-.95M12 7.5V12l3.02 1.76" />,
  leaf: <path d="M5.5 18.5C5 10.5 10 5 19 4.5c.5 9-5 14.5-13.5 14M3.5 20.5l10-10" />,
  list: <><circle cx="5" cy="6" r=".75" /><circle cx="5" cy="12" r=".75" /><circle cx="5" cy="18" r=".75" /><path d="M9 6h11M9 12h11M9 18h11" /></>,
  minus: <path d="M5 12h14" />,
  nest: <path d="M3.25 12.5h17.5c-.5 4.75-4 8-8.75 8s-8.25-3.25-8.75-8m3 0c0-3 1-5.5 2.25-5.5s2.25 2.5 2.25 5.5m2.5 0c0-3 1-5.5 2.25-5.5s2.25 2.5 2.25 5.5M4.4 16.25h15.2" />,
  plus: <path d="M12 5v14M5 12h14" />,
  rows: <><rect width="18" height="7.25" x="3" y="3" rx="2.5" /><rect width="18" height="7.25" x="3" y="13.75" rx="2.5" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m16.2 16.2 4.3 4.3" /></>,
  shield: <path d="m12 2.75 7.5 2.75V11c0 4.75-3.1 8.5-7.5 10.25C7.6 19.5 4.5 15.75 4.5 11V5.5ZM8.75 12 11 14.25l4.25-4.5" />,
  star: <path fill="currentColor" d="m12 3.35 2.7 5.53 6.1.86-4.43 4.28 1.07 6.06L12 17.2l-5.44 2.88 1.07-6.06L3.2 9.74l6.1-.86Z" />,
  thought: <><path d="M9.17 13.72a3.75 3.75 0 0 1-4.08-.83 3.75 3.75 0 0 1-.8-4.09 3.75 3.75 0 0 1 3.47-2.3 3.75 3.75 0 0 1 2.56-3.31 3.75 3.75 0 0 1 4.03 1.12 3.5 3.5 0 0 1 4.21.31 3.5 3.5 0 0 1 .85 4.13 3.5 3.5 0 0 1 .69 4.78 3.5 3.5 0 0 1-4.75.91 3.75 3.75 0 0 1-3.28 1.29 3.75 3.75 0 0 1-2.9-2.01" /><circle cx="6.25" cy="18" r="1.5" /><circle cx="3.75" cy="20.5" r=".75" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20.5C2.5 17.2 5.4 15 9 15s6.5 2.2 6.5 5.5Zm13-16a3.5 3.5 0 0 1 0 7m2.5 3.7c2 .7 3.5 2.6 3.5 5.3" /></>,
  wrench: <path d="M17.25 4.28a4.75 4.75 45 0 0-5.25 1 4.75 4.75 45 0 0-1 5.25l-6.42 6.42q-1.24 1.24 0 2.47 1.23 1.24 2.47 0L13.47 13a4.75 4.75 45 0 0 5.25-1 4.75 4.75 45 0 0 1-5.25l-2.77 2.78-2.48-2.48Z" />,
  x: <path d="m6 6 12 12M18 6 6 18" />,
} satisfies Record<string, ReactNode>;

/** Of the screen of today (`Desk`), on a grid of 16. They go away with it. */
const DESK = {
  close: <path d="m4 4 8 8M12 4l-8 8" />,
  "chevron-down": <path d="m4 6 4 4 4-4" />,
  "chevron-up": <path d="m4 10 4-4 4 4" />,
  "chevron-right": <path d="m6 4 4 4-4 4" />,
  refresh: <><path d="M13.5 8a5.5 5.5 0 1 1-1.35-3.6" /><path d="M13.5 2.75V5.5h-2.75" /></>,
  open: <path d="M9 3h4v4M13 3 7.5 8.5M11 9.5V13H3V5h3.5" />,
  sliders: <><path d="M2.5 4.5h2.1M7.4 4.5h6.1M2.5 8h6.6M11.9 8h1.6M2.5 11.5h1.1M6.4 11.5h7.1" /><circle cx="6" cy="4.5" r="1.4" /><circle cx="10.5" cy="8" r="1.4" /><circle cx="5" cy="11.5" r="1.4" /></>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof NODO | keyof typeof DESK;

type Props = {
  name: IconName;
  /** Without it, a little larger than the letter beside it; the ones of `Desk`, 14 px. */
  size?: number;
  className?: string;
};

/** Never alone: it sits beside its words, or inside a control with an `aria-label`. */
export function Icon({ name, size, className = "" }: Props) {
  const desk = name in DESK, side = size ?? (desk ? 14 : "1.3em");
  return (
    <svg width={side} height={side} viewBox={desk ? "0 0 16 16" : "0 0 24 24"} fill="none" stroke="currentColor" strokeWidth={desk ? 1.5 : 1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}>
      {{ ...NODO, ...DESK }[name]}
    </svg>
  );
}
