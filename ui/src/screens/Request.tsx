import { useEffect, useState, type ReactNode } from "react";

import { Icon } from "@/components/Icon";
import { Key } from "@/components/OutlineButton";
import { oneClick } from "@/lib/acts";
import { callBridge, type Change, type Picture, type Review } from "@/lib/bridge";
import { checksOf, counted, KINDS, partsOf, reviewOf, type Ask, type Choice, type Tick } from "@/lib/request";

/** Where a request is: the pictures of it are asked for by these. */
export type Of = { project: number; issue: number };

/** A picture of a request, or null while it comes. "gone": it cannot be shown. */
function usePicture({ project, issue }: Of, name: string | null): string | "gone" | null {
  const [found, setFound] = useState<{ name: string; src: string | "gone" } | null>(null);
  useEffect(() => {
    if (!name) return;
    let left = false;
    callBridge("request_picture", { project, issue, name }).then(({ picture }) => { if (!left) setFound({ name, src: picture ?? "gone" }); }, () => { if (!left) setFound({ name, src: "gone" }); });
    return () => { left = true; };
  }, [project, issue, name]);
  return found && found.name === name ? found.src : null;
}

/** The pictures, one at a time: what it is about is lit and the rest is dark, and a click comes near. `beside`: the words are at its side, and not under it. */
function Shots({ of, pictures, beside, className }: { of: Of; pictures: Picture[]; beside: boolean; className: string }) {
  const [at, setAt] = useState(pictures.length - 1), [near, setNear] = useState(false), [ratio, setRatio] = useState(1.6), shot = pictures[at] ?? pictures[0], src = usePicture(of, shot.file);
  const [x, y, w, h] = shot.spot ?? [0.25, 0.25, 0.5, 0.5], scale = Math.min(0.94 / w, 0.94 / h, 4), move = (from: number, size: number) => `${50 - (from + size / 2) * 100 * scale}%`;
  return (
    <figure className={`flex min-h-0 ${beside ? "items-stretch gap-[0.9rem]" : "flex-col gap-[0.4rem]"} ${className}`}>
      <div className="@container-size grid min-h-0 flex-1 place-items-center">
        {src && src !== "gone" ? (
          <button type="button" aria-label={near ? "Ver a foto toda" : "Chegar perto"} aria-pressed={near} onClick={() => setNear(!near)} className={`relative overflow-hidden rounded-control border border-frame ${near ? "cursor-zoom-out" : "cursor-zoom-in"}`} style={{ aspectRatio: ratio, width: `min(100cqw, ${ratio * 100}cqh)` }}>
            <span className="absolute inset-0 origin-top-left transition-transform duration-300" style={near ? { transform: `translate(${move(x, w)}, ${move(y, h)}) scale(${scale})` } : undefined}>
              <img src={src} alt={shot.name ?? "O que o pedido mostra"} onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => setRatio(naturalWidth / naturalHeight || 1.6)} className="h-full w-full" />
              {shot.spot ? <i aria-hidden="true" className={`absolute rounded-control border-2 border-hot shadow-[0_0_0_200vmax_color-mix(in_srgb,var(--color-sky)_62%,transparent)] transition-opacity duration-300 ${near ? "opacity-0" : ""}`} style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }} /> : null}
            </span>
          </button>
        ) : <p role="status" className="text-note text-soft">{src ? "A foto não pôde ser lida" : "Abrindo a foto"}</p>}
      </div>
      <figcaption className={`flex min-h-[24px] items-center gap-x-[0.9rem] text-note text-soft ${beside ? "max-w-[55%] flex-wrap content-center" : "justify-center"}`}>
        {pictures.length > 1 ? pictures.map(({ file, name }, place) => <button key={file} type="button" aria-pressed={place === at} onClick={() => { setAt(place); setNear(false); }} className="min-h-[24px] underline-offset-[3px] hover:text-line aria-pressed:text-hot aria-pressed:underline">{name ?? `Foto ${place + 1}`}</button>) : shot.name}
        {src && src !== "gone" ? <span>Só uma foto. {near ? "Um clique mostra toda" : "Um clique chega perto"}</span> : null}
      </figcaption>
    </figure>
  );
}

/** What a held run changed up to `commit`, asked for when its card opens, and again after each look at GitHub (`at`). null: on its way, or nothing to ask. */
export function useChange(project: number, pr: number | null, commit: string | null, at: string | null): Change | null {
  const [found, setFound] = useState<{ commit: string; change: Change } | null>(null);
  useEffect(() => {
    if (!pr || !commit) return;
    let left = false;
    const show = (change: Change) => { if (!left) setFound({ commit, change }); };
    callBridge("change", { project, pr, commit }).then(show, (error) => show({ parts: null, checks: null, why: String(error) }));
    return () => { left = true; };
  }, [project, pr, commit, at]);
  return found && found.commit === commit ? found.change : null;
}

