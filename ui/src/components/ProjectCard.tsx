import type { Land } from "@/lib/bridge";
import { agoOf, lastOf, nextOf, nowOf, runningOf, sentBack, shareBasis, shareWords, staleOf, stateOf, underOf, unreadOf, waitOf, weekOf } from "@/lib/projects";

import { Icon, type IconName } from "./Icon";

/** One line: a sign, what it says, and a quiet end. What does not fit is cut, and whole under the pointer. */
function Line({ icon, look = "", original, end, children }: { icon: IconName; look?: string; original?: string | null; end?: string; children: string }) {
  return (
    <p className={`flex items-center gap-[0.5rem] ${look}`}>
      <Icon name={icon} className={look ? "" : "text-soft"} />
      <span className="min-w-0 flex-1 truncate" title={underOf(children, original)}>{children}</span>
      {end ? <span className="font-normal text-soft">{end}</span> : null}
    </p>
  );
}

const Rule = () => <hr className="border-0 border-t border-rule" />;

/** The deliveries of the last 7 days, today last: the more, the larger the ball. One that was not read is a dash. */
function Week({ week }: { week: Land["week"] }) {
  return (
    <span aria-hidden="true" className="flex min-w-0">
      {week.map((day, place) => (
        <span key={place} className="grid h-[1.02rem] w-[1.02rem] min-w-0 place-items-center">
          {day === null ? <i className="h-px w-[0.4rem] bg-faint" /> : (
            <i className={`rounded-full ${day ? (place === week.length - 1 ? "bg-line" : "bg-faint") : "border border-faint"}`} style={{ width: `${day ? 0.34 + 0.11 * Math.min(day, 5) : 0.28}rem`, height: `${day ? 0.34 + 0.11 * Math.min(day, 5) : 0.28}rem` }} />
          )}
        </span>
      ))}
    </span>
  );
}

function Count({ icon, value, name, look }: { icon: IconName; value: number | null; name: string; look: string }) {
  return (
    <span className="flex min-w-[3.3rem] shrink-0 items-center gap-[0.5rem]" title={value === null ? `${name}: não lido` : `${value} ${name}`}>
      <Icon name={icon} className={value ? look : "text-soft"} />
      <b className={value ? "font-semibold" : "font-normal text-soft"}>{value ?? "não lido"}</b>
      <span className="sr-only">{name}</span>
    </span>
  );
}

type Props = {
  land: Land;
  now: Date;
  /** The whole card is this button. */
  onEnter: (index: number) => void;
};

/** What there is to know about a project before going in: beside its nest, few words, never its tasks one by one. Its name is on the land. */
export function ProjectCard({ land, now, onEnter }: Props) {
  const state = stateOf(land), [wait, ...others] = land.waits.filter((one) => !sentBack(one)), unread = unreadOf(land), stale = staleOf(land, now), share = land.spent.week_share, running = runningOf(land), last = lastOf(land, now);
  const about = land.about ?? "Ainda sem descrição";
  return (
    <article aria-label={land.name} className={`part relative grid w-[min(268px,18.6rem)] grid-cols-[minmax(0,1fr)] gap-card-line rounded-[9px] border bg-cave px-[0.85rem] pb-[0.64rem] pt-[0.64rem] ${{ waits: "border-need", failed: "border-bad", runs: "border-frame", quiet: "border-frame" }[state]}`}>
      <p className={`truncate ${land.about ? "" : "text-soft"}`} title={about}>{about}</p>
      {wait ? <Line icon="bell" look="font-semibold text-need" original={wait.original} end={others.length ? `mais ${others.length}` : undefined}>{waitOf(wait)}</Line> : null}
      {land.failed.length ? <Line icon="alert" look="font-semibold text-bad" original={land.failed[0].original} end={land.failed.length > 1 ? `mais ${land.failed.length - 1}` : undefined}>{nowOf({ ...land, waits: [] })}</Line> : null}
      {unread ? <Line icon="alert" look="text-bad">{unread}</Line> : null}
      {stale ? <Line icon="history">{stale}</Line> : null}
      <Rule />
      {land.driver === "none" ? <Line icon="nest">Sem agentes aqui</Line> : null}
      {running === 0 && land.queued === 0 ? null : <div className="flex items-center gap-[0.5rem]">
        {land.driver === "none" ? null : <Count icon="ant" value={running} name="rodando" look="text-hot" />}
        <Count icon="leaf" value={land.queued} name="na fila" look="text-soft" />
        {land.queued === null ? null : <span className="min-w-0 flex-1 truncate text-soft" title={underOf(`${land.driver === "none" ? "Anotada" : "A próxima"}: ${nextOf(land)}`, land.next?.original)}>{nextOf(land)}</span>}
      </div>}
      {land.last ? <Line icon="check" original={land.last.original} end={agoOf(land.last.at, now)}>{land.last.title}</Line> : last === "nada ainda" ? null : <Line icon="check">{`Entregou: ${last}`}</Line>}
      <div className="flex items-center justify-between gap-[0.5rem] text-soft"><Week week={land.week} /><span className="shrink-0">{weekOf(land)}</span></div>
      {share === 0 || (share === null && land.driver === "none") ? null : <div className="flex items-center gap-[0.8rem] text-soft" title={shareBasis(land)}>
        {share !== null ? <span className="h-[2px] flex-1 bg-rule"><i className="block h-full bg-line" style={{ width: `${Math.min(100, share * 100)}%` }} /></span> : null}
        {shareWords(land)}
      </div>}
      <Rule />
      <button type="button" onClick={() => onEnter(land.index)} className="flex items-center justify-between rounded-[9px] pt-[0.1rem] font-semibold after:absolute after:inset-0 after:content-['']">
        Entrar<Icon name="arrow-right" />
      </button>
    </article>
  );
}
