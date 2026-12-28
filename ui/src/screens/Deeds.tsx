import { useEffect, useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type ReactNode } from "react";

import { Icon, type IconName } from "@/components/Icon";
import { OutlineButton } from "@/components/OutlineButton";
import { useFocusKept } from "@/components/useFocusBack";
import { actOf, follow, isOpen, lastOfTask, limitedOf, oneClick, wentOn, type Mine, type Told } from "@/lib/acts";
import type { Act, Board, Deed, Land } from "@/lib/bridge";
import { EXPLAIN, gapsOf, type Ask, type Choice } from "@/lib/request";
import { EMPTY, isAnswered, versionOf, isOlder, move, pick, placeOf, saidOf, textOf, write as writeWords, type Draft } from "@/lib/interview";
import { agoOf, type stateOfTask } from "@/lib/projects";

import { Choices } from "./Request";

type Wait = Land["waits"][number];
/** Of one task: what was written, the act that waits for Python to answer, what the last one got, the last that has nothing more to say, and
 * why Python did not answer, with how the task was then. */
type Kept = { draft: Draft; busy: Deed["kind"] | null; mine: Mine | null; over: string | null; failed: { why: string; moment: string } | null };
const BLANK: Kept = { draft: EMPTY, busy: null, mine: null, over: null, failed: null };
/** Of each task, while the window is open, and not of its card: it comes back with it, also what Python said meanwhile. */
const tasks = new Map<string, Kept>(), hears = new Set<() => void>();
export const idOf = (land: Land, issue: number) => `${land.index} ${issue}`; // two projects have a task 5
export function keep(id: string, part: Partial<Kept>) {
  tasks.set(id, { ...(tasks.get(id) ?? BLANK), ...part });
  hears.forEach((hear) => hear());
}
const hear = (one: () => void) => { hears.add(one); return () => void hears.delete(one); };
function useKept(id: string): Kept {
  const now = () => tasks.get(id) ?? BLANK;
  return useSyncExternalStore(hear, now, now);
}
/** The answers sent from here whose end was not seen yet, by the id of the act: what the draft said then, null when it is not what was sent. */
const answers = new Map<string, string | null>();

/** What was said and not sent. Its steps are in `ui/src/lib/interview.ts`. `sending`: a click made here is on its way, maybe with it. */
export type Writing = { draft: Draft; sending: boolean; write: (draft: Draft) => void };
export function useDraft(id: string): Writing {
  const { draft, busy, mine } = useKept(id);
  return { draft, sending: busy !== null || (mine !== null && isOpen(mine.act)), write: (draft) => keep(id, { draft }) };
}

type Clicked = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> & { onClick: () => void };
export const Quiet = ({ onClick, ...rest }: Clicked) => <button type="button" onClick={oneClick(onClick)} className="min-h-[max(24px,2.4rem)] text-hot underline underline-offset-[3px] disabled:text-soft disabled:no-underline" {...rest} />;
/** What a click does now. */
export const Main = ({ icon, children, onClick, ...rest }: Clicked & { icon: IconName; children: ReactNode }) => <OutlineButton icon={icon} onClick={oneClick(onClick)} className="border-hot! font-semibold text-hot disabled:border-frame! disabled:text-soft" {...rest}>{children}</OutlineButton>;

type Props = {
  land: Land;
  lands: Land[];
  issue: number;
  state: ReturnType<typeof stateOfTask>;
  wait?: Wait;
  /** Nothing keeps it from starting. */
  ready: boolean;
  /** What it asks, when it waits. */
  ask: Ask | null;
  /** When the person asked for a better request, and nobody wrote it yet. */
  askedAt: string | null;
  big: boolean;
  tight: number;
  /** It is the next one already. */
  first: boolean;
  acts: Act[];
  /** What was asked before could not be read. */
  unread: string | null;
  writing: Writing;
  now: Date;
  onAct: (issue: number, deed: Deed) => Promise<Act>;
  /** What is on the card does not wait any more: what to say of it, and the click to what comes. Until then nothing here can be clicked. */
  moved: { says: string; goes: string; onGo: () => void } | null;
  /** The row under it: what there is to see. */
  children: ReactNode;
};

