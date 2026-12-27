import type { ReactNode } from "react";

type Props<T extends string | number> = {
  /** Read to screen readers: what is being chosen. */
  label: string;
  value: T;
  /** `name`: the words of an option that shows only a sign. */
  options: readonly { value: T; label: ReactNode; name?: string }[];
  onChange: (value: T) => void;
};

/** Picks one of a few, all in sight, in one frame. */
export function Segments<T extends string | number>({ label, value, options, onChange }: Props<T>) {
  return (
    <div role="group" aria-label={label} className="flex shrink-0 overflow-hidden rounded-control border border-frame">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          aria-label={option.name}
          title={option.name}
          onClick={() => onChange(option.value)}
          className="grid h-segment place-items-center whitespace-nowrap px-[0.85rem] -outline-offset-2! not-first:border-l not-first:border-rule hover:bg-wash aria-pressed:bg-chosen aria-pressed:text-hot"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
