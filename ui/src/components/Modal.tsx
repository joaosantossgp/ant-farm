import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";

type Props = {
  label: string;
  className?: string;
  onClose: () => void;
  /** Any key but Esc. */
  onKey?: (event: KeyboardEvent) => void;
  children: ReactNode;
};

/** Over the whole window: what is behind cannot be reached, Esc closes, and the browser gives the focus back. What has
 * `data-first` takes the focus when it opens. */
export function Modal({ label, className = "", onClose, onKey, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    dialog?.querySelector<HTMLElement>("[data-first]")?.focus();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onKeyDown={(event) => {
        event.stopPropagation(); // the keys of the page are not for now
        if (event.key !== "Escape") return onKey?.(event);
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => { if (event.target === ref.current) onClose(); }}
      className={`part h-full max-h-none w-full max-w-none backdrop:bg-transparent ${className}`}
    >
      {children}
    </dialog>
  );
}
