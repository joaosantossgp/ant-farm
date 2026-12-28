import { useRef, useSyncExternalStore } from "react";

import { Icon } from "@/components/Icon";
import { useFocusBack, useFocusKept } from "@/components/useFocusBack";
import { oneClick } from "@/lib/acts";
import { callBridge, type Idea, type Land } from "@/lib/bridge";
import type { Heard } from "@/lib/poll";
import { agoOf } from "@/lib/projects";
import { useIdeas } from "@/lib/usePoll";

import { Empty, Item, Panel } from "./NestBar";

type Draft = { text: string; busy: boolean; failed: { says: string; why: string } | null };
const BLANK: Draft = { text: "", busy: false, failed: null };
/** What was written and not kept yet, by the `repo` of its project, while the window is open: the panel closes, and it comes back with it. */
const drafts = new Map<string, Draft>(), hears = new Set<() => void>();
export function keep(repo: string, part: Partial<Draft>) {
  drafts.set(repo, { ...(drafts.get(repo) ?? BLANK), ...part });
  hears.forEach((hear) => hear());
}
const hear = (one: () => void) => { hears.add(one); return () => void hears.delete(one); };

type Props = { land: Land; now: Date; onTask: (issue: number) => void; onClose: () => void };

/** One field for a new idea, and under it the ones told before with what became of each. One that was put away is gone from here. */
export function Told({ land, now, onTask, onClose, heard: { answer, failed: unread }, onAgain }: Props & { heard: Heard<{ ideas: Idea[] }>; onAgain: () => void }) {
  const holder = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null), draftOf = () => drafts.get(land.repo) ?? BLANK;
  const { text, busy, failed } = useSyncExternalStore(hear, draftOf, draftOf), ideas = answer?.ideas.filter(({ became, ended }) => became !== null || ended === null);
  useFocusKept(holder);
  useFocusBack(field);
  const fail = (says: string) => (error: unknown) => keep(land.repo, { busy: false, failed: { says, why: error instanceof Error ? error.message : String(error) } });
  const tell = () => {
    if (busy || !text.trim()) return;
    keep(land.repo, { busy: true, failed: null });
    callBridge("tell_idea", { project: land.index, text }).then(() => { keep(land.repo, BLANK); onAgain(); }, fail("Não deu para guardar"));
  };
  const stays = "Não deu para descartar"; // the only warning that putting one away takes off: the written idea may still not be kept
  const putAway = (id: string) => void callBridge("put_away_idea", { id }).then(() => { if (draftOf().failed?.says === stays) keep(land.repo, { failed: null }); }, fail(stays)).then(onAgain);
  return (
    <Panel title="Ideias">
      <div ref={holder} tabIndex={-1} className="outline-none!">
        <textarea
          ref={field} value={text} aria-label="Nova ideia" placeholder="Escreva uma ideia e tecle Enter" rows={1} spellCheck={false} readOnly={busy}
          onChange={(event) => keep(land.repo, { text: event.target.value, failed: null })}
          onKeyDown={(event) => {
            if (event.key === "Escape") { event.stopPropagation(); onClose(); }
            else if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); tell(); }
          }}
          className="scroll-thin field-sizing-content max-h-[9rem] min-h-field w-full resize-none rounded-control border border-edge bg-transparent px-[0.9rem] py-[0.7rem] placeholder:text-soft focus:border-hot focus:outline-none!"
        />
        {failed ? <p role="alert" title={failed.why} className="mt-[0.4rem] flex items-center gap-[0.5rem] text-bad"><Icon name="alert" />{failed.says}</p> : null}
        {unread ? <p role="alert" title={unread} className="mt-[0.4rem] flex items-center gap-[0.5rem] text-bad"><Icon name="alert" />As ideias não puderam ser lidas</p> : null}
        {ideas?.map(({ id, text, at, became }) => became !== null ? <Item key={id} icon="leaf" title={text} beside={agoOf(at, now)} note={`Virou a tarefa ${became}`} onOpen={() => onTask(became)} /> : (
          <div key={id} className="grid min-h-[max(32px,calc(2rem+0.5rem*var(--air)))] grid-cols-[1.8rem_minmax(0,1fr)_auto_auto] items-center">
            <Icon name="thought" className="text-soft" />
            <span className="truncate" title={text}>{text}</span>
            <small className="px-[0.8rem] text-note text-soft">{agoOf(at, now)}</small>
            <button type="button" aria-label={`Descartar: ${text}`} title="Descartar" onClick={oneClick(() => putAway(id))} className="grid h-[max(24px,1.8rem)] w-[max(24px,1.8rem)] place-items-center rounded-control text-soft hover:bg-wash hover:text-hot"><Icon name="x" /></button>
            <small className="col-span-3 col-start-2 truncate text-note text-soft">Ninguém estudou ainda</small>
          </div>
        ))}
        {ideas?.length || unread ? null : <Empty>{ideas ? "Conte em uma frase algo que você quer neste projeto" : "Lendo as ideias"}</Empty>}
      </div>
    </Panel>
  );
}

export function Ideas(props: Props) {
  const [heard, again] = useIdeas(props.land.index);
  return <Told {...props} heard={heard} onAgain={again} />;
}
