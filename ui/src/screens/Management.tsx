import { useEffect, useRef, useState, type CSSProperties } from "react";

import { Icon } from "@/components/Icon";
import { Key } from "@/components/OutlineButton";
import { useFocusBack, useFocusKept } from "@/components/useFocusBack";
import { callBridge, type Land, type Management as Answer } from "@/lib/bridge";
import { gapsOf, linesOf, type Day, type Line, type Part } from "@/lib/management";
import { agoOf } from "@/lib/projects";

/** One thin bar for each day, with its figure under it. One that was not read is a broken outline with "?". The details say the same in words. */
function Days({ days }: { days: Day[] }) {
  const most = Math.max(1, ...days.map(({ count }) => count ?? 0));
  return (
    <span aria-hidden="true" className="mt-[0.3rem] flex justify-between">
      {days.map(({ day, count }) => (
        <span key={day} title={`${day}: ${count ?? "não lido"}`} className="grid w-[1.8rem] justify-items-center text-note text-soft tabular-nums">
          <span className="flex h-[2.2rem] items-end">{count === null ? <i className="h-full w-[0.6rem] border border-dashed border-edge" /> : <i className="min-h-px w-[0.6rem] bg-line" style={{ height: `${(count / most) * 100}%` }} />}</span>
          {count ?? "?"}
        </span>
      ))}
    </span>
  );
}

const SHADES = ["bg-line", "bg-faint", "bg-frame", "bg-rule"];
function Parts({ parts }: { parts: Part[] }) {
  return (
    <>
      <span aria-hidden="true" className="flex h-[10px] gap-[2px] overflow-hidden rounded-full border border-edge">{parts.map(({ share }, place) => <i key={place}className={SHADES[place]} style={{ flex: `${share} 0 0` }} />)}</span>
      <span className="mt-[0.3rem] flex flex-wrap gap-x-[1.2rem]">
        {parts.map(({ name, says }, place) => <span key={place}className="flex items-center gap-[0.45rem]"><i aria-hidden="true" className={`h-[0.8rem] w-[0.8rem] rounded-full border border-edge ${SHADES[place]}`} />{name}, <span className="text-soft">{says}</span></span>)}
      </span>
    </>
  );
}

function Row({ line: { name, says, note, known, details, days, parts }, open, onOpen }: { line: Line; open: boolean; onOpen: () => void }) {
  return (
    <div className="border-t border-rule">
      <button type="button" aria-expanded={open} onClick={onOpen} className="grid w-full grid-cols-[13rem_minmax(0,1fr)_auto] gap-x-[0.8rem] py-[calc(0.3rem+0.25rem*var(--air))] text-left -outline-offset-2! hover:bg-wash">
        <span className="text-soft">{name}</span>
        <span className="min-w-0">
          {says ? <span className={`block ${known ? "font-semibold" : "text-soft"}`}>{says}</span> : null}
          {note ? <span className="block text-note text-soft">{note}</span> : null}
          {days ? <Days days={days} /> : null}
          {parts ? <Parts parts={parts} /> : null}
        </span>
        <Icon name="caret" className={`text-soft ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? <ul className="select-text pb-[0.6rem] pl-[13.8rem] text-note text-soft">{details.map((detail, place) => <li key={place}>{detail}</li>)}</ul> : null}
    </div>
  );
}

type SheetProps = { land: Land; now: Date; style?: CSSProperties; onClose: () => void };
type FiguresProps = SheetProps & {
  /** The last one that came. null: none yet. */
  heard: Answer | null;
  reading: boolean;
  /** Why the last reading did not come. */
  failed: string | null;
  onAgain: () => void;
};
/** The panel as it is drawn, over the nest, where the list of all the tasks opens too. Esc is in `Home.tsx`. */
export function Figures({ land, now, style, onClose, heard, reading, failed, onAgain }: FiguresProps) {
  const ref = useRef<HTMLElement>(null), [open, setOpen] = useState<string | null>(null), gaps = heard ? gapsOf(heard) : [];
  useFocusBack(ref);
  useFocusKept(ref);
  return (
    <section ref={ref} tabIndex={-1} aria-label={`Gestão de ${land.name}`} style={style} className="part scroll-thin absolute left-screen top-[calc(22px+var(--spacing-control))] z-10 max-h-[calc(100%-22px-var(--spacing-control)-8px-max(34px,2.9rem)-12px)] overflow-y-auto rounded-panel border border-frame bg-cave p-panel shadow-panel outline-none! transition-[opacity,translate] starting:translate-y-[8px] starting:opacity-0">
      <header className="mb-[0.45rem] flex items-center gap-[0.8rem]">
        <h2 className="text-name font-semibold">Gestão</h2>
        <small className="text-note text-soft">{heard ? `lido ${agoOf(heard.at, now)}` : ""}</small>
        <button type="button" aria-disabled={reading} onClick={reading ? undefined : onAgain} className="ml-auto min-h-[24px] text-note text-hot underline underline-offset-[3px] aria-disabled:cursor-default aria-disabled:text-soft aria-disabled:no-underline"><span aria-live="polite">{reading ? "Lendo os registros" : "Ler de novo"}</span></button>
        <button type="button" aria-label="Fechar" onClick={onClose} className="flex h-[2.6rem] items-center gap-[0.45rem] rounded-control px-[0.4rem] text-soft hover:text-line"><Icon name="x" /><Key>Esc</Key></button>
      </header>
      {failed ? <div role="alert" className="pb-[0.5rem]"><p className="flex items-center gap-[0.5rem] text-bad"><Icon name="alert" />{heard ? "A última leitura falhou, estas são as medidas de antes" : "As medidas não foram lidas"}</p><p className="select-text wrap-anywhere text-note text-soft">{failed}</p></div> : null}
      {heard ? linesOf(heard).map((line) => <Row key={line.name} line={line} open={open === line.name} onOpen={() => setOpen(open === line.name ? null : line.name)} />) : null}
      {gaps.length ? <div className="border-t border-rule pt-[0.5rem] text-note text-bad">{gaps.map((gap) => <p key={gap} className="flex items-start gap-[0.5rem] wrap-anywhere"><Icon name="alert" className="mt-[0.05em]" />{gap}</p>)}</div> : null}
    </section>
  );
}

/** How the work of a project goes. Asked when it opens and by "Ler de novo", never by itself: every log is read. */
export function Management(props: SheetProps) {
  const [{ heard, reading, failed }, setKept] = useState<Pick<FiguresProps, "heard" | "reading" | "failed">>({ heard: null, reading: true, failed: null });
  const ask = () => void callBridge("management", { project: props.land.index }).then(
    (answer) => setKept({ heard: answer, reading: false, failed: null }),
    (error: unknown) => setKept((kept) => ({ ...kept, reading: false, failed: error instanceof Error ? error.message : String(error) })),
  );
  useEffect(ask, []); // eslint-disable-line -- once, when it opens
  return <Figures {...props} heard={heard} reading={reading} failed={failed} onAgain={() => { setKept((kept) => ({ ...kept, reading: true })); ask(); }} />;
}