const TONES: Record<Tick["tone"], string> = { good: "", soft: "text-soft", hot: "text-hot", need: "text-need", bad: "text-bad" };
const Ticked = ({ tick: { tone, icon, says }, why }: { tick: Tick; why?: string | null }) => <p title={[says, why].filter(Boolean).join("\n")} className={`flex min-w-0 items-center gap-[0.5rem] ${TONES[tone]}`}><Icon name={icon} /><span className="truncate">{says}</span></p>;

type Proved = { change: Change; review: Review | null };
/** The proof before the yes, at a glance: each part that changed, with a bar for how much, and whether the checks and the review passed. */
export function Proof({ change, review, commit, tight }: Proved & { commit: string | null; tight: number }) {
  const parts = partsOf(change), most = tight > 1 ? 2 : 4, rest = parts?.slice(most) ?? [];
  return (
    <div role="group" aria-label="O que mudou" className="grid gap-[calc(0.1rem+0.15rem*var(--air))]">
      {parts ? (
        <ul className="grid grid-cols-[minmax(0,auto)_minmax(3rem,1fr)_auto] items-center gap-x-[0.7rem]">
          {parts.slice(0, most).map(({ name, size, share }) => (
            <li key={name} className="contents">
              <span className="truncate" title={name}>{name}</span>
              <span aria-hidden="true" className={`h-[4px] overflow-hidden rounded-full ${share === null ? "" : "bg-rule"}`}>{share === null ? null : <i className="block h-full rounded-full bg-soft" style={{ width: `${share * 100}%` }} />}</span>
              <span className="text-note text-soft">{size}</span>
            </li>
          ))}
        </ul>
      ) : <Ticked tick={{ tone: "bad", icon: "alert", says: "As partes que mudaram não foram lidas" }} why={change.why} />}
      {rest.length ? <p className="truncate text-note text-soft" title={rest.map(({ name }) => name).join(", ")}>e mais {counted(rest.length, "parte")}</p> : null}
      {parts?.some(({ share }) => share === null) ? <p className="text-note text-soft">O tamanho da mudança não foi lido</p> : null}
      <Ticked tick={checksOf(change)} why={change.checks ? null : change.why} />
      <Ticked tick={reviewOf(review, commit)} />
    </div>
  );
}

const ENDS = { green: "passou", failed: "falhou", pending: "ainda roda", skipped: "pulada" };
/** The same under "Detalhes": the files of each part, each check by its name, and what the review found. */
export function ProofWhole({ change, review }: Proved) {
  const lists = [
    ...(partsOf(change) ?? []).map(({ name, files }) => ({ name, lines: files.map(({ path, lines }) => [path, lines ? counted(lines, "linha") : ""]) })),
    { name: "Conferências", lines: (change.checks ?? []).map(({ name, state }) => [name, ENDS[state]]) },
    { name: "O que a revisão achou", lines: (review?.points ?? []).map(({ text, fixed }) => [text, fixed ? "corrigido" : "em aberto"]) },
  ];
  return lists.map(({ name, lines }, place) => (lines.length ? (
    <div key={place}>
      <p className="font-semibold">{name}</p>
      <ul className="text-note text-soft">{lines.map(([text, end], line) => <li key={line} className="flex justify-between gap-[0.8rem]"><span className="min-w-0 select-text wrap-anywhere">{text}</span><span className="shrink-0">{end}</span></li>)}</ul>
    </div>
  ) : null));
}

/** `over`: the name over the text, and not in its line. */
const Row = ({ name, over, children }: { name: string; over: boolean; children: string }) => <div className={over ? "" : "*:inline"} title={children}><dt className="text-note text-soft">{name}{over ? "" : ": "}</dt><dd className="select-text wrap-anywhere">{children}</dd></div>;

/** What a request is, at a glance: the same parts in the same order for every kind. `big`: in the "Mesa", with room.
 * `tight`: how much less room there is, 0 to `TIGHTEST`: the picture gets smaller, then the lines shorter. What is cut is whole under the pointer.
 * `proof`: of one that waits for the yes, right after its pictures. */
