import { useEffect, useState, type ReactNode } from "react";

import { Icon } from "@/components/Icon";
import { Key } from "@/components/OutlineButton";
import { oneClick } from "@/lib/acts";
import { callBridge, type Picture } from "@/lib/bridge";
import { gapsOf, KINDS, type Ask, type Choice } from "@/lib/request";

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

/** The pictures, one at a time: what it is about is lit and the rest is dark, and a click comes near. */
function Shots({ of, pictures, className }: { of: Of; pictures: Picture[]; className: string }) {
  const [at, setAt] = useState(pictures.length - 1), [near, setNear] = useState(false), [ratio, setRatio] = useState(1.6), shot = pictures[at] ?? pictures[0], src = usePicture(of, shot.file);
  const [x, y, w, h] = shot.spot ?? [0.25, 0.25, 0.5, 0.5], scale = Math.min(0.94 / w, 0.94 / h, 4), move = (from: number, size: number) => `${50 - (from + size / 2) * 100 * scale}%`;
  return (
    <figure className={`flex min-h-0 flex-col gap-[0.4rem] ${className}`}>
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
      <figcaption className="flex min-h-[24px] items-center justify-center gap-[0.9rem] text-note text-soft">
        {pictures.length > 1 ? pictures.map(({ file, name }, place) => <button key={file} type="button" aria-pressed={place === at} onClick={() => { setAt(place); setNear(false); }} className="min-h-[24px] underline-offset-[3px] hover:text-line aria-pressed:text-hot aria-pressed:underline">{name ?? `Foto ${place + 1}`}</button>) : shot.name}
        {src && src !== "gone" ? <span>{near ? "Clique para ver toda" : "Clique para chegar perto"}</span> : null}
      </figcaption>
    </figure>
  );
}

const Row = ({ name, children }: { name: string; children: ReactNode }) => <div><dt className="text-note text-soft">{name}</dt><dd className="select-text wrap-anywhere">{children}</dd></div>;

/** What a request is, at a glance: the same parts in the same order for every kind. `big`: in the "Mesa", with room. `note`: what goes under the kind.
 * `tight`: how much less room there is, 0 to 2: the picture gets smaller, then the lines shorter. */
export function Explained({ ask, of, big, tight, children }: { ask: Ask; of: Of; big: boolean; tight: number; children?: ReactNode }) {
  const lines = (
    <dl className={`grid content-center ${big ? "gap-[0.9rem] text-name" : "gap-[calc(0.35rem+0.2rem*var(--air))]"} ${tight > 1 ? "[&_dd]:line-clamp-2" : ""}`}>
      {ask.what && ask.what !== ask.title ? <Row name="O que é">{ask.what}</Row> : null}
      <Row name="Por que veio para você">{ask.reason}</Row>
      {ask.changes ? <Row name="O que muda para você">{ask.changes}</Row> : null}
      <Row name="Se você não fizer nada">{ask.otherwise}</Row>
      {children}
    </dl>
  ), shots = ask.pictures.length ? <Shots key={ask.title} of={of} pictures={ask.pictures} className={big ? "h-[clamp(14rem,46vh,34rem)]" : tight ? "h-[8rem]" : "h-[13rem]"} /> : null;
  return (
    <>
      <h3 className={`select-text font-semibold wrap-anywhere text-balance ${big ? "text-title" : tight ? "text-lead/[1.25]" : "text-[1.5rem]/[1.25]"}`}>{ask.title}</h3>
      {ask.gaps.length ? <p className="flex items-start gap-[0.55rem] rounded-control border border-need px-[0.8rem] py-[0.5rem]"><Icon name="alert" className="mt-[0.1em] shrink-0 text-need" /><span><b className="font-semibold">Ainda não dá para decidir.</b> Ninguém explicou {gapsOf(ask.gaps)}.</span></p> : null}
      {big && shots ? <div className="grid grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)] gap-[1.8rem]">{shots}{lines}</div> : <>{shots}{lines}</>}
    </>
  );
}
/** The kind, from whom and how long it takes. */
export const KindLine = ({ ask, project, since }: { ask: Ask; project: string; since: string }) => (
  <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-[0.55rem] text-note"><Icon name={KINDS[ask.kind].icon} className="text-need" /><b className="font-semibold text-need">{KINDS[ask.kind].name}</b><span className="text-soft">{[project, since, ask.time].filter(Boolean).join(" · ")}</span></p>
);

/** What can be clicked: each with what it does, and the recommended one lit, with why. `picked`: the ones that are chosen and not sent. */
export function Choices({ ask, of, picked, big, tight, held, after = "", onPick }: { ask: Ask; of: Of; picked: string | null; big: boolean; tight: number; held: boolean; after?: string; onPick: (choice: Choice) => void }) {
  const drawn = ask.choices.some(({ picture }) => picture);
  return (
    <ul aria-label="O que você pode fazer" className={`grid gap-[0.5rem] ${big && ask.choices.length < 5 ? "auto-cols-fr grid-flow-col gap-[0.8rem]" : big || drawn ? "grid-cols-2" : ""}`}>
      {ask.choices.map((choice, place) => {
        const { does, name, then, picture, recommended } = choice, on = does === "option" && name === picked;
        return (
          <li key={`${does} ${name}`} className="grid">
            <button
              type="button" data-choice aria-pressed={does === "option" ? on : undefined} disabled={held} onClick={oneClick(() => onPick(choice))}
              className={`grid w-full content-start gap-[0.1rem] rounded-control border px-[0.9rem] text-left wrap-anywhere transition-colors enabled:hover:border-line enabled:hover:bg-wash disabled:text-soft aria-pressed:border-hot aria-pressed:bg-chosen ${big ? "py-[0.8rem]" : "py-[0.45rem]"} ${recommended ? "border-hot bg-chosen" : "border-edge"}`}
            >
              {picture ? <Drawn of={of} name={picture} alt={name} big={big} /> : null}
              <span className="flex items-start justify-between gap-[0.6rem]"><b className={`font-semibold ${big ? "text-name" : ""} ${recommended ? "text-hot" : ""}`}>{name}{does === "go_on" ? after : ""}</b>{big ? <Key>{place + 1}</Key> : null}</span>
              <span className={`text-soft ${tight > 1 ? "line-clamp-1" : ""}`}>{then}</span>
              {recommended ? <span className={`text-note ${tight > 1 ? "line-clamp-1" : ""}`}><b className="font-semibold text-hot">Recomendada.</b>{ask.why ? ` ${ask.why}` : ""}</span> : null}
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
