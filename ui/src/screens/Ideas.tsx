import { useRef, useState, useSyncExternalStore } from "react";

import { Icon } from "@/components/Icon";
import { oneClick } from "@/lib/acts";
import { callBridge, type Idea, type Land } from "@/lib/bridge";
import type { Heard } from "@/lib/poll";
import { agoOf } from "@/lib/projects";
import { useIdeas } from "@/lib/usePoll";

import { Item } from "./NestBar";

/** `kept`: the project the last one was kept in, until the next one is written. */
type Draft = { text: string; busy: boolean; failed: string | null; kept: string | null };
const BLANK: Draft = { text: "", busy: false, failed: null, kept: null };
/** What was written and not kept yet, by the `repo` of its project, or "" on the land, while the window is open. */
const drafts = new Map<string, Draft>(), hears = new Set<() => void>();
export function keep(repo: string, part: Partial<Draft>) {
  drafts.set(repo, { ...(drafts.get(repo) ?? BLANK), ...part });
  hears.forEach((hear) => hear());
}
const hear = (one: () => void) => { hears.add(one); return () => void hears.delete(one); };
const whyOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

type Props = {
  /** The project the person is in. null: on the land, and a click says of which of `lands` the idea is. */
  land: Land | null; lands: Land[];
  now: Date; onTask: (issue: number) => void;
};

/** One field for a new idea, at the foot of the day. In a nest, how many were told before, and a click shows what became of each: one that was put away is gone from there. */
export function Told({ land, lands, now, onTask, heard: { answer, failed: unread }, onAgain, open, onOpen }: Props & { heard: Heard<{ ideas: Idea[] }>; onAgain: () => void; open: boolean; onOpen: (open: boolean) => void }) {
  const chips = useRef<HTMLDivElement>(null), from = land?.repo ?? "", draftOf = () => drafts.get(from) ?? BLANK;
  const { text, busy, failed, kept } = useSyncExternalStore(hear, draftOf, draftOf), ideas = answer?.ideas.filter(({ became, ended }) => became !== null || ended === null);
  const [stuck, setStuck] = useState<string | null>(null); // apart from the draft: a put-away says nothing of a written idea that was not kept
  const only = land ?? (lands.length === 1 ? lands[0] : null);
  const tell = (to: Land) => {
    if (busy || !text.trim()) return;
    keep(from, { busy: true, failed: null });
    callBridge("tell_idea", { project: to.index, text }).then(() => { keep(from, { ...BLANK, kept: to.name }); onAgain(); }, (error: unknown) => keep(from, { busy: false, failed: whyOf(error) }));
  };
  const putAway = (id: string) => void callBridge("put_away_idea", { id }).then(() => setStuck(null), (error: unknown) => setStuck(whyOf(error))).then(onAgain);
  return (
    <div role="group" aria-label="Ideias" className="shrink-0 border-t border-rule p-[0.5rem]">
      {open && ideas?.length ? (
        <div className="scroll-thin mb-[0.4rem] max-h-[min(16rem,34vh)] overflow-y-auto pl-[0.5rem]">
          {ideas.map(({ id, text, at, became }) => became !== null ? <Item key={id} icon="leaf" title={text} beside={agoOf(at, now)} note={`Virou a tarefa ${became}`} onOpen={() => onTask(became)} /> : (
            <div key={id} className="grid min-h-[max(32px,calc(2rem+0.5rem*var(--air)))] grid-cols-[1.8rem_minmax(0,1fr)_auto_auto] items-center">
              <Icon name="thought" className="text-soft" />
              <span className="truncate" title={text}>{text}</span>
              <small className="px-[0.5rem] text-note text-soft">{agoOf(at, now)}</small>
              <button type="button" aria-label={`Descartar: ${text}`} title="Descartar" onClick={oneClick(() => putAway(id))} className="grid h-[max(24px,1.8rem)] w-[max(24px,1.8rem)] place-items-center rounded-control text-soft hover:bg-wash hover:text-hot"><Icon name="x" /></button>
              <small className="col-span-3 col-start-2 truncate text-note text-soft">Ninguém estudou ainda</small>
            </div>
          ))}
        </div>
      ) : null}
      {([["Não deu para guardar", failed], ["Não deu para descartar", stuck], ["As ideias não puderam ser lidas", unread]] as const).map(([says, why]) => why === null ? null : (
        <p key={says} role="alert" title={why} className="mb-[0.4rem] flex items-center gap-[0.5rem] px-[0.5rem] text-bad"><Icon name="alert" />{says}</p>
      ))}
      <div className="flex items-center gap-[0.5rem] rounded-control border border-edge pl-[0.5rem] pr-[0.3rem] focus-within:border-hot">
        <Icon name="thought" className="text-soft" />
        <textarea
          value={text} aria-label="Guardar uma ideia" placeholder="Guardar uma ideia" rows={1} spellCheck={false} readOnly={busy}
          onChange={(event) => keep(from, { text: event.target.value, failed: null, kept: null })}
          onKeyDown={(event) => {
            if (event.key === "Escape") { event.stopPropagation(); event.currentTarget.closest("aside")?.focus(); } // out of the field, and what was written stays
            else if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (only) tell(only); else chips.current?.querySelector("button")?.focus(); }
          }}
          className="scroll-thin field-sizing-content max-h-[8rem] min-h-[2.6rem] w-full min-w-0 flex-1 resize-none bg-transparent py-[0.6rem] placeholder:text-soft outline-none!"
        />
        {text || !kept ? null : <small role="status" className={land && !unread ? "sr-only" : "flex max-w-[60%] items-center gap-[0.3rem] text-note text-hot"}><Icon name="check" /><span className="truncate">{land ? "guardada" : `em ${kept}`}</span></small>}
        {!land || unread ? null : !ideas ? <small className="text-note text-soft">lendo</small> : ideas.length ? (
            <button type="button" aria-expanded={open} aria-label={`Ideias guardadas: ${ideas.length}`} onClick={() => onOpen(!open)} className="min-h-[24px] shrink-0 rounded-control px-[0.4rem] text-note text-soft hover:bg-wash hover:text-line aria-expanded:text-hot">{ideas.length === 1 ? "1 guardada" : `${ideas.length} guardadas`}</button>
          ) : null}
      </div>
      {only || !text.trim() ? null : (
        <div ref={chips} role="group" onKeyDown={(event) => { if (event.repeat) event.preventDefault(); }} aria-label="Em qual projeto guardar" className="scroll-thin mt-[0.4rem] flex max-h-[7rem] flex-wrap items-center gap-[0.35rem] overflow-y-auto">
          <span className="px-[0.5rem] text-note text-soft">Guardar em</span>
          {lands.map((one) => <button key={one.index} type="button" disabled={busy} onClick={oneClick(() => tell(one))} className="min-h-[max(24px,2.1rem)] max-w-full truncate rounded-full border border-edge px-[0.7rem] hover:border-hot hover:text-hot">{one.name}</button>)}
        </div>
      )}
    </div>
  );
}

export function Ideas(props: Props) {
  const [open, setOpen] = useState(false), [heard, again] = useIdeas(props.land?.index ?? null, open);
  return <Told {...props} heard={heard} onAgain={again} open={open} onOpen={setOpen} />;
}
