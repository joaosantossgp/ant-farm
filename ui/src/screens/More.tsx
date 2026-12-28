import { Icon, type IconName } from "@/components/Icon";
import { Key } from "@/components/OutlineButton";
import { Sheet } from "@/components/Sheet";
import type { Land } from "@/lib/bridge";
import type { SheetName } from "@/lib/sheet";

type Entry = { name: SheetName; icon: IconName; title: string; says: string; hotkey?: string };
/** What the person can open, by where they are: what belongs to a project is there only in its nest. */
export const entriesOf = (inside: Land | null): Entry[] => [
  ...(inside ? [
    { name: "tasks" as const, icon: "rows" as const, title: "Todas as tarefas", says: "Com as prontas dos últimos 30 dias" },
    { name: "reports" as const, icon: "search" as const, title: "Pesquisas", says: "O que os agentes estudaram, e o que perguntam" },
    ...(inside.driver === "none" ? [] : [{ name: "management" as const, icon: "history" as const, title: "Gestão", says: "Quanto as tarefas levam e gastam" }]),
  ] : []),
  { name: "list", icon: "list", title: "Projetos", says: "Todos, e como está cada um", hotkey: "L" },
  { name: "who", icon: "users", title: "Quem é quem", says: "O que cada formiga faz" },
  { name: "settings", icon: "gear", title: "Do seu jeito", says: "Cores, letra, espaço e onde abrir os pedidos" },
];

/** "Mais": what is seldom opened, with a line of what each is. */
export const More = ({ inside, onOpen }: { inside: Land | null; onOpen: (name: SheetName) => void }) => (
  <Sheet title="Mais" icon="list" beside={inside?.name} walks inner="p-[0.5rem]">
    {entriesOf(inside).map(({ name, icon, title, says, hotkey }) => (
      <button key={name} type="button" onClick={() => onOpen(name)} className="group grid min-h-[max(40px,calc(3rem+0.5rem*var(--air)))] w-full grid-cols-[1.8rem_minmax(0,1fr)_auto] items-center gap-x-[0.5rem] rounded-control px-[0.6rem] text-left -outline-offset-2! hover:bg-wash">
        <Icon name={icon} className="text-soft" />
        <span className="min-w-0"><b className="block font-semibold group-hover:text-hot">{title}</b><small className="block text-note text-soft">{says}</small></span>
        {hotkey ? <Key>{hotkey}</Key> : null}
      </button>
    ))}
  </Sheet>
);
