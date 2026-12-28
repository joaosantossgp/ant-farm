import type { Land } from "@/lib/bridge";
import { agoOf, staleOf, unreadOf, waitOf } from "@/lib/projects";
import { aboutOf, unknownOf, waitingOf } from "@/lib/waiting";

import { Corner } from "./Limits";
import { Empty, Item } from "./NestBar";

const SIGN = { question: "thought", green: "check", stopped: "alert", label: "bell" } as const;
const NAMES = new Intl.ListFormat("pt-BR");

type Props = { projects: Land[]; now: Date; onTask: (project: number, issue: number) => void; onClose: () => void };

/** Everything that waits for the person, in all the projects, and about how long it takes. A click opens the card of the task, where it is answered. */
export function WaitingPanel({ projects, now, onTask, onClose }: Props) {
  const all = waitingOf(projects), unknown = unknownOf(projects);
  return (
    <Corner label="O que espera você" onClose={onClose}>
      <h2 className="flex items-baseline justify-between gap-[0.8rem] text-name font-semibold">O que espera você<small className="text-note font-normal text-soft">{aboutOf(all)}</small></h2>
      {all.length ? <div>{all.map(({ land, wait }) => <Item key={`${land.index} ${wait.issue}`} icon={SIGN[wait.kind]} title={waitOf(wait)} original={wait.original}beside={wait.since ? agoOf(wait.since, now) : "sem data"} note={land.name} onOpen={() => onTask(land.index, wait.issue)} />)}</div>
        : unknown.length < projects.length ? <Empty>Nada espera você agora</Empty> : null}
      {unknown.length ? <p className="border-t border-rule pt-[0.6rem] text-note text-soft" title={unknown.map((land) => `${land.name}: ${[unreadOf(land), staleOf(land, now)].filter(Boolean).join(". ")}`).join("\n")}>{`Nem tudo foi lido em ${NAMES.format(unknown.map(({ name }) => name))}: não se sabe o que mais espera lá`}</p> : null}
    </Corner>
  );
}
