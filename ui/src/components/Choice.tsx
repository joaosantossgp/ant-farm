import type { ReactNode } from "react";

export type ChoiceOption<T extends string | number> = { value: T; label: ReactNode; title?: string; disabled?: boolean };

type Props<T extends string | number> = {
  /** Read to screen readers: what is being chosen. */
  label: string;
  /** null: none of them. */
  value: T | null;
  options: readonly ChoiceOption<T>[];
  onChange: (value: T) => void;
  /** Why the choice exists, when the options do not say it. */
  title?: string;
};

/** Picks one of a few, all in sight: a view, a period, a chart type. Wraps where the line is short; many options, or long ones, go in a `Select`. */
export function Choice<T extends string | number>({ label, value, options, onChange, title }: Props<T>) {
  return (
    <div role="group" aria-label={label} title={title} className="inline-flex max-w-full shrink-0 flex-wrap gap-1.5 font-sans text-sm">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          disabled={option.disabled}
          title={option.title}
          onClick={() => onChange(option.value)}
          className={`inline-flex h-[28px] cursor-pointer items-center gap-1 whitespace-nowrap border-b-2 px-2 transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${option.value === value ? "border-[var(--color-action-primary)] text-[var(--color-action-primary)]" : "border-transparent text-[var(--color-text-tertiary)] enabled:hover:text-[var(--color-text-primary)]"}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
