import { forwardRef } from "react";
import type { SelectHTMLAttributes } from "react";

import { FIELD, FIELD_SIZE, type FieldSize } from "./field";

type Props = Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> & {
  size?: FieldSize;
  mono?: boolean;
  /** Full width by default; opt out via `block={false}`. */
  block?: boolean;
};

/** The browser's own list, for its keyboard and its reach, with the app's field around it and a thin arrow (index.css). */
export const Select = forwardRef<HTMLSelectElement, Props>(function Select({ size = "sm", mono = false, block = true, className = "", children, ...rest }, ref) {
  return (
    <select
      ref={ref}
      className={`field-arrow cursor-pointer ${FIELD} ${FIELD_SIZE[size]} ${mono ? "font-mono" : "font-sans"} ${block ? "w-full" : "max-w-full"} ${className}`}
      {...rest}
    >
      {children}
    </select>
  );
});
