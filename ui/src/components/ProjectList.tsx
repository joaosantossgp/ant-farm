import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

import type { Land } from "@/lib/bridge";
import { arrange, FILTERS, lastOf, nextOf, nowOf, originalOf, runningOf, shareBasis, shareOf, staleOf, stateOf, underOf, type Filter, type Order } from "@/lib/projects";

import { Hill } from "./Hill";
import { Icon } from "./Icon";
import { Key } from "./OutlineButton";
import { Segments } from "./Segments";
import { useFocusBack } from "./useFocusBack";

const CHIPS: { id: Filter; one: string; many: string; look: string }[] = [
  { id: "waits", one: "espera você", many: "esperam você", look: "text-need" },
  { id: "failed", one: "falhou", many: "falharam", look: "text-bad" },
  { id: "runs", one: "rodando", many: "rodando", look: "text-hot" },
  { id: "quiet", one: "quieto", many: "quietos", look: "" },
];
const COLUMNS: { id: Order; words: string; look?: string }[] = [
  { id: "name", words: "Projeto", look: "col-span-2" },
  { id: "now", words: "Agora" },
  { id: "running", words: "Rodando", look: "flex-row-reverse" },
  { id: "queued", words: "Na fila", look: "flex-row-reverse" },
  { id: "next", words: "Próxima", look: "pl-[0.9rem]" },
  { id: "last", words: "Entregou" },
  { id: "share", words: "Limite", look: "flex-row-reverse" },
];
const GRID = "grid grid-cols-[1.6rem_minmax(6.6rem,0.8fr)_2.3rem_minmax(11rem,1.8fr)_5.4rem_4.6rem_minmax(9rem,1.45fr)_7rem_6.6rem] items-center gap-x-[0.65rem] pl-[1rem] pr-[1.1rem]";

/** The sign and the color of how a project is. */
const SIGN = {
  waits: <Icon name="bell" className="text-need" />,
  failed: <Icon name="alert" className="text-bad" />,
  runs: <Icon name="ant" className="text-hot" />,
  quiet: <i className="h-[8px] w-[10px] rounded-full border border-edge" />,
};

/** `most`: the largest share of all, which fills the bar. */
type ItemProps = { land: Land; now: Date; starred: boolean; most: number; onStar?: (index: number) => void };

/** At the center of the land, or not. Quiet when not, and a click changes it without going in. */
function Star({ land, on, onStar }: { land: Land; on: boolean; onStar?: (index: number) => void }) {
  if (!onStar) return on ? <span className="grid place-items-center" title="No centro do terreno"><Icon name="star" /><span className="sr-only">, no centro</span></span> : <span />;
  return (
    <button
      type="button" tabIndex={-1} aria-pressed={on} aria-label={`${land.name} no centro do terreno`} title={on ? "Tirar do centro do terreno" : "Pôr no centro do terreno"}
      onClick={(event) => { event.stopPropagation(); onStar(land.index); }}
      className={`grid h-[max(24px,2.1rem)] w-[max(24px,2.1rem)] place-items-center rounded-[0.5rem] hover:bg-wash ${on ? "text-line" : "text-line/42 hover:text-line"}`}
    >
      <Icon name="star" />
    </button>
  );
}
/** A number; a zero is quiet, and what was not read is said. */
function Count({ value }: { value: number | null }) {
  return <span className={`text-right tabular-nums ${value ? "" : "text-faint"}`}>{value ?? "não lido"}</span>;
}

/** What a project says in a row or a card, with the age of it when GitHub did not answer. */
function Now({ land, now }: { land: Land; now: Date }) {
  const stale = staleOf(land, now);
  return <span className={`flex min-w-0 items-center gap-[0.4rem] ${stateOf(land) === "quiet" ? "text-soft" : ""}`} title={underOf([nowOf(land), stale].filter(Boolean).join(". "), originalOf(land))}>
    <span className="truncate">{nowOf(land)}</span>{stale ? <><Icon name="history" className="text-soft" /><span className="sr-only">{stale}</span></> : null}
  </span>;
}

