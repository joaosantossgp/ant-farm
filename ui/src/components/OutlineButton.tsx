import type { ButtonHTMLAttributes, ReactNode } from "react";

import { Icon, type IconName } from "./Icon";

/** The key that does the same. */
export function Key({ children }: { children: ReactNode }) {
  return <kbd className="inline-grid h-[1.6em] min-w-[1.55em] place-items-center rounded-[0.35em] border border-b-2 border-frame px-[0.35em] font-sans text-[0.92em]/none font-semibold text-line">{children}</kbd>;
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: IconName;
  /** The key that does the same, shown after the words. */
  hotkey?: string;
};

/** The button of the new look: a thin outline over the soil. Without words it is a square with its sign, and needs an
 * `aria-label`. One that opened something (`aria-expanded`) or is on (`aria-pressed`) is lit. */
export function OutlineButton({ icon, hotkey, className = "", children, ...rest }: Props) {
  return (
    <button
      type="button"
      className={`flex h-control min-w-control shrink-0 items-center justify-center gap-[0.6em] whitespace-nowrap rounded-control border border-edge bg-cave transition-colors hover:border-line hover:bg-[color-mix(in_srgb,var(--color-line)_9%,var(--color-cave))] aria-expanded:border-hot aria-expanded:text-hot aria-pressed:border-hot aria-pressed:text-hot ${children || hotkey ? "px-control-side" : ""} ${className}`}
      {...rest}
    >
      {icon ? <Icon name={icon} /> : null}
      {children}
      {hotkey ? <Key>{hotkey}</Key> : null}
    </button>
  );
}

/** Several buttons in one frame: the bar of a nest, the zoom of the land. */
export function Bar({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) {
  return <div role="group" aria-label={label} className={`part flex overflow-hidden rounded-control border border-edge bg-cave ${className}`}>{children}</div>;
}

/** One of a `Bar`. */
export function BarButton({ icon, hotkey, children, ...rest }: Omit<Props, "className">) {
  return (
    <button type="button" className="flex h-[max(32px,2.9rem)] min-w-[2.8rem] items-center justify-center gap-[0.55em] whitespace-nowrap px-control-side -outline-offset-2! not-first:border-l not-first:border-rule hover:bg-wash aria-expanded:text-hot aria-pressed:text-hot" {...rest}>
      {icon ? <Icon name={icon} /> : null}
      {children}
      {hotkey ? <Key>{hotkey}</Key> : null}
    </button>
  );
}
