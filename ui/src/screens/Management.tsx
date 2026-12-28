import { useEffect, useState } from "react";

import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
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
      <span aria-hidden="true" className="flex h-[10px] gap-[2px] overflow-hidden rounded-full border border-edge">{parts.map(({ share }, place) => <i key={place} className={SHADES[place]} style={{ flex: `${share} 0 0` }} />)}</span>
      <span className="mt-[0.3rem] flex flex-wrap gap-x-[1.2rem]">
        {parts.map(({ name, says }, place) => <span key={place} className="flex items-center gap-[0.45rem]"><i aria-hidden="true" className={`h-[0.8rem] w-[0.8rem] rounded-full border border-edge ${SHADES[place]}`} />{name}, <span className="text-soft">{says}</span></span>)}
      </span>
    </>
  );
}

function Row({ line: { name, says, note, known, details, days, parts }, open, onOpen }: { line: Line; open: boolean; onOpen: () => void }) {
  return (
    <div className="not-first:border-t not-first:border-rule">
      <button type="button" aria-expanded={open} onClick={onOpen} className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-[0.8rem] px-panel py-[calc(0.3rem+0.25rem*var(--air))] text-left -outline-offset-2! hover:bg-wash">
        <span className="min-w-0">
          <span className="block text-note text-soft">{name}</span>
          {says ? <span className={`block ${known ? "font-semibold" : "text-soft"}`}>{says}</span> : null}
          {note ? <span className="block text-note text-soft">{note}</span> : null}
          {days ? <Days days={days} /> : null}
          {parts ? <Parts parts={parts} /> : null}
        </span>
        <Icon name="caret" className={`text-soft ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? <ul className="select-text px-panel pb-[0.6rem] text-note text-soft">{details.map((detail, place) => <li key={place}>{detail}</li>)}</ul> : null}
    </div>
  );
}

type Asked = { land: Land; now: Date };
type FiguresProps = Asked & {
  /** The last one that came. null: none yet. */
  heard: Answer | null;
  reading: boolean;
  /** Why the last reading did not come. */
  failed: string | null;
  onAgain: () => void;
};
/** The figures as they are drawn. */
export function Figures({ land, now, heard, reading, failed, onAgain }: FiguresProps) {
  const [open, setOpen] = useState<string | null>(null), gaps = heard ? gapsOf(heard) : [];
  return (
    <Sheet
      title="Gestão" icon="history" beside={land.name} inner="empty:hidden"
      foot={<p className="flex min-h-[max(28px,2.5rem)] shrink-0 items-center justify-between gap-[0.8rem] border-t border-rule px-panel text-note text-soft">
        <span>{heard ? `Lido ${agoOf(heard.at, now)}` : ""}</span>
        <button type="button" aria-disabled={reading} onClick={reading ? undefined : onAgain} className="min-h-[24px] text-hot underline underline-offset-[3px] aria-disabled:cursor-default aria-disabled:text-soft aria-disabled:no-underline"><span aria-live="polite">{reading ? "Lendo os registros" : "Ler de novo"}</span></button>
      </p>}
    >
      {failed ? <div role="alert" className="px-panel py-[0.6rem]"><p className="flex items-center gap-[0.5rem] text-bad"><Icon name="alert" />{heard ? "A última leitura falhou, estas são as medidas de antes" : "As medidas não foram lidas"}</p><p className="select-text wrap-anywhere text-note text-soft">{failed}</p></div> : null}
      {heard ? linesOf(heard).map((line) => <Row key={line.name} line={line} open={open === line.name} onOpen={() => setOpen(open === line.name ? null : line.name)} />) : null}
      {gaps.length ? <div className="border-t border-rule px-panel py-[0.6rem] text-note text-bad">{gaps.map((gap) => <p key={gap} className="flex items-start gap-[0.5rem] wrap-anywhere"><Icon name="alert" className="mt-[0.05em]" />{gap}</p>)}</div> : null}
    </Sheet>
  );
}

/** How the work of a project goes. Asked when it opens and by "Ler de novo", never by itself: every log is read. */
export function Management(props: Asked) {
  const [{ heard, reading, failed }, setKept] = useState<Pick<FiguresProps, "heard" | "reading" | "failed">>({ heard: null, reading: true, failed: null });
  const ask = () => void callBridge("management", { project: props.land.index }).then(
    (answer) => setKept({ heard: answer, reading: false, failed: null }),
    (error: unknown) => setKept((kept) => ({ ...kept, reading: false, failed: error instanceof Error ? error.message : String(error) })),
  );
  useEffect(ask, []); // eslint-disable-line -- once, when it opens
  return <Figures {...props} heard={heard} reading={reading} failed={failed} onAgain={() => { setKept((kept) => ({ ...kept, reading: true })); ask(); }} />;
}