function Row({ land, now, starred, most, onStar }: ItemProps) {
  const share = shareOf(land), used = land.spent.week_share;
  return (
    <>
      <span className="grid place-items-center">{SIGN[stateOf(land)]}</span>
      <span className={`truncate ${stateOf(land) === "quiet" ? "" : "font-semibold"}`} title={land.name}>{land.name}</span>
      <Star land={land} on={starred} onStar={onStar} />
      <Now land={land} now={now} />
      <Count value={runningOf(land)} />
      <Count value={land.queued} />
      <span className={`truncate pl-[0.9rem] ${land.next ? "text-soft" : "text-faint"}`} title={underOf(nextOf(land), land.next?.original)}>{nextOf(land)}</span>
      <span className="truncate text-soft">{lastOf(land, now)}</span>
      <span className="flex items-center justify-end gap-[0.6rem]" title={share === null && land.driver === "none" ? undefined : shareBasis(land)}>
        {used ? <span className="flex w-[3rem] justify-end"><i className="h-[2px] bg-line" style={{ width: `${(used / most) * 100}%` }} /></span> : null}
        <span className={`tabular-nums ${used ? "" : "text-faint"}`}>{share ?? (land.driver === "none" ? "" : "não medido")}</span>
      </span>
    </>
  );
}

function CardOf({ land, now, starred, onStar }: ItemProps) {
  const state = stateOf(land), running = runningOf(land), share = shareOf(land);
  const counts = [running === null ? "agentes não lidos" : running && `${running} rodando`, land.queued === null ? "fila não lida" : land.queued && `${land.queued} na fila`].filter(Boolean).join(" · ") || lastOf(land, now);
  return (
    <>
      <Hill state={state} running={land.running.length} seed={land.index} />
      <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] content-center gap-[0.15rem]">
        <span className="flex h-[2.1rem] items-center gap-[0.4rem] text-name">
          <span className="grid h-[1.5em] w-[1.5em] shrink-0 place-items-center">{SIGN[state]}</span>
          <span className={`truncate ${state === "quiet" ? "" : "font-semibold"}`} title={land.name}>{land.name}</span>
          <span className="ml-auto"><Star land={land} on={starred} onStar={onStar} /></span>
        </span>
        <Now land={land} now={now} />
        <span className="flex justify-between gap-[0.5rem] text-note text-soft"><span className="truncate">{counts}</span>{land.spent.week_share ? <span className="tabular-nums" title={shareBasis(land)}>{share}</span> : null}</span>
      </span>
    </>
  );
}

type Props = {
  projects: Land[];
  now: Date;
  /** The `index` of the projects with a star. */
  stars?: readonly number[];
  onStar?: (index: number) => void;
  onEnter: (index: number) => void;
  /** The project in hand, to light it on the land; null: none. */
  onNear?: (index: number | null) => void;
  onClose: () => void;
};

