import { Segments } from "@/components/Segments";
import type { Act, Deed, Land } from "@/lib/bridge";
import { agoOf, fromOf, staleOf, unreadOf, waitOf } from "@/lib/projects";
import { isReady, KINDS } from "@/lib/request";
import { aboutOf, keyOf, unknownOf, waitingOf, type Waiting } from "@/lib/waiting";

import { Desk } from "./Desk";
import { Corner } from "./Limits";
import { Empty, Item } from "./NestBar";

const NAMES = new Intl.ListFormat("pt-BR");

type Props = {
  projects: Land[]; now: Date; onTask: (project: number, issue: number) => void; onClose: () => void;
  /** Whether requests open on the "Mesa", and not in their place. */
  desk: boolean; onDesk: () => void;
  /** Which one the "Mesa" opens on. null: the first of its list. */
  first: { project: number; issue: number } | null;
  /** Back to requests in their place, with this one open there. */
  onPlace: (one: Waiting | undefined) => void;
  later: ReadonlySet<string>; onLater: (one: Waiting) => void;
  acts: Act[]; unread: string | null; onAct: (project: number, issue: number, deed: Deed) => Promise<Act>; onAway: (project: number) => void;
};

/** Everything that waits for the person, in all the projects, and about how long it takes: a list whose click opens each in its place, or the "Mesa". */
export function WaitingPanel({ projects, now, onTask, onClose, desk, onDesk, first, onPlace, later, onLater, ...rest }: Props) {
  const all = waitingOf(projects), unknown = unknownOf(projects), ready = all.filter(({ wait }) => isReady(wait)), dark = all.length - ready.length;
  const where = (one?: Waiting) => <Segments label="Onde abrir os pedidos" value={desk ? "desk" : "place"} onChange={(to) => { if (to === "desk" && !desk) onDesk(); else if (to === "place" && desk) onPlace(one); }} options={[{ value: "place", label: "No lugar" }, { value: "desk", label: "Mesa" }]} />;
  const lost = unknown.length ? `Nem tudo foi lido em ${NAMES.format(unknown.map(({ name }) => name))}: não se sabe o que mais espera lá` : null;
  if (desk) return <Desk all={all} lands={projects} now={now} later={later} onLater={onLater} onClose={onClose} unknown={lost} first={all.find(({ land, wait }) => land.index === first?.project && wait.issue === first.issue)} where={where} {...rest} />;
  return (
    <Corner label="O que espera você" onClose={onClose}>
      <div className="flex items-center justify-between gap-[0.8rem]"><h2 className="text-name font-semibold">O que espera você</h2>{where()}</div>
      {all.length ? <p className="text-note text-soft">{[ready.length ? `${ready.length} para decidir, ${aboutOf(ready)}` : "Nenhum pronto para decidir", dark ? `${dark} sem explicação` : ""].filter(Boolean).join(" · ")}</p> : null}
      {all.length ? <div>{all.map((one) => <Item key={keyOf(one)} icon={KINDS[one.wait.questions[0]?.kind ?? one.wait.kind].icon} look={isReady(one.wait) ? "text-need" : undefined} title={waitOf(one.wait)} original={one.wait.original} beside={one.wait.since ? agoOf(one.wait.since, now) : "sem data"} note={`${fromOf(one.land, one.wait)}${isReady(one.wait) ? "" : ", falta explicação"}`} onOpen={() => onTask(one.land.index, one.wait.issue)} />)}</div>
        : unknown.length < projects.length ? <Empty>Nada espera você agora</Empty> : null}
      {lost ? <p className="border-t border-rule pt-[0.6rem] text-note text-soft" title={unknown.map((land) => `${land.name}: ${[unreadOf(land), staleOf(land, now)].filter(Boolean).join(". ")}`).join("\n")}>{lost}</p> : null}
    </Corner>
  );
}