/** What became of an act, in one line. `onOpen`: a click on it opens the task that a step became. */
export function Came({ act, told, now, onOpen }: { act: Act; told: Told; now: Date; onOpen?: () => void }) {
  return (
    <div className={`flex items-start gap-[0.5rem] ${told.tone === "bad" ? "text-bad" : ""}`}>
      <Icon name={told.tone === "bad" ? "alert" : isOpen(act) ? "history" : act.state === "refused" ? "minus" : "check"} className="mt-[0.05em] shrink-0" />
      <div className="min-w-0 wrap-anywhere">
        <p><span role="status">{onOpen ? <Quiet onClick={onOpen}>{told.text}</Quiet> : told.text}</span>{agoOf(act.at, now) === "agora" || act.why?.code === "waits_limit" ? "" : <span className="text-soft">, {agoOf(act.at, now)}</span>}</p>
        {told.line ? <p className="text-note text-soft">Com a janela fechada, a vez não anda. O que já roda continua.</p> : act.state === "unknown" ? <p className="text-note text-soft">O app continua olhando e não manda duas vezes.</p> : null}
      </div>
    </div>
  );
}

/** How a task ended, when the last click on it was refused for that: the same refusal takes the task, and its `Deeds`, off the screen. And why
 * a start was refused, whatever the task is by now: the nest stops saying it when the card shows. `done`: the card says already that it was delivered. */
export function Ended({ land, lands, board, issue, acts, now, done = false }: Pick<Props, "land" | "lands" | "issue" | "acts" | "now"> & { board: Board | null; done?: boolean }) {
  const { mine, over } = useKept(idOf(land, issue)), last = mine && follow({ ...mine, moment: null }, acts, ""), act = lastOfTask(acts, land.index, issue, last?.act ?? null, over);
  return act?.state === "refused" && (act.why.code === "merged" || !wentOn(act, land, board)) && (["merged", "not_open", "pr_closed"].includes(act.why.code) ? !done : act.kind === "start") ? <Came act={act} told={actOf(act, lands, land.index)} now={now} /> : null;
}