/** Every project, in rows or cards, over the land: the field has the focus, the arrows walk, Enter goes in, Esc closes. It places itself in the holder around it. */
export function ProjectList({ projects, now, stars = [], onStar, onEnter, onNear, onClose }: Props) {
  const [typed, setTyped] = useState("");
  const [filter, setFilter] = useState<Filter | null>(null);
  const [sort, setSort] = useState<{ order: Order; back: boolean }>({ order: "now", back: false });
  const [cards, setCards] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const id = useId(), field = useRef<HTMLInputElement>(null), body = useRef<HTMLDivElement>(null), walkedAt = useRef(0);
  const shown = useMemo(() => arrange(projects, { typed, filter, ...sort }), [projects, typed, filter, sort]);
  const most = Math.max(...projects.map((land) => land.spent.week_share ?? 0));
  const inHand = shown.some((land) => land.index === picked) ? picked : null; // one that left the list is let go

  useFocusBack(field);
  useEffect(() => onNear?.(inHand), [inHand]); // eslint-disable-line -- only when it changes, whoever listens
  useEffect(() => () => onNear?.(null), []); // eslint-disable-line -- and let go at the end

  const back = () => { body.current?.parentElement?.scrollTo(0, 0); field.current?.focus({ preventScroll: true }); };
  const walk = (event: KeyboardEvent) => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); return onClose(); }
    const across = cards && body.current ? getComputedStyle(body.current).gridTemplateColumns.split(" ").length : 1;
    const step = { ArrowDown: across, ArrowUp: -across, PageDown: 10 * across, PageUp: -10 * across, ...(across > 1 && !typed ? { ArrowRight: 1, ArrowLeft: -1 } : {}) }[event.key];
    const place = shown.findIndex((land) => land.index === inHand);
    if (step && shown.length && event.target === field.current) {
      event.preventDefault();
      const to = place < 0 ? (step > 0 ? 0 : shown.length - 1) : Math.max(0, Math.min(shown.length - 1, place + step));
      walkedAt.current = performance.now();
      setPicked(shown[to].index);
      body.current?.children[to]?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && event.target === field.current && shown.length) {
      event.preventDefault();
      onEnter(shown[Math.max(0, place)].index);
    }
  };
  const clear = () => { setTyped(""); setFilter(null); back(); };

  return (
    <section
      aria-label="Lista de projetos"
      onKeyDown={walk}
      tabIndex={-1} // a click on a blank part keeps the keys here
      className="part absolute left-screen top-[calc(22px+var(--spacing-control))] z-10 flex max-h-[calc(100%-36px-var(--spacing-control))] w-[min(74rem,calc(100%-420px))] min-w-[min(66rem,calc(100%-36px))] flex-col overflow-hidden rounded-panel border border-frame bg-cave shadow-panel outline-none! transition-[opacity,translate] duration-200 starting:-translate-x-[22px] starting:opacity-0 max-[1250px]:w-[calc(100%-36px)]"
    >
      <div className="flex items-center gap-[0.6rem] pb-[0.7rem] pl-[1rem] pr-[0.9rem] pt-[0.9rem]">
        <label className="flex h-field max-w-[20rem] flex-1 items-center gap-[0.6rem] rounded-control border border-edge px-[0.9rem] focus-within:border-hot">
          <Icon name="search" />
          <input
            ref={field} value={typed} onChange={(event) => { setTyped(event.target.value); setPicked(event.target.value.trim() ? arrange(projects, { typed: event.target.value, filter, ...sort })[0]?.index ?? null : null); body.current?.parentElement?.scrollTo(0, 0); }}
            placeholder="Achar um projeto" aria-label="Achar um projeto" autoComplete="off" spellCheck={false}
            role="combobox" aria-expanded aria-controls={`${id}-all`} aria-activedescendant={inHand === null ? undefined : `${id}-${inHand}`} className="w-full min-w-0 flex-1 outline-none!"
          />
        </label>
        <div className="flex gap-[0.45rem]">
          {CHIPS.map((chip) => ({ ...chip, count: projects.filter(FILTERS[chip.id]).length })).filter(({ id, count }) => count || id !== "failed" || filter === id).map((chip) => (
            <button key={chip.id} type="button" aria-pressed={filter === chip.id} onClick={() => { setFilter(filter === chip.id ? null : chip.id); back(); }} className="flex h-[2.6rem] items-center gap-[0.5rem] whitespace-nowrap rounded-full border border-frame px-[0.9rem] transition-colors hover:border-line aria-pressed:border-hot aria-pressed:bg-chosen">
              <b className={`font-semibold tabular-nums ${chip.look}`}>{chip.count}</b>{chip.count === 1 ? chip.one : chip.many}
            </button>
          ))}
        </div>
        <div className="ml-auto">
          <Segments label="Como mostrar" value={cards ? "cards" : "rows"} onChange={(value) => { setCards(value === "cards"); back(); }} options={[{ value: "rows", label: <Icon name="rows" />, name: "Em linhas" }, { value: "cards", label: <Icon name="grid" />, name: "Em cartões" }]} />
        </div>
        <button type="button" aria-label="Fechar" onClick={onClose} className="flex h-[2.6rem] items-center gap-[0.45rem] rounded-control px-[0.4rem] text-soft hover:text-line"><Icon name="x" /><Key>Esc</Key></button>
      </div>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-scroll pb-[0.6rem]">
        {cards ? null : (
          <div className={`${GRID} sticky top-0 z-10 h-[max(24px,2.3rem)] border-b border-rule bg-cave text-note text-soft`}>
            <span />
            {COLUMNS.map(({ id: order, words, look = "" }) => {
              const on = sort.order === order;
              return (
                <button key={order} type="button" title={`Pôr em ordem: ${words}`} onClick={() => { setSort({ order, back: on && !sort.back }); back(); }} className={`flex h-[max(24px,2.3rem)] items-center gap-[0.2rem] whitespace-nowrap -outline-offset-2! hover:text-line ${on ? "text-line" : ""} ${look}`}>
                  {words}{on ? <><Icon name="caret" className={`h-[0.85em]! w-[0.85em]! ${sort.back ? "rotate-180" : ""}`} /><span className="sr-only">{sort.back ? ", ao contrário" : ", em ordem"}</span></> : null}
                </button>
              );
            })}
          </div>
        )}
        <div
          ref={body} id={`${id}-all`} role="listbox" aria-label="Projetos"
          className={cards ? "grid grid-cols-[repeat(auto-fill,minmax(min(20rem,100%),1fr))] content-start gap-[0.7rem] pb-[1rem] pl-[1rem] pr-[0.6rem] pt-[0.3rem]" : ""}
          // A list that slides under a still pointer, moved by the arrows, must not take the choice.
          onPointerLeave={() => { if (performance.now() - walkedAt.current > 300) setPicked(null); }}
        >
          {shown.map((land) => {
            const item = { land, now, starred: stars.includes(land.index), most, onStar }, state = stateOf(land), on = land.index === inHand;
            return (
              <div
                key={land.index} id={`${id}-${land.index}`} role="option" aria-selected={on}
                onClick={() => onEnter(land.index)}
                onPointerMove={(event) => { if (event.movementX || event.movementY) setPicked(land.index); }}
                className={cards
                  ? `flex h-hill-card cursor-pointer scroll-mb-[0.6rem] items-center gap-[0.3rem] rounded-[0.8rem] border py-[0.6rem] pl-[0.3rem] pr-[0.8rem] ${on ? "bg-chosen" : ""} ${state === "waits" ? (on ? "border-need" : "border-[color-mix(in_srgb,var(--color-need)_60%,transparent)]") : on ? "border-hot" : "border-rule"}`
                  : `${GRID} relative h-row cursor-pointer scroll-mb-[0.6rem] scroll-mt-[2.8rem] whitespace-nowrap after:absolute after:bottom-0 after:left-[3.3rem] after:right-[1.1rem] after:h-px after:bg-hair after:content-[''] ${on ? "bg-chosen before:absolute before:inset-y-0 before:left-0 before:w-[2px] before:bg-hot before:content-['']" : ""}`}
              >
                {cards ? <CardOf {...item} /> : <Row {...item} />}
              </div>
            );
          })}
        </div>
        {shown.length ? null : (
          <p className="p-[2.6rem] text-center text-soft">
            {projects.length ? <>{typed.trim() ? "Nada com esse nome" : "Nada"}{filter ? " neste filtro" : ""}.<button type="button" onClick={clear} className="ml-[0.9rem] min-h-[24px] text-hot underline underline-offset-[3px]">Ver todos</button></> : "Nenhum projeto ainda."}
          </p>
        )}
      </div>
    </section>
  );
}
