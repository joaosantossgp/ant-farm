import { useState } from "react";

import { OutlineButton } from "@/components/OutlineButton";
import { Segments } from "@/components/Segments";
import { Setting } from "@/components/Settings";
import { callBridge } from "@/lib/bridge";

/** In the settings: whether the app keeps its own failures, and the way to delete the ones it kept. */
export function KeptFailures({ keeps, onChange }: { keeps: boolean; onChange: (keeps: boolean) => void }) {
  const [said, setSaid] = useState<{ words: string; why?: string } | null>(null);
  const clear = () => void callBridge("delete_failures", {}).then(() => setSaid({ words: "Apagadas" }), (error) => setSaid({ words: "Não deu para apagar", why: String(error) }));
  return (
    <>
      <Setting name="Falhas do app"><Segments label="Falhas do app" value={keeps ? "yes" : "no"} onChange={(value) => onChange(value === "yes")} options={[{ value: "yes", label: "Guardar" }, { value: "no", label: "Não guardar" }]} /></Setting>
      <Setting name="Falhas já guardadas">
        <span className="flex items-center gap-[0.8rem]"><span role="status" title={said?.why} className={said?.why ? "text-bad" : "text-soft"}>{said?.words}</span><OutlineButton onClick={clear}>Apagar</OutlineButton></span>
      </Setting>
      <p className="text-note text-soft">Só neste computador: onde o app falhou e quantas vezes, sem nenhum texto dos seus projetos.</p>
    </>
  );
}