/** What the person can do with a task, and what became of the last thing they did. Only a click does any of it. */
export function Deeds({ land, lands, issue, state, wait, ask, askedAt, big, tight, ready, first, acts, unread, writing: { draft, write }, now, onAct, moved, children }: Props) {
  const [asked, setAsked] = useState<{ asks: boolean; of: string } | null>(null), [doubt, setSure] = useState<{ name: string; of: string } | null>(null), id = idOf(land, issue), { busy, failed, over, ...before } = useKept(id), holder = useRef<HTMLDivElement>(null);
  useFocusKept(holder);
  const moment = [state, wait?.since, before.mine?.act.kind === "first" && first].join(" "), mine = before.mine && follow(before.mine, acts, moment, wait?.since);
  const act = lastOfTask(acts, land.index, issue, mine?.act ?? null, before.mine && !mine ? before.mine.act.id : over), told = act && !(act.state === "done" && act.kind === "start" && state === "runs") ? actOf(act, lands, land.index) : null, open = act !== null && isOpen(act);
  const place = wait ? placeOf(draft, wait) : 0, of = wait ? `${versionOf(wait)} ${place}` : ""; // the question on the card: what was clicked is of it alone
  const asks = asked?.of === of ? asked.asks : null, setAsks = (asks: boolean) => setAsked({ asks, of }), sure = doubt?.of === of ? doubt.name : null;
  const send = (deed: Deed, out?: Act, words: string | null = null) => { // `out`: the one that this takes out of the line, which then says so. `words`: of the draft that is sent
    keep(id, { busy: deed.kind, failed: null });
    onAct(issue, deed).then((said) => {
      if (said.kind === "answer" && !answers.has(said.id)) answers.set(said.id, words);
      keep(id, { busy: null, mine: { act: out && said.state === "done" ? out : said, listed: false, moment: null, since: deed.kind === "answer" ? deed.since : deed.kind === "again" || deed.kind === "back" ? wait?.since ?? null : null } });
      setAsked(null);
    }, (error) => keep(id, { busy: null, failed: { why: error instanceof Error ? error.message : String(error), moment } }));
  };
  useEffect(() => { // what changed since is kept, for a card that closes and opens
    if (before.mine && JSON.stringify(mine) !== JSON.stringify(before.mine)) keep(id, mine ? { mine } : { mine: null, over: before.mine.act.id });
  });
  const ended = [mine?.act ?? before.mine?.act, ...acts].find((one) => one && answers.has(one.id) && one.project === land.index && one.issue === issue && !isOpen(one));
  useEffect(() => { // one that arrived leaves nothing to send
    if (!ended) return;
    const words = answers.get(ended.id);
    answers.delete(ended.id);
    if (ended.state === "done" && !ended.why && words === JSON.stringify(draft.said)) write(EMPTY); // what was written since, or beside it, stays
  }, [ended?.id]); // eslint-disable-line

  const off = busy !== null, undo = act?.state === "sent" && act.why.code === "held" ? <OutlineButton disabled={off} onClick={oneClick(() => send({ kind: "back", act: act.id }))}>Desfazer</OutlineButton> : null;
  if (moved) return (
    <div ref={holder} tabIndex={-1} className="flex flex-col gap-[calc(0.5rem+0.3rem*var(--air))] outline-none!">
      {told && act ? <Came act={act} told={told} now={now} /> : null}
      <p role="status" className="text-soft">{moved.says}</p>
      <div className="flex gap-[1rem]">{undo}<OutlineButton onClick={oneClick(moved.onGo)}>{moved.goes}</OutlineButton></div>
    </div>
  );
  const text = wait ? textOf(draft, wait) : null, last = !wait || place >= wait.questions.length - 1;
  const older = wait !== undefined && isOlder(draft, wait);
  const green = wait?.kind === "green", many = wait !== undefined && wait.questions.length > 1, canAnswer = wait && (wait.conversation === null || land.can_start), typed = wait ? saidOf(draft, wait)[place].text : "";
  const writes = canAnswer && !open && ((asks ?? (Boolean(typed) || older)) || wait.questions.length > 0 && (Boolean(typed) || big || !ask!.choices.length));
  const say = (words: string | null, of: Pick<Wait, "conversation" | "since" | "version">, from: Draft | null) => { if (words && !busy) send({ kind: "answer", text: words, conversation: of.conversation, since: of.since, version: of.version ?? null }, undefined, from && JSON.stringify(from.said)); };
  const answer = (of = draft.of) => { if (wait) say(text, of ?? wait, draft); };
  /** One click on an option answers, when it is the only question and nothing was written beside it. For ten seconds it can be called back. */
  const choose = (name: string) => {
    const one = wait!.questions.length === 1 && !typed.trim() && !older, next = one && saidOf(draft, wait!)[0].picked === name ? draft : pick(draft, wait!, name); // the same click again, after one that did not go
    write(next);
    if (one) say(textOf(next, wait!), wait!, next);
  };
  const onPick = ({ does, name }: Choice) => {
    if (!wait || busy) return;
    if (does === "let_in") send({ kind: "let_in", pr: wait.pr!, commit: wait.commit! });
    else if (does === "go_on") send({ kind: "start" });
    else if (does !== "option") setAsks(true);
    else if (ask!.kind === "final") setSure({ name, of });
    else choose(name);
  };
  const next = () => { if (wait && isAnswered(draft, wait)) write(move(draft, wait, 1)); };
  const starts = !open && land.can_start && (state === "failed" || state === "queued" && ready || wait?.kind === "stopped" && !text), limited = starts ? limitedOf(land, now) : null;
  return (
    <div ref={holder} tabIndex={-1} className="flex flex-col gap-[calc(0.5rem+0.3rem*var(--air))] outline-none!">
      {told && act ? <Came act={act} told={told} now={now} /> : null}
      {failed?.moment === moment ? <p role="alert" title={failed.why} className="flex items-center gap-[0.5rem] text-bad"><Icon name="alert" />Não deu para pedir</p> : null}
      {unread ? <p title={unread} className="flex items-start gap-[0.5rem] text-note text-bad"><Icon name="alert" className="shrink-0" />O que você já pediu não pôde ser lido</p> : null}
      {writes && older ? <p role="status" className="flex items-start gap-[0.5rem] text-bad"><Icon name="alert" className="mt-[0.05em] shrink-0" />{wait.questions.length > 1 ? "As perguntas agora são outras. Confira o que você respondeu" : wait.questions.length ? "A pergunta agora é outra. Confira o que você escreveu" : "O pedido mudou enquanto você escrevia. Leia de novo. Se a resposta ainda vale, mande assim mesmo"}</p> : null}
      {ask?.gaps.length && !open && !sure ? (
        <p title={`Não diz ${gapsOf(ask.gaps)}`} className={`flex items-start gap-[0.55rem] rounded-control border px-[0.8rem] py-[0.4rem] ${ask.returned ? "border-rule" : "border-need"}`}><Icon name={ask.returned ? "history" : "alert"} className={`mt-[0.1em] shrink-0 ${ask.returned ? "text-soft" : "text-need"}`} />
          <span>{ask.returned ? <><b className="font-semibold">O pedido veio incompleto e voltou para o agente.</b> Não diz {gapsOf(ask.gaps.slice(0, 2))}. Você não precisa fazer nada.</>
            : <><b className="font-semibold">Falta explicação.</b> Ninguém disse {gapsOf(ask.gaps.slice(0, 2))}. {askedAt ? <span className="text-soft">Você pediu {agoOf(askedAt, now)}.</span> : ask.explain && canAnswer ? <button type="button" title={ask.explain} disabled={busy !== null} onClick={oneClick(() => say(EXPLAIN, wait!, null))} className="min-h-[24px] text-hot underline underline-offset-[3px] disabled:text-soft disabled:no-underline">Pedir para explicar melhor</button> : null}</>}</span></p>
      ) : null}
      {!ask || open && !wait!.questions.length ? null : sure ? (
        <div role="alert" className="grid gap-[0.6rem] rounded-control border border-bad p-[0.9rem]"><p><b className="font-semibold">{sure}</b>: isto não tem volta. É isso mesmo?</p>
          <div className="flex items-center gap-[1rem]"><OutlineButton autoFocus onClick={() => setSure(null)}>Não fazer</OutlineButton><Quiet onClick={() => { setSure(null); choose(sure); }}>Fazer: {sure}</Quiet></div></div>
      ) : asks || asks === null && typed && !wait!.questions.length ? null : <Choices key={place} ask={ask} of={{ project: land.index, issue }} picked={wait ? saidOf(draft, wait)[place].picked : null} big={big} tight={tight} held={off || open} after={limited?.when} onPick={onPick} />}
      {ask && ask.later !== null && !open && !asks ? <p className="text-note"><b className="font-semibold text-hot">Recomendada: deixar para depois.</b> {ask.later}</p> : null}
      {writes && !sure ? (
        <textarea
          value={saidOf(draft, wait)[place].text} aria-label="Resposta" placeholder={green ? "O que mudar" : wait.questions.length ? "Ou escreva outra resposta" : "Escreva a resposta"} rows={1} spellCheck={false} disabled={off} autoFocus={asks === true}
          onChange={(event) => { if (!wait.questions.length) setAsks(true); write(writeWords(draft, wait, event.target.value)); }}
          onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); event.currentTarget.blur(); } else if (event.key === "Enter" && event.ctrlKey) { event.preventDefault(); if (event.repeat) return; if (!last) next(); else if (!older) answer(); } }}
          className="scroll-thin field-sizing-content max-h-[9rem] min-h-field w-full resize-none rounded-control border border-edge bg-transparent px-[0.9rem] py-[0.7rem] placeholder:text-soft focus:border-hot focus:outline-none!"
        />
      ) : null}
      {busy === "let_in" ? <p role="status" className="text-soft">Responda na janela do Windows que abriu.</p> : null}
      {limited ? <p className="text-note text-soft">{limited.says}</p> : null}
      <div className="flex flex-wrap items-center gap-x-[1rem] gap-y-[0.5rem] empty:hidden">
        {/* Each its own key: Enter held down on one must not press the other. */}
        {!writes && !(many && !open && canAnswer) || sure || !older && !typed.trim() && (last ? !many || !text : !isAnswered(draft, wait!)) ? null : last ? <Main key="send" icon="arrow-right" disabled={off || !text || older} title="Ctrl+Enter" onClick={() => answer()}>Responder</Main> : <Main key="next" icon="arrow-right" disabled={off || !isAnswered(draft, wait!)} title="Ctrl+Enter" onClick={next}>Próxima</Main>}
        {undo}
        {act?.state === "sent" && act.why.code === "waits_driver" && land.can_start ? <Quiet disabled={off} onClick={() => send({ kind: "again", act: act.id })}>Tentar agora</Quiet> : null}
        {writes && older && last && text ? <Quiet disabled={off} onClick={() => { write({ ...draft, of: wait }); answer(wait); }}>Mandar assim mesmo</Quiet> : null}
        {open && told?.line && act.kind !== "answer" ? <Quiet disabled={off} onClick={() => send({ kind: "stop" }, act)}>Tirar da vez</Quiet> : null}
        {writes && (asks || !wait.questions.length) ? <Quiet disabled={off} onClick={() => setAsks(false)}>Voltar</Quiet> : null}
        {open || !land.can_start ? null : (
          <>
            {state === "failed" ? <Main icon="ant" disabled={off} onClick={() => send({ kind: "start" })}>Tentar de novo{limited?.when}</Main> : null}
            {state === "queued" && ready ? <Main icon="ant" disabled={off} onClick={() => send({ kind: "start" })}>Começar{limited?.when}</Main> : null}
          </>
        )}
        {state === "runs" && land.can_start && !(open && (act.kind === "stop" || told?.line)) ? <OutlineButton icon="x" disabled={off} onClick={oneClick(() => send({ kind: "stop" }))}>Parar</OutlineButton> : null}
        {state === "queued" && ready && !first && !open ? <Quiet disabled={off} onClick={() => send({ kind: "first" })}>Pôr em primeiro</Quiet> : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-[1rem]">{canAnswer && !open && !sure && !writes && wait.questions.length ? <Quiet disabled={off} onClick={() => setAsks(true)}>Outra resposta</Quiet> : null}{children}</div>
    </div>
  );
}
