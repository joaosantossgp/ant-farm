import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

import type { Land } from "@/lib/bridge";
import { arrange, FILTERS, lastOf, nextOf, nowOf, originalOf, runningOf, shareBasis, shareOf, staleOf, stateOf, underOf, type Filter, type Order } from "@/lib/projects";

import { Icon, type IconName } from "./Icon";
import { Sheet } from "./Sheet";

const CHIPS: { id: Filter; one: string; many: string; look: string }[] = [
  { id: "waits", one: "espera você", many: "esperam você", look: "text-need" },
  { id: "failed", one: "falhou", many: "falharam", look: "text-bad" },
  { id: "runs", one: "rodando", many: "rodando", look: "text-hot" },
  { id: "quiet", one: "quieto", many: "quietos", look: "" },
];
const COLUMNS: { id: Order; words: string }[] = [
  { id: "now", words: "Quem precisa de você" }, { id: "name", words: "Nome" }, { id: "running", words: "Rodando" }, { id: "queued", words: "Na fila" },
  { id: "next", words: "Próxima" }, { id: "last", words: "Última entrega" }, { id: "share", words: "Uso do limite" },
];
const CHIP = "flex h-[max(26px,2.3rem)] items-center gap-[0.45rem] whitespace-nowrap rounded-full border border-frame px-[0.8rem] transition-colors hover:border-line aria-pressed:border-hot aria-pressed:bg-chosen";

/** The sign and the color of how a project is. */
const SIGN = {
  waits: <Icon name="bell" className="text-need" />,
  failed: <Icon name="alert" className="text-bad" />,
  runs: <Icon name="ant" className="text-hot" />,
  quiet: <i className="h-[8px] w-[10px] rounded-full border border-edge" />,
};

type ItemProps = { land: Land; now: Date; starred: boolean; onStar?: (index: number) => void };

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
/** A number with its sign; a zero is quiet, and what was not read is said. */
function Count({ icon, value, name }: { icon: IconName; value: number | null; name: string }) {
  return <span className="flex items-center gap-[0.3rem] tabular-nums" title={value === null ? `${name}: não lido` : `${value} ${name}`}><Icon name={icon} className={value && icon === "ant" ? "text-hot" : ""} />{value ?? "?"}<span className="sr-only">{value === null ? `, ${name} não lido` : ` ${name}`}</span></span>;
}

/** What a project says, with the age of it when GitHub did not answer. */
function Now({ land, now }: { land: Land; now: Date }) {
  const stale = staleOf(land, now);
  return <span className={`flex min-w-0 items-center gap-[0.4rem] ${stateOf(land) === "quiet" ? "text-soft" : ""}`} title={underOf([nowOf(land), stale].filter(Boolean).join(". "), originalOf(land))}>
    <span className="truncate">{nowOf(land)}</span>{stale ? <><Icon name="history" className="text-soft" /><span className="sr-only">{stale}</span></> : null}
  </span>;
}