export const TIGHTEST = 3;
export function Explained({ ask, of, big, tight, proof }: { ask: Ask; of: Of; big: boolean; tight: number; proof: ReactNode }) {
  const over = big && tight < 2, lines = (
    <dl className={`grid content-center ${big ? "gap-[0.9rem] text-name" : tight === TIGHTEST ? "" : "gap-[calc(0.25rem+0.2rem*var(--air))]"} ${big ? "" : ["", "", "*:line-clamp-2", "*:line-clamp-1"][tight]}`}>
      {ask.what && ask.what !== ask.title ? <Row over={over} name="O que é">{ask.what}</Row> : null}
      {ask.reason && (big || tight < TIGHTEST) ? <Row over={over} name="Por que veio para você">{ask.reason}</Row> : null}
      {ask.changes ? <Row over={over} name="O que muda para você">{ask.changes}</Row> : null}
      <Row over={over} name="Se você não fizer nada">{ask.otherwise}</Row>
    </dl>
  ), shots = ask.pictures.length ? <Shots key={ask.title} of={of} pictures={ask.pictures} beside={!big && tight === TIGHTEST} className={big ? ["h-[clamp(14rem,46vh,34rem)]", "h-[36vh]", "h-[28vh]", "h-[20vh]"][tight] : ["h-[13rem]", "h-[8.5rem]", "h-[7rem]", "h-[4.1rem]"][tight]} /> : null;
  return (
    <>
      <h2 className={`select-text font-semibold wrap-anywhere text-balance ${big ? "text-title" : "text-lead/[1.25]"}`}>{ask.title}</h2>
      {ask.asks ? <p className={`select-text wrap-anywhere ${big ? "text-name" : ""}`}>{ask.asks}</p> : null}
      {big && shots ? <div className={`grid gap-[1.8rem] ${tight < 2 ? "grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]" : "grid-cols-2"}`}>{shots}<div className="grid content-center gap-[0.9rem]">{proof}{lines}</div></div> : <>{shots}{proof}{lines}</>}
    </>
  );
}
/** The kind, what is `beside` it and how long it takes. */
export const KindLine = ({ ask, beside }: { ask: Ask; beside: string[] }) => (
  <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-[0.55rem] text-note"><Icon name={KINDS[ask.kind].icon} className="text-need" /><b className="font-semibold text-need">{KINDS[ask.kind].name}</b><span className="text-soft">{[...beside, ask.time].filter(Boolean).join(" · ")}</span></p>
);

/** What can be clicked: each with what it does, and the recommended one marked, with why. `picked`: the option that is chosen. `of`: where their pictures are. */
export function Choices({ ask, of, picked, big = false, tight = 0, held, after = "", onPick }: { ask: Pick<Ask, "choices" | "why">; of?: Of; picked: string | null; big?: boolean; tight?: number; held: boolean; after?: string; onPick: (choice: Choice) => void }) {
  const drawn = ask.choices.some(({ picture }) => picture);
  return (
    <ul aria-label="O que você pode fazer" className={`grid gap-[0.5rem] ${big && ask.choices.length < 5 ? "auto-cols-fr grid-flow-col gap-[0.8rem]" : big || drawn ? "grid-cols-2" : ""}`}>
      {ask.choices.map((choice, place) => {
        const { does, name, then, picture, recommended } = choice, on = does === "option" && name === picked, brief = !big && tight > 1 && then !== "";
        return (
          <li key={`${does} ${name}`} className="grid">
            <button
              type="button" data-choice title={tight > 1 ? [name, then, recommended && ask.why].filter(Boolean).join("\n") : undefined} aria-pressed={does === "option" ? on : undefined} disabled={held} onClick={oneClick(() => onPick(choice))}
              className={`grid w-full content-start gap-[0.1rem] rounded-control border px-[0.9rem] text-left wrap-anywhere transition-colors enabled:hover:border-line enabled:hover:bg-wash disabled:text-soft aria-pressed:border-hot aria-pressed:bg-chosen ${big ? "py-[0.8rem]" : tight > 1 ? "py-[0.3rem]" : "py-[0.45rem]"} ${recommended ? "border-hot" : "border-edge"}`}
            >
              {picture && of ? <Drawn of={of} name={picture} alt={name} big={big} /> : null}
              <span className="flex items-start justify-between gap-[0.6rem]"><span className={brief ? "line-clamp-2" : ""}><b className={`font-semibold ${big ? "text-name" : ""} ${recommended ? "text-hot" : ""}`}>{name}{does === "go_on" ? after : ""}</b>{brief ? <span className="text-soft">: {then}</span> : null}</span>{on ? <Icon name="check" className="ml-auto mt-[0.15em] shrink-0 text-hot" /> : null}{big ? <Key>{place + 1}</Key> : null}</span>
              {then && !brief ? <span className="text-soft">{then}</span> : null}
              {recommended ? <span className={`text-note ${!big && tight > 1 ? "line-clamp-1" : ""}`}><b className="font-semibold text-hot">Recomendada.</b>{ask.why ? ` ${ask.why}` : ""}</span> : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
function Drawn({ of, name, alt, big }: { of: Of; name: string; alt: string; big: boolean }) {
  const src = usePicture(of, name);
  return src && src !== "gone" ? <img src={src} alt={alt} className={`mb-[0.4rem] w-full rounded-control object-contain ${big ? "h-[clamp(9rem,30vh,22rem)]" : "h-[6.5rem]"}`} /> : <span className="mb-[0.4rem] grid h-[6.5rem] place-items-center text-note text-soft">{src ? "A foto não pôde ser lida" : "Abrindo a foto"}</span>;
}
