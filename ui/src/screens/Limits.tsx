import { useEffect, useRef, type ReactNode } from "react";

import { Icon } from "@/components/Icon";
import { useFocusBack } from "@/components/useFocusBack";
import type { Fit, Land, Lands } from "@/lib/bridge";
import { formatNext } from "@/lib/format";
import { agoOf, nearestOf, percentOf, roomOf, WINDOWS } from "@/lib/projects";

/** One AI whose plan has a limit: today only one. */
export type Plan = { ai: string; limit: Lands["limit"]; usage: Lands["usage"] };
/** An AI that is not connected is not there: neither its program is on this computer nor a run ever said its limit. */
export const plansOf = ({ limit, usage }: Lands): Plan[] => (usage.can || limit.five_hour || limit.seven_day ? [{ ai: "Claude", limit, usage }] : []);

/** From here on a reading says its age wherever it shows. */
const OLD_MS = 15 * 60_000;

/** How much is used, as a line that fills. */
const Gauge = ({ share, className }: { share: number; className: string }) => <span aria-hidden="true" className={`block h-[6px] overflow-hidden rounded-full border border-edge ${className}`}><i className="block h-full bg-hot" style={{ width: `${Math.min(100, share * 100)}%` }} /></span>;

/** The limits of each AI, one line each, always in sight. A click opens the rest. The one nearer its end has the bar, and is the only one there
 * when there is little room (`tight`). */
export function LimitLines({ plans, now, open, tight, onOpen }: { plans: Plan[]; now: Date; open: boolean; tight: boolean; onOpen: () => void }) {
  const about = plans.map(({ ai, limit }) => [`Limite do ${ai}`, ...WINDOWS.map(([window, name]) => `${name}: ${limit[window] ? `${renewsOf(limit[window], now)}, lido ${agoOf(limit[window].at, now)}` : "não lido"}`)].join("\n")).join("\n");
  return (
    <button type="button" aria-expanded={open} title={about} onClick={onOpen} className="grid min-h-control shrink-0 content-center gap-y-[0.2rem] rounded-control border border-edge bg-cave px-control-side transition-colors hover:border-line aria-expanded:border-hot">
      {plans.map(({ ai, limit }) => {
        const near = nearestOf(limit), shown = near === null ? [] : WINDOWS.filter(([window]) => !tight || window === near);
        const at = shown.flatMap(([window]) => limit[window] && !limit[window].over ? limit[window].at : []).sort((a, b) => Date.parse(a) - Date.parse(b))[0], ago = at && now.getTime() - Date.parse(at) >= OLD_MS ? agoOf(at, now) : null;
        return (
          <span key={ai} className="flex items-center gap-[0.55rem] whitespace-nowrap">
            <Icon name="coins" className="text-soft" /><span className={tight && plans.length === 1 ? "sr-only" : ""}>{ai}</span>
            {near === null ? <span className="text-soft">não lido</span> : shown.map(([window, name]) => {
              const fit = limit[window];
              return (
                <span key={window} className="flex items-center gap-[0.45rem] not-first:ml-[0.2rem]">
                  <span className="text-soft">{name}</span>
                  {window === near && !tight ? <Gauge share={fit!.share} className="w-[4.2rem]" /> : null}
                  {fit && !fit.over ? <b className="font-semibold tabular-nums">{percentOf(fit.share)}</b> : <span className="text-soft">não lido</span>}
                </span>
              );
            })}
            {!ago ? null : tight ? <span className="text-soft"><Icon name="history" /><span className="sr-only">{ago}</span></span> : <span className="text-note text-soft">{ago}</span>}
          </span>
        );
      })}
    </button>
  );
}

/** How many more tasks fit in what is left of each window. */
export function Room({ limit }: { limit: Lands["limit"] }) {
  const { lines, basis } = roomOf(limit);
  return <div>{lines.map(({ says, known }) => <p key={says} className={known ? "" : "text-soft"}>{says}</p>)}{basis ? <p className="text-note text-soft">{basis}</p> : null}</div>;
}

/** When the window renews, or why that is not known. */
export const renewsOf = (fit: Fit, now: Date) => (fit.over ? "virou depois da última leitura" : fit.resets ? `renova ${formatNext(fit.resets, now)}` : "renovação não lida");

function Window({ name, fit, now }: { name: string; fit: Fit | null; now: Date }) {
  return (
    <div className="grid grid-cols-[5.4rem_minmax(0,1fr)_3.4rem] items-center gap-x-[0.7rem]">
      <span>{name}</span>
      {fit && !fit.over ? <Gauge share={fit.share} className="w-full" /> : <span className="h-px bg-rule" />}
      <b className={`text-right font-semibold tabular-nums ${fit && !fit.over ? "" : "text-soft"}`}>{fit && !fit.over ? percentOf(fit.share) : "?"}</b>
      <small className="col-span-2 col-start-2 text-note text-soft">{fit ? renewsOf(fit, now) : "não lido"}</small>
    </div>
  );
}

