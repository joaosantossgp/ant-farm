import { useId, useState, type ReactNode } from "react";

import { Button } from "./Button";
import { Icon } from "./Icon";

/** Technical text (an error's own message) kept behind a "Details" toggle, so it is never the main text of a state. */
export function Details({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div>
      <Button variant="ghost" size="xs" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        Details <Icon name={open ? "chevron-up" : "chevron-down"} size={12} />
      </Button>
      <div id={id} hidden={!open} className="mt-2 break-words text-xs text-[var(--color-text-secondary)]">
        {children}
      </div>
    </div>
  );
}
