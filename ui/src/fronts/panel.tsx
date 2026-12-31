/** "Painel": a card for each front, with its five things in the same places, over the whole window. */
import { factsOf } from "./data";
import { Blocks, CLOSED, Detail, Left, runsLine, Says, stuckLine, waitsLine, type Shown } from "./parts";

export function Panel({ fronts, open, onOpen, loose }: Shown) {
  const chosen = fronts.find(({ id }) => id === open);
  return (
    <div className="flex h-full min-h-0 gap-[0.9rem] p-screen">
      <div className="flex min-w-0 flex-1 flex-col gap-[0.9rem]">
        <div className={`grid min-h-0 flex-1 auto-rows-fr gap-[0.9rem] ${chosen ? "grid-cols-2" : "grid-cols-3"}`}>
          {fronts.map((front) => {
            const facts = factsOf(front), rows = [["Agora", runsLine(facts), "Ninguém trabalhando"], ["Com você", waitsLine(facts), "Nada"], ["Travou", stuckLine(facts), "Não"], ["Depois", facts.next[0] ? <Says icon="leaf">{facts.next[0].title}</Says> : null, "Nada na fila"]] as const;
            return (
              <button key={front.id} type="button" aria-expanded={open === front.id} onClick={() => onOpen(open === front.id ? null : front.id)}
                className={`flex min-h-0 min-w-0 flex-col gap-[0.5rem] overflow-hidden rounded-panel border bg-cave p-panel text-left hover:border-line ${facts.failed.length ? "border-bad" : facts.waits.length ? "border-need" : open === front.id ? "border-hot" : "border-frame"}`}>
                <span className="flex items-baseline justify-between gap-[0.6rem]"><b className="truncate text-name font-semibold">{front.name}</b><Left {...facts} /></span>
                <span className={`shrink-0 truncate ${chosen ? "text-soft" : "text-lead"}`} title={front.gain}>{front.gain}</span>
                <Blocks front={front} className={`shrink-0 ${chosen ? "h-[0.6rem]" : "my-[0.3rem] h-[1rem]"}`} />
                <span className="mt-auto grid gap-[0.35rem]">
                  {facts.closed ? <span className="text-soft">{CLOSED}</span> : rows.slice(0, chosen ? 3 : 4).map(([name, line, none]) => <span key={name} className="grid grid-cols-[4.9rem_minmax(0,1fr)] items-center border-t border-hair pt-[0.35rem]"><small className="text-note text-soft">{name}</small>{line ?? <span className="text-faint">{none}</span>}</span>)}
                </span>
              </button>
            );
          })}
        </div>
        {loose ? <div className="shrink-0 rounded-panel border border-frame bg-cave px-panel py-[0.6rem]">{loose}</div> : null}
      </div>
      {chosen ? <div className="flex w-[27rem] shrink-0 flex-col"><Detail key={chosen.id} front={chosen} onClose={() => onOpen(null)} /></div> : null}
    </div>
  );
}
