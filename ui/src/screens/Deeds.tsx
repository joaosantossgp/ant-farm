import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

import { Icon, type IconName } from "@/components/Icon";
import { OutlineButton } from "@/components/OutlineButton";
import { actOf, isOpen, lastOfTask } from "@/lib/acts";
import type { Act, Deed, Land } from "@/lib/bridge";
import { agoOf, type stateOfTask } from "@/lib/projects";

type Wait = Land["waits"][number];
/** What the person wrote and did not send. `of`: the question that was on the screen when they began; null: they saw since then that it changed. */
type Draft = { picked: string | null; text: string; of: { conversation: string | null; since: string | null } | null };
/** Of each task, while the window is open: it comes back with its card. */
const drafts = new Map<string, Draft>();
/** The answers whose end was already seen here, by the id of the act. */
const seen = new Set<string>();
const EMPTY: Draft = { picked: null, text: "", of: null };

export type Writing = { draft: Draft; write: (part: Partial<Draft>) => void };
export function useDraft(id: string, wait: Wait | undefined): Writing {
  const [draft, setDraft] = useState(() => drafts.get(id) ?? EMPTY);
  const write = (part: Partial<Draft>) => {
    const next = { ...draft, ...part };
    if (!next.picked && !next.text.trim()) next.of = null;
    else if (!("of" in part)) next.of ??= wait ? { conversation: wait.conversation, since: wait.since } : null;
    drafts.set(id, next);
    setDraft(next);
  };
  return { draft, write };
}

