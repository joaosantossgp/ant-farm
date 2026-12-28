import { useEffect, useRef, useSyncExternalStore } from "react";

import { Icon } from "@/components/Icon";
import { OutlineButton } from "@/components/OutlineButton";
import { useFocusKept } from "@/components/useFocusBack";
import { oneClick } from "@/lib/acts";
import { callBridge, type Land, type Verdict } from "@/lib/bridge";

import { idOf, Quiet } from "./Deeds";

/** `verdict` undefined: not read yet. `text`: what was written and not kept; null: nothing. `told`: the idea that `missing` became, until an answer is kept.
 * `unread`, `failed`: why it was not read, or not kept. */
type Kept = { verdict: Verdict | null | undefined; text: string | null; told: { id: string; missing: string | null } | null; busy: boolean; unread: string | null; failed: string | null };
const BLANK: Kept = { verdict: undefined, text: null, told: null, busy: false, unread: null, failed: null };
/** Of each task, while the window is open, and not of its card: a sheet closes. */
const tasks = new Map<string, Kept>(), hears = new Set<() => void>();
export function keep(id: string, part: Partial<Kept>) {
  tasks.set(id, { ...(tasks.get(id) ?? BLANK), ...part });
  hears.forEach((hear) => hear());
}
const hear = (one: () => void) => { hears.add(one); return () => void hears.delete(one); };
const whyOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

type Of = { land: Land; issue: number; title: string };
/** Keeps the answer; `useful` null takes it back. `becomes`: `missing` is told as an idea first, and only once when the answer is tried again. */
export async function judgeTask({ land, issue, title }: Of, useful: boolean | null, missing: string | null = null, becomes = false) {
  const id = idOf(land, issue), { busy, told } = tasks.get(id) ?? BLANK;
  if (busy) return;
  keep(id, { busy: true, failed: null });
  try {
    let idea = told?.missing === missing ? told.id : null;
    if (becomes && !idea) {
      idea = (await callBridge("tell_idea", { project: land.index, text: `${missing} (faltou na tarefa ${issue}, ${title})` })).id;
      keep(id, { told: { id: idea, missing } });
    }
    keep(id, { verdict: await callBridge("judge", { project: land.index, issue, useful, missing, idea }), text: null, told: null, busy: false });
  } catch (error) {
    keep(id, { busy: false, failed: whyOf(error) });
  }
}

/** One touch on a delivered task: it was useful, or it was not, and then what was missing. `reading`: its part is still to come, and the answer is kept with it. */
export function Useful({ land, issue, title, reading }: Of & { reading: boolean }) {
  const id = idOf(land, issue), now = () => tasks.get(id) ?? BLANK, { verdict, text, busy, unread, failed } = useSyncExternalStore(hear, now, now), holder = useRef<HTMLDivElement>(null);
  useFocusKept(holder);
  useEffect(() => {
    if (now().verdict === undefined) callBridge("verdict", { project: land.index, issue }).then((verdict) => keep(id, { verdict, unread: null }), (error: unknown) => keep(id, { unread: whyOf(error) }));
  }, [id]); // eslint-disable-line -- once for each task
  const judge = (useful: boolean | null, missing?: string | null, becomes?: boolean) => judgeTask({ land, issue, title }, useful, missing, becomes);
  if (unread) return <p role="alert" title={unread} className="flex items-center gap-[0.5rem] text-note text-bad"><Icon name="alert" />O que você disse dela não pôde ser lido</p>;
  const off = busy || reading || verdict === undefined, said = verdict?.useful, words = text ?? verdict?.missing ?? "", missing = words.trim() || null, changed = missing !== (verdict?.missing ?? null);
  return (
    <div ref={holder} role="group" aria-label="Esta entrega serviu?" tabIndex={-1} className="flex flex-col gap-[0.5rem] outline-none!">
      <div className="flex flex-wrap items-center gap-x-[1rem] gap-y-[0.5rem]">
        <OutlineButton icon="check" aria-pressed={said === true} disabled={off} onClick={oneClick(() => { if (said !== true) void judge(true); })}>Serviu</OutlineButton>
        <OutlineButton icon="x" aria-pressed={said === false} disabled={off} onClick={oneClick(() => { if (said !== false) void judge(false); })}>Não serviu</OutlineButton>
        {verdict ? <Quiet disabled={busy} onClick={() => void judge(null)}>Desfazer</Quiet> : null}
      </div>
      {said === false ? (
        <>
          <textarea
            value={words} aria-label="O que faltou" placeholder="O que faltou?" rows={1} maxLength={300} spellCheck={false} readOnly={busy}
            onChange={(event) => keep(id, { text: event.target.value, failed: null })}
            onKeyDown={(event) => {
              if (event.key === "Escape") { event.stopPropagation(); event.currentTarget.blur(); } // what was written stays
              else if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (changed && !event.repeat) void judge(false, missing); }
            }}
            className="scroll-thin field-sizing-content max-h-[9rem] min-h-field w-full resize-none rounded-control border border-edge bg-transparent px-[0.9rem] py-[0.7rem] placeholder:text-soft focus:border-hot focus:outline-none!"
          />
          <div className="flex flex-wrap items-center gap-x-[1rem] empty:hidden">
            {changed ? <Quiet disabled={busy} onClick={() => void judge(false, missing)}>Guardar</Quiet> : null}
            {!missing ? null : !changed && verdict?.idea ? <small role="status" className="flex items-center gap-[0.3rem] text-note text-soft"><Icon name="thought" />Virou uma ideia</small> : <Quiet disabled={busy} onClick={() => void judge(false, missing, true)}>Virar ideia</Quiet>}
          </div>
        </>
      ) : null}
      {failed ? <p role="alert" title={failed} className="flex items-center gap-[0.5rem] text-bad"><Icon name="alert" />Não deu para guardar</p> : null}
    </div>
  );
}
