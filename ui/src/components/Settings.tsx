import { useEffect, useRef, type ReactNode } from "react";

import { LETTERS, type Look } from "@/lib/look";

import { Icon } from "./Icon";
import { Segments } from "./Segments";
import { useFocusBack } from "./useFocusBack";

export function Setting({ name, children }: { name: string; children: ReactNode }) {
  return <div className="flex min-h-setting flex-wrap items-center justify-between gap-x-[0.8rem] gap-y-[0.3rem]"><span aria-hidden="true" className="max-w-full truncate" title={name}>{name}</span>{children}</div>;
}

type Props = {
  look: Look;
  onChange: (changes: Partial<Look>) => void;
  onClose: () => void;
  /** Why the choices are not being kept for the next opening. */
  problem?: string | null;
  /** More choices, of the project the person is in. */
  children?: ReactNode;
};

/** How the person likes the page: each choice holds at once. It opens under the gear, in the holder around it; Esc or a click outside closes it. */
export function Settings({ look, onChange, onClose, problem = null, children }: Props) {
  const ref = useRef<HTMLElement>(null);
  useFocusBack(ref);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      const on = event.target instanceof Element ? event.target : null;
      if (!ref.current?.contains(on) && !on?.closest('[aria-expanded="true"]')) onClose(); // the button that opened it closes it by itself
    };
    window.addEventListener("pointerdown", outside, true);
    return () => window.removeEventListener("pointerdown", outside, true);
  });
  return (
    <section
      ref={ref} tabIndex={-1} aria-label="Do seu jeito"
      onKeyDown={(event) => { if (event.key !== "Escape") return; event.preventDefault(); event.stopPropagation(); onClose(); }}
      className="part absolute right-screen top-[calc(22px+var(--spacing-control))] z-20 max-h-[calc(100%-36px-var(--spacing-control))] w-[31rem] max-w-[calc(100%-36px)] overflow-y-auto rounded-panel border border-frame bg-cave p-panel shadow-panel outline-none! transition-[opacity,translate] starting:translate-y-[8px] starting:opacity-0"
    >
      <h2 className="mb-[0.45rem] text-name font-semibold">Do seu jeito</h2>
      <Setting name="Modo"><Segments label="Modo" value={look.mode} onChange={(mode) => onChange({ mode })} options={[{ value: "dark", label: "Escuro" }, { value: "light", label: "Claro" }]} /></Setting>
      <Setting name="Movimento"><Segments label="Movimento" value={look.motion} onChange={(motion) => onChange({ motion })} options={[{ value: "normal", label: "Normal" }, { value: "little", label: "Pouco" }]} /></Setting>
      <Setting name="Letra"><Segments label="Letra" value={look.letter} onChange={(letter) => onChange({ letter })} options={[{ value: LETTERS.small, label: "Menor" }, { value: LETTERS.normal, label: "Normal" }, { value: LETTERS.large, label: "Maior" }]} /></Setting>
      <Setting name="Espaço"><Segments label="Espaço" value={look.spacing} onChange={(spacing) => onChange({ spacing })} options={[{ value: "tight", label: "Junto" }, { value: "normal", label: "Normal" }, { value: "wide", label: "Folgado" }]} /></Setting>
      {children}
      {problem ? (
        <div role="alert" className="mt-[0.45rem] border-t border-rule pt-[0.6rem]">
          <p className="flex items-center gap-[0.5rem] font-semibold text-bad"><Icon name="alert" />Suas escolhas não estão sendo guardadas</p>
          <p className="mt-[0.2rem]">{problem.includes("was left as it is") /* `read` in ant_farm/kept.py */ ? "Corrija ou apague o arquivo settings.local.json, que fica ao lado da configuração." : "Elas valem até fechar o app. A próxima escolha tenta guardar todas."}</p>
          <p className="mt-[0.2rem] select-text text-note break-words text-soft">{problem}</p>
        </div>
      ) : null}
    </section>
  );
}