const Quiet = (rest: ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" className="min-h-[max(24px,2.4rem)] text-hot underline underline-offset-[3px] disabled:text-soft disabled:no-underline" {...rest} />;
/** What a click does now. */
const Main = ({ icon, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; children: ReactNode }) => <OutlineButton icon={icon} className="border-hot! font-semibold text-hot disabled:border-frame! disabled:text-soft" {...rest}>{children}</OutlineButton>;

type Props = {
  land: Land;
  lands: Land[];
  issue: number;
  state: ReturnType<typeof stateOfTask>;
  wait?: Wait;
  /** Nothing keeps it from starting. */
  ready: boolean;
  /** What the pull request changes is on the card. */
  shown: boolean;
  /** It is the next one already. */
  first: boolean;
  acts: Act[];
  /** What was asked before could not be read. */
  unread: string | null;
  writing: Writing;
  now: Date;
  onAct: (issue: number, deed: Deed) => Promise<Act>;
  /** The row under it: what there is to see. */
  children: ReactNode;
};

/** What the person can do with a task, and what became of the last thing they did. Only a click does any of it. */
export function Deeds({ land, lands, issue, state, wait, ready, shown, first, acts, unread, writing: { draft, write }, now, onAct, children }: Props) {
  const [mine, setMine] = useState<Act | null>(null), [busy, setBusy] = useState<Deed["kind"] | null>(null), [failed, setFailed] = useState<string | null>(null), [asks, setAsks] = useState(false);
  const act = lastOfTask(acts, land.index, issue, mine), told = act && !(act.state === "done" && act.kind === "start" && state === "runs") ? actOf(act, lands, land.index) : null, open = act !== null && isOpen(act);
  const send = (deed: Deed, out?: Act) => { // `out`: the one that this takes out of the line, which then says so
    setBusy(deed.kind);
    setFailed(null);
    onAct(issue, deed).then((said) => { setMine(out && said.state === "done" ? out : said); setAsks(false); }, (error) => setFailed(error instanceof Error ? error.message : String(error))).finally(() => setBusy(null));
  };
  const ended = [act, ...acts].find((one) => one?.kind === "answer" && one.project === land.index && one.issue === issue && !isOpen(one));
  useEffect(() => { // one that arrived leaves nothing to send; after one to a question that changed, the next is to the one that shows now
    if (!ended || seen.has(ended.id)) return;
    seen.add(ended.id);
    if (ended.state === "done" && !ended.why) write(EMPTY);
    else if (ended.state === "refused" && ended.why.code === "changed") write({ of: null });
  }, [ended?.id]); // eslint-disable-line

  const picked = wait?.question?.options.some(({ name }) => name === draft.picked) ? draft.picked : null, text = [picked, draft.text.trim()].filter(Boolean).join("\n\n");
  const green = wait?.kind === "green", canAnswer = wait && (wait.conversation === null || land.can_start), writes = canAnswer && !open && (!green || asks);
  const answer = () => { if (text && wait && !busy) send({ kind: "answer", text, ...(draft.of ?? { conversation: wait.conversation, since: wait.since }) }); };
  const off = busy !== null;
  return (
    <>
      {told && act ? (
        <div role="status" className={`flex items-start gap-[0.5rem] ${told.tone === "bad" ? "text-bad" : ""}`}>
          <Icon name={told.tone === "bad" ? "alert" : open ? "history" : act.state === "refused" ? "minus" : "check"} className="mt-[0.05em] shrink-0" />
          <div className="min-w-0 wrap-anywhere">
            <p>{told.text}{agoOf(act.at, now) === "agora" ? "" : <span className="text-soft">, {agoOf(act.at, now)}</span>}</p>
            {told.line ? <p className="text-note text-soft">Com a janela fechada, a vez não anda. O que já roda continua.</p> : act.state === "unknown" ? <p className="text-note text-soft">O app continua olhando e não manda duas vezes.</p> : null}
          </div>
        </div>
      ) : null}
      {failed ? <p role="alert" title={failed} className="flex items-center gap-[0.5rem] text-bad"><Icon name="alert" />Não deu para pedir</p> : null}
      {unread ? <p title={unread} className="flex items-start gap-[0.5rem] text-note text-bad"><Icon name="alert" className="shrink-0" />O que você já pediu não pôde ser lido</p> : null}
      {writes ? (
        <textarea
          value={draft.text} aria-label="Resposta" placeholder={green ? "O que mudar" : wait.question?.options.length ? "Ou escreva" : "Escreva a resposta"} rows={1} spellCheck={false} disabled={off} autoFocus={green}
          onChange={(event) => write({ text: event.target.value })}
          onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); event.currentTarget.blur(); } else if (event.key === "Enter" && event.ctrlKey) { event.preventDefault(); answer(); } }}
          className="scroll-thin field-sizing-content max-h-[9rem] min-h-field w-full resize-none rounded-control border border-edge bg-transparent px-[0.9rem] py-[0.7rem] placeholder:text-soft focus:border-hot focus:outline-none!"
        />
      ) : null}
      {busy === "let_in" ? <p role="status" className="text-soft">Responda na janela do Windows que abriu.</p> : null}
      <div className="flex flex-wrap items-center gap-x-[1rem] gap-y-[0.5rem] empty:hidden">
        {writes ? <Main icon="arrow-right" disabled={off || !text} title="Ctrl+Enter" onClick={answer}>Responder</Main>
          : open && act.state === "sent" && act.why.code === "waits_driver" && text && wait ? <Quiet disabled={off} onClick={answer}>Tentar agora</Quiet> : null}
        {open && told?.line && act.kind !== "answer" ? <Quiet disabled={off} onClick={() => send({ kind: "stop" }, act)}>Tirar da vez</Quiet> : null}
        {open || !land.can_start ? null : (
          <>
            {green && !asks ? <>{shown && wait.pr && wait.commit ? <Main icon="check" disabled={off} onClick={() => send({ kind: "let_in", pr: wait.pr!, commit: wait.commit! })}>Pode entrar</Main> : null}<Quiet disabled={off} onClick={() => setAsks(true)}>Pedir mudança</Quiet></> : null}
            {wait?.kind === "stopped" && !text ? <Quiet disabled={off} onClick={() => send({ kind: "start" })}>Só continuar</Quiet> : null}
            {state === "failed" ? <Main icon="ant" disabled={off} onClick={() => send({ kind: "start" })}>Tentar de novo</Main> : null}
            {state === "queued" && ready ? <Main icon="ant" disabled={off} onClick={() => send({ kind: "start" })}>Começar</Main> : null}
            {state === "runs" ? <OutlineButton icon="x" disabled={off} onClick={() => send({ kind: "stop" })}>Parar</OutlineButton> : null}
          </>
        )}
        {state === "queued" && ready && !first && !open ? <Quiet disabled={off} onClick={() => send({ kind: "first" })}>Pôr em primeiro</Quiet> : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-[1rem]">{children}</div>
    </>
  );
}