/** All there is to know of a project in three short lines: how it is, how much runs and waits its turn, and what comes and came. */
function Row({ land, now, starred, onStar }: ItemProps) {
  const share = shareOf(land), known = share ?? (land.driver === "none" ? null : "não medido");
  return (
    <>
      <span className="grid place-items-center">{SIGN[stateOf(land)]}</span>
      <span className={`truncate ${stateOf(land) === "quiet" ? "" : "font-semibold"}`} title={land.name}>{land.name}</span>
      <span className="flex items-center gap-[0.8rem] text-note text-soft"><Count icon="ant" value={runningOf(land)} name="rodando" /><Count icon="leaf" value={land.queued} name="na fila" /></span>
      <Star land={land} on={starred} onStar={onStar} />
      <span className="col-span-3 col-start-2 min-w-0"><Now land={land} now={now} /></span>
      <span className="col-span-3 col-start-2 flex min-w-0 justify-between gap-[0.8rem] text-note text-soft">
        <span className="truncate" title={underOf(nextOf(land), land.next?.original)}>{land.next ? `Próxima: ${land.next.title}` : `Próxima: ${nextOf(land)}`}</span>
        <span className="shrink-0 whitespace-nowrap"><span title="A última entrega"><Icon name="check" className="mr-[0.3em] inline-block align-[-0.25em]" />{lastOf(land, now)}</span>{known ? <span className="ml-[0.8rem] tabular-nums" title={shareBasis(land)}><Icon name="coins" className="mr-[0.3em] inline-block align-[-0.25em]" />{known}</span> : null}</span>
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
};

/** Every project: the field has the focus, the arrows walk, Enter goes in. */
export function ProjectList({ projects, now, stars = [], onStar, onEnter, onNear }: Props) {
  const [typed, setTyped] = useState("");
  const [filter, setFilter] = useState<Filter | null>(null);
  const [sort, setSort] = useState<{ order: Order; back: boolean }>({ order: "now", back: false });
  const [orders, setOrders] = useState(false); // the seven orders are in sight
  const [picked, setPicked] = useState<number | null>(null);
  const id = useId(), field = useRef<HTMLInputElement>(null), body = useRef<HTMLDivElement>(null), walkedAt = useRef(0);
  const shown = useMemo(() => arrange(projects, { typed, filter, ...sort }), [projects, typed, filter, sort]);
  const inHand = shown.some((land) => land.index === picked) ? picked : null; // one that left the list is let go

  useEffect(() => onNear?.(inHand), [inHand]); // eslint-disable-line -- only when it changes, whoever listens
  useEffect(() => () => onNear?.(null), []); // eslint-disable-line -- and let go at the end

  const back = () => { body.current?.scrollTo(0, 0); field.current?.focus({ preventScroll: true }); };
  const walk = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[event.key];
    const place = shown.findIndex((land) => land.index === inHand);
    if (step && shown.length && event.target === field.current) {
      event.preventDefault();
      const to = place < 0 ? (step > 0 ? 0 : shown.length - 1) : Math.max(0, Math.min(shown.length - 1, place + step));
      walkedAt.current = performance.now();
      setPicked(shown[to].index);
      body.current?.querySelectorAll('[role="option"]')[to]?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && event.target === field.current && shown.length) {
      event.preventDefault();
      if (!event.repeat) onEnter(shown[Math.max(0, place)].index);
    }
  };
  const order = COLUMNS.find(({ id }) => id === sort.order)!.words;
  const clear = () => { setTyped(""); setFilter(null); back(); };

  return (
    <Sheet
      title="Projetos" icon="list" first={field} body={body} onKeyDown={walk} inner="pb-[0.4rem]"
      top={<div className="flex shrink-0 flex-col gap-[0.6rem] border-b border-rule px-[1rem] py-[0.7rem]">
        <label className="flex h-field items-center gap-[0.6rem] rounded-control border border-edge px-[0.9rem] focus-within:border-hot">
          <Icon name="search" />
          <input
            ref={field} value={typed} onChange={(event) => { setTyped(event.target.value); setPicked(event.target.value.trim() ? arrange(projects, { typed: event.target.value, filter, ...sort })[0]?.index ?? null : null); body.current?.scrollTo(0, 0); }}
            placeholder="Achar um projeto" aria-label="Achar um projeto" autoComplete="off" spellCheck={false}
            role="combobox" aria-expanded aria-controls={`${id}-all`} aria-activedescendant={inHand === null ? undefined : `${id}-${inHand}`} className="w-full min-w-0 flex-1 outline-none!"
          />
        </label>
        <div className="flex flex-wrap gap-[0.45rem]">
          {CHIPS.map((chip) => ({ ...chip, count: projects.filter(FILTERS[chip.id]).length })).filter(({ id, count }) => count || id !== "failed" || filter === id).map((chip) => (
            <button key={chip.id} type="button" aria-pressed={filter === chip.id} onClick={() => { setFilter(filter === chip.id ? null : chip.id); back(); }} className={CHIP}>
              <b className={`font-semibold tabular-nums ${chip.look}`}>{chip.count}</b>{chip.count === 1 ? chip.one : chip.many}
            </button>
          ))}
        </div>
        <button type="button" aria-expanded={orders} onClick={() => setOrders(!orders)} className="-my-[0.2rem] flex min-h-[24px] items-center gap-[0.4rem] self-start text-note text-soft hover:text-line">
          Em ordem: {order}{sort.back ? ", ao contrário" : ""}<Icon name="caret" className={orders ? "rotate-180" : ""} />
        </button>
        {orders ? <div role="group" aria-label="Pôr em ordem" className="flex flex-wrap gap-[0.45rem]">
          {COLUMNS.map(({ id: order, words }) => {
            const on = sort.order === order;
            return <button key={order} type="button" aria-pressed={on} title={on ? "Pôr ao contrário" : undefined} onClick={() => { setSort({ order, back: on && !sort.back }); body.current?.scrollTo(0, 0); }} className={CHIP}>{words}{on ? <Icon name="caret" className={sort.back ? "rotate-180" : ""} /> : null}</button>;
          })}
        </div> : null}
      </div>}
    >
      <div
        id={`${id}-all`} role="listbox" aria-label="Projetos"
        onMouseDown={(event) => event.preventDefault()} // the field keeps the keyboard while the pointer clicks in the list
        // A list that slides under a still pointer, moved by the arrows, must not take the choice.
        onPointerLeave={() => { if (performance.now() - walkedAt.current > 300) setPicked(null); }}
      >
        {shown.map((land) => {
          const on = land.index === inHand;
          return (
            <div
              key={land.index} id={`${id}-${land.index}`} role="option" aria-selected={on}
              onClick={() => onEnter(land.index)}
              onPointerMove={(event) => { if (event.movementX || event.movementY) setPicked(land.index); }}
              className={`relative grid cursor-pointer grid-cols-[1.5rem_minmax(0,1fr)_auto_auto] items-center gap-x-[0.6rem] px-[1rem] py-[calc(0.25rem+0.2rem*var(--air))] after:absolute after:bottom-0 after:left-[3.1rem] after:right-[1rem] after:h-px after:bg-hair after:content-[''] ${on ? "bg-chosen before:absolute before:inset-y-0 before:left-0 before:w-[2px] before:bg-hot before:content-['']" : ""}`}
            >
              <Row land={land} now={now} starred={stars.includes(land.index)} onStar={onStar} />
            </div>
          );
        })}
      </div>
      {shown.length ? null : (
        <p className="p-[2rem] text-center text-soft">
          {projects.length ? <>{typed.trim() ? "Nada com esse nome" : "Nada"}{filter ? " neste filtro" : ""}.<button type="button" onClick={clear} className="ml-[0.9rem] min-h-[24px] text-hot underline underline-offset-[3px]">Ver todos</button></> : "Nenhum projeto ainda."}
        </p>
      )}
    </Sheet>
  );
}
