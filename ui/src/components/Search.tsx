import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

import type { Land } from "@/lib/bridge";
import { best, nowOf, stateOf, tasksOf, underOf, urgent, waitOf, wordsOf, WORKS, type Task } from "@/lib/projects";

import { Icon, type IconName } from "./Icon";
import { Modal } from "./Modal";
import { Key } from "./OutlineButton";

/** Something the page does. `words`: other names it answers to. */
export type PageFunction = { name: string; icon: IconName; words?: string; run: () => void };
type Found = { key: string; title: string; original?: string | null; icon: IconName; look: string; beside: string; go: () => void };

const LOOK = { waits: "text-need", failed: "text-bad", runs: "text-hot", quiet: "", queued: "", done: "" };
const SIGN = { waits: "bell", failed: "alert", runs: "ant", quiet: "nest", queued: "leaf", done: "check" } as const;

type Props = {
  projects: Land[];
  functions: PageFunction[];
  onProject: (index: number) => void;
  onTask: (task: Task) => void;
  onClose: () => void;
};

/** One field that finds projects, tasks, deliveries and what the page does. Arrows choose, Enter goes, Esc closes. */
export function Search({ projects, functions, onProject, onTask, onClose }: Props) {
  const [typed, setTyped] = useState("");
  const [at, setAt] = useState(0);
  const id = useId(), body = useRef<HTMLDivElement>(null);
  const groups = useMemo(() => {
    const functionsOf = (limit: number): Found[] => best(functions, (one) => `${one.name} ${one.words ?? ""}`, typed, limit).map((one) => ({ key: `f${one.name}`, title: one.name, icon: one.icon, look: "", beside: "", go: one.run }));
    if (!typed.trim()) {
      const waiting = projects.filter((land) => land.waits.length).sort(urgent).slice(0, 4);
      return [
        { name: "Esperam você", found: waiting.map((land): Found => ({ key: `w${land.index}`, title: waitOf(land.waits[0]), original: land.waits[0].original, icon: "bell", look: LOOK.waits, beside: land.name, go: () => onProject(land.index) })) },
        { name: "Abrir", found: functionsOf(5) },
      ].filter((group) => group.found.length);
    }
    const tasks = projects.flatMap(tasksOf);
    const task = (one: Task): Found => ({ key: `t${one.land.index}-${one.issue}`, title: one.title, original: one.original, icon: one.state === "runs" && one.work ? WORKS[one.work].icon : SIGN[one.state], look: LOOK[one.state], beside: one.land.name + (one.state === "queued" ? ", na fila" : ""), go: () => onTask(one) });
    return [
      { name: "Projetos", found: best(projects, (land) => land.name, typed, 4).map((land): Found => ({ key: `p${land.index}`, title: land.name, icon: SIGN[stateOf(land)], look: LOOK[stateOf(land)], beside: nowOf(land), go: () => onProject(land.index) })) },
      { name: "Tarefas", found: best(tasks.filter((one) => one.state !== "done"), wordsOf, typed, 5).map(task) },
      { name: "Entregas", found: best(tasks.filter((one) => one.state === "done"), wordsOf, typed, 4).map(task) },
      { name: "Abrir", found: functionsOf(3) },
    ].filter((group) => group.found.length);
  }, [projects, functions, typed, onProject, onTask]);
  const all = groups.flatMap((group) => group.found), chosen = all[Math.min(at, all.length - 1)];
  const go = (found: Found | undefined) => { if (!found) return; onClose(); found.go(); };
  const onKey = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && all.length) {
      event.preventDefault();
      const to = (all.indexOf(chosen) + step + all.length) % all.length;
      setAt(to);
      body.current?.querySelectorAll('[role="option"]')[to]?.scrollIntoView({ block: "nearest" });
    }
    if (event.key === "Enter") { event.preventDefault(); go(chosen); }
  };
  return (
    <Modal label="Procurar" onClose={onClose} onKey={onKey} className="bg-veil">
      <div className="mx-auto mt-[9vh] flex max-h-[82vh] w-[min(46rem,calc(100%-36px))] flex-col overflow-hidden rounded-[1rem] border border-edge bg-cave shadow-panel">
        <label className="flex h-[4rem] shrink-0 items-center gap-[0.8rem] border-b border-rule px-[1.1rem]">
          <Icon name="search" />
          <input
            data-first value={typed} onChange={(event) => { setTyped(event.target.value); setAt(0); body.current?.scrollTo(0, 0); }}
            placeholder="Projeto, tarefa, entrega ou o que abrir" aria-label="Procurar em tudo" autoComplete="off" spellCheck={false}
            role="combobox" aria-expanded aria-controls={`${id}-all`} aria-activedescendant={chosen ? `${id}-${chosen.key}` : undefined} className="min-w-0 flex-1 text-lead outline-none!"
          />
          <Key>Esc</Key>
        </label>
        <div ref={body} id={`${id}-all`} role="listbox" aria-label="Achados" className="scroll-thin min-h-0 overflow-y-auto px-[0.6rem] pb-[0.8rem] pt-[0.4rem]">
          {groups.map((group) => (
            <div key={group.name} role="group" aria-label={group.name}>
              <p className="px-[0.6rem] pb-[0.15rem] pt-[0.5rem] text-note text-soft">{group.name}</p>
              {group.found.map((found) => (
                <div
                  key={found.key} id={`${id}-${found.key}`} role="option" aria-selected={found === chosen}
                  onClick={() => go(found)}
                  onPointerMove={(event) => { if (event.movementX || event.movementY) setAt(all.indexOf(found)); }}
                  className={`flex h-[max(30px,2.6rem)] cursor-pointer items-center gap-[0.7rem] rounded-[0.5rem] px-[0.6rem] ${found === chosen ? "bg-chosen" : ""}`}
                >
                  <Icon name={found.icon} className={found.look} /><span className="min-w-0 flex-1 truncate" title={underOf(found.title, found.original)}>{found.title}</span><span className="max-w-[45%] truncate text-note text-soft">{found.beside}</span>
                </div>
              ))}
            </div>
          ))}
          {all.length ? null : <p className="px-[0.6rem] py-[0.8rem] text-soft">Nada com esse nome</p>}
        </div>
      </div>
    </Modal>
  );
}