const Line = ({ name, children }: { name: string; children: string }) => <p className="flex min-h-[1.9rem] items-center gap-[0.7rem]"><span className="min-w-0 flex-1 truncate" title={name}>{name}</span><span className="text-soft tabular-nums">{children}</span></p>;
const SHOWN = 6;
const aboutOf = (share: number) => (share < 0.01 ? percentOf(share) : `cerca de ${percentOf(share)}`);

/** What each project used of the week. One where no agent works alone uses nothing by itself, and is not there. */
function Users({ projects, week }: { projects: Land[]; week: Fit }) {
  const all = projects.filter(({ driver }) => driver !== "none"), used = all.filter(({ spent }) => spent.week_share).sort((a, b) => b.spent.week_share! - a.spent.week_share!);
  const unknown = all.filter(({ spent }) => spent.week_share === null).length, rest = week.share - used.reduce((sum, { spent }) => sum + spent.week_share!, 0);
  const others = used.slice(SHOWN).reduce((sum, { spent }) => sum + spent.week_share!, 0);
  if (!all.length) return null;
  return (
    <div className="border-t border-rule pt-[0.4rem]">
      {used.slice(0, SHOWN).map((land) => <Line key={land.index} name={land.name}>{aboutOf(land.spent.week_share!)}</Line>)}
      {others ? <Line name={`Outros ${used.length - SHOWN} projetos`}>{aboutOf(others)}</Line> : null}
      {used.length && rest >= 0.005 ? <Line name={unknown ? "O resto" : "Fora destes projetos"}>{aboutOf(rest)}</Line> : null}
      {unknown ? <p className="text-note text-soft">{unknown === 1 ? "1 projeto ainda não medido" : `${unknown} projetos ainda não medidos`}</p> : null}
    </div>
  );
}

/** A panel under the header, at the right. Esc or a click outside closes it. */
export function Corner({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useFocusBack(ref);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      const on = event.target instanceof Element ? event.target : null;
      if (!ref.current?.contains(on) && !on?.closest('[aria-expanded="true"]')) onClose();
    };
    window.addEventListener("pointerdown", outside, true);
    return () => window.removeEventListener("pointerdown", outside, true);
  });
  return (
    <section
      ref={ref} tabIndex={-1} aria-label={label} onKeyDown={(event) => { if (event.key !== "Escape") return; event.preventDefault(); event.stopPropagation(); onClose(); }}
      className="part scroll-thin absolute right-screen top-[calc(22px+var(--spacing-control))] z-20 flex max-h-[calc(100%-36px-var(--spacing-control))] w-[25rem] max-w-[calc(100%-36px)] flex-col gap-[0.7rem] overflow-y-auto rounded-panel border border-frame bg-cave p-panel shadow-panel outline-none! transition-[opacity,translate] starting:translate-y-[8px] starting:opacity-0"
    >
      {children}
    </section>
  );
}

type Props = { plans: Plan[]; projects: Land[]; now: Date; onAsk: () => void; onClose: () => void };

/** All there is to know of each limit, under its line. */
export function LimitPanel({ plans, projects, now, onAsk, onClose }: Props): ReactNode {
  return (
    <Corner label="Limite" onClose={onClose}>
      {plans.map(({ ai, limit, usage }) => {
        const { five_hour: short, seven_day: week } = limit;
        const at = [short, week].flatMap((fit) => fit?.at ?? []).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1);
        return (
          <div key={ai} className="grid gap-[0.7rem]">
            <h2 className="flex items-baseline justify-between gap-[0.8rem] text-name font-semibold">{ai}<small className="text-note font-normal text-soft">{at ? `lido ${agoOf(at, now)}` : "ainda não lido"}</small></h2>
            <Window name="5 horas" fit={short} now={now} />
            <Window name="Semana" fit={week} now={now} />
            {week && !week.over ? <Users projects={projects} week={week} /> : null}
            <div className="border-t border-rule pt-[0.6rem]"><Room limit={limit} /></div>
            {usage.failed ? <p role="alert" title={usage.failed} className="flex items-center gap-[0.5rem] text-note text-bad"><Icon name="alert" />O {ai} não respondeu</p> : null}
            {usage.can ? <button type="button" aria-disabled={usage.reading} onClick={usage.reading ? undefined : onAsk} className="min-h-[24px] justify-self-start text-hot underline underline-offset-[3px] aria-disabled:cursor-default aria-disabled:text-soft aria-disabled:no-underline"><span aria-live="polite">{usage.reading ? "Lendo, leva uns 10 segundos" : "Ler agora"}</span></button> : null}
          </div>
        );
      })}
    </Corner>
  );
}
