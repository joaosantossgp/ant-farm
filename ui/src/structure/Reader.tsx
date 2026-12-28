import { useEffect, useMemo, useRef, useState } from "react";

import { Icon } from "@/components/Icon";
import { OutlineButton } from "@/components/OutlineButton";

import { aboutOf, kindOf, linesOf, plain, whenOf, type File } from "./tree";
import { TaskLine } from "./parts";

const MOST = 1500; // lines on the page at once

type Block = { look: "title" | "words" | "code"; text: string };
/** The words of a person apart from the words for the machine: comments and documents read as a page, the rest is quiet. */
function blocks(text: string, name: string): Block[] {
  const out: Block[] = [], put = (look: Block["look"], line: string, glue = "\n") => { const last = out.at(-1); if (last?.look === look && look !== "title") last.text += (last.text && line ? glue : "") + line; else out.push({ look, text: line }); };
  let code = false;
  if (/\.md$/i.test(name)) {
    for (const line of text.split("\n")) {
      if (line.startsWith("```")) { code = !code; continue; }
      const words = line.replace(/\*\*|`/g, "").trim();
      if (code || line.startsWith("|")) put("code", line);
      else if (/^#+ /.test(words)) put("title", words.replace(/^#+ /, ""));
      else if (!words) out.push({ look: "words", text: "" });
      else if (/^([-*]|\d+\.) /.test(words)) out.push({ look: "words", text: words.replace(/^[-*] /, "· ") });
      else put("words", words, " ");
    }
    return out.filter((one) => one.text);
  }
  const hash = /\.(py|ya?ml|toml|txt|sh)$|^[^.]+$|^\./.test(name);
  for (const line of text.split("\n")) {
    const opens = /^\s*(\/\*|<!--|""")/.test(line), alone = hash ? /^\s*#/.test(line) : /^\s*\/\//.test(line), ends = /(\*\/|-->|""")\s*$/.test(line);
    if (code || opens || alone) put("words", line.replace(/^\s*(\/\*+|\*\/|\*(?!\/)|\/\/|<!--|"""|#+!?)?\s*/, "").replace(/\s*(\*\/|-->|""")\s*$/, ""), " ");
    else put("code", line);
    if (!code && opens) code = !(ends && line.trim().length > 3);
    else if (code && ends) code = false;
  }
  return out.filter((one) => one.text.trim());
}

/** One file, only to read. It says first what a person needs, and then the text. */
export function Reader({ file, invented, read, onClose }: { file: File; invented: boolean; read: (path: string) => Promise<string | null>; onClose: () => void }) {
  const [text, setText] = useState<string | null | undefined>(undefined), body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let here = true;
    setText(undefined);
    body.current?.scrollTo(0, 0);
    read(file.path).then((found) => { if (here) setText(found); }, () => { if (here) setText(null); });
    return () => { here = false; };
  }, [file, read]);
  const all = text?.split("\n").length ?? 0, shown = useMemo(() => (text ? blocks(text.split("\n").slice(0, MOST).join("\n"), file.name) : []), [text, file]);
  const facts = [kindOf(file), linesOf(file), `mudou ${whenOf(file.days)}`, ...(file.week > 1 ? [`${file.week} vezes nesta semana`] : [])];
  return (
    <section aria-label={`Ler ${plain(file)}`} className="part sheet flex h-full flex-col border-x border-frame bg-cave">
      <header className="shrink-0 border-b border-rule px-[1.6rem] pb-[1rem] pt-[1.1rem]">
        <div className="flex items-start gap-[1rem]">
          <h2 className="min-w-0 flex-1 truncate text-title font-semibold" title={file.path}>{plain(file)}</h2>
          <OutlineButton icon="x" onClick={onClose} hotkey="Esc">Fechar</OutlineButton>
        </div>
        <p className={`mt-[0.2rem] text-lead ${file.about ? "" : "text-soft"}`}>{aboutOf(file)}</p>
        <p className="mt-[0.5rem] text-note text-soft">{facts.join(" · ")}</p>
        {file.grew ? <p className="mt-[0.35rem] flex items-center gap-[0.5rem] text-note"><Icon name="grew" />Ficou grande demais: passa de 400 linhas</p> : null}
        {file.tasks.map((task) => <TaskLine key={task.id} task={task} className="mt-[0.5rem]" />)}
      </header>
      <div ref={body} tabIndex={0} role="document" className="scroll-thin min-h-0 flex-1 overflow-y-auto px-[1.6rem] py-[1.2rem] outline-offset-[-3px]">
        {text === undefined ? <p className="text-soft">Abrindo…</p> : text === null || text === "" ? <p className="text-soft">{invented ? "Este projeto é inventado: o arquivo não tem texto para ler." : text === "" ? "O arquivo está vazio." : "Não há texto para ler aqui."}</p> : (
          <div className="max-w-[46rem] select-text text-[1.04rem]/[1.65]">
            {shown.map((block, i) => block.look === "title" ? <h3 key={i} className="mb-[0.3rem] mt-[1.1rem] text-name font-semibold first:mt-0">{block.text}</h3>
              : <p key={i} className={`mb-[0.6rem] whitespace-pre-wrap break-words ${block.look === "code" ? "text-[0.94rem]/[1.6] text-faint" : ""}`}>{block.text}</p>)}
            {all > MOST ? <p className="mt-[1rem] text-soft">O arquivo segue por mais {(all - MOST).toLocaleString("pt-BR")} linhas.</p> : null}
          </div>
        )}
      </div>
    </section>
  );
}
