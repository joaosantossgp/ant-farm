import type { ReactNode } from "react";

import { LETTERS, type Look } from "@/lib/look";

import { Icon } from "./Icon";
import { Segments } from "./Segments";
import { Sheet } from "./Sheet";

export function Setting({ name, children }: { name: string; children: ReactNode }) {
  return <div className="flex min-h-setting flex-wrap items-center justify-between gap-x-[0.8rem] gap-y-[0.3rem]"><span aria-hidden="true" className="max-w-full truncate" title={name}>{name}</span>{children}</div>;
}

type Props = {
  look: Look;
  onChange: (changes: Partial<Look>) => void;
  /** Why the choices are not being kept for the next opening. */
  problem?: string | null;
  /** More choices, of the project the person is in. */
  children?: ReactNode;
};

/** How the person likes the page: each choice holds at once. */
export function Settings({ look, onChange, problem = null, children }: Props) {
  return (
    <Sheet title="Do seu jeito" icon="gear">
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
    </Sheet>
  );
}
