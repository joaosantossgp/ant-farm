import type { Body } from "@/scene/types";

export type State = "queued" | "runs" | "waits" | "failed" | "done";
export type Task = { id: number; title: string; part: string; state: State; work?: Body; minutes?: number; /** What is asked, or why it stopped. */ why?: string; /** It waits for this other task: both touch the same part. */ after?: number };
export type Front = { id: string; name: string; gain: string; tasks: Task[]; /** Days without anything moving. */ still?: number };

const queued = (part: string, ...all: [number, string][]): Task[] => all.map(([id, title]) => ({ id, title, part, state: "queued" }));
const done = (part: string, ...all: [number, string][]): Task[] => all.map(([id, title]) => ({ id, title, part, state: "done" }));

/** The chambers: name, size, tasks let in. */
export const PARTS: [string, number, number][] = [["Telas", 90, 31], ["Desenho do ninho", 80, 22], ["Leitura do GitHub", 45, 14], ["Fila e começo", 40, 9], ["Medidas", 30, 11], ["Guias", 16, 6]];

export const FRONTS: Front[] = [
  { id: "works", name: "Abrir e funcionar bem", gain: "O app abre como programa, não erra e não pesa", tasks: [
    { id: 208, title: "Abrir o projeto já no lugar certo", part: "Desenho do ninho", state: "runs", work: "soldier", minutes: 12 },
    ...queued("Desenho do ninho", [273, "Clicar no mesmo terreno pela segunda vez"], [41, "Demora ao abrir o primeiro ninho"]), ...queued("Medidas", [265, "Vários ninhos passam do limite de memória"]),
    ...queued("Telas", [211, "Atualizar o app com um clique"], [271, "Ler o nome inteiro das tarefas em Gestão"]),
    ...done("Telas", [198, "Ícone na área de trabalho"], [10, "Modo próprio para julgar mudanças"], [141, "O app nota suas falhas"]), ...done("Guias", [143, "Perceber regras que se contradizem"]),
  ] },
  { id: "see", name: "Organizar e enxergar", gain: "Você entende cada frente de relance", tasks: [
    { id: 230, title: "Mostrar as frentes do projeto", part: "Telas", state: "waits", why: "Escolher o visual entre três" },
    { id: 257, title: "Quadro das tarefas, por cima do ninho", part: "Telas", state: "runs", work: "carrier", minutes: 34 },
    ...queued("Leitura do GitHub", [205, "O que você guardou não fica cobrando"], [215, "Tarefas que mexem no mesmo lugar"]), ...queued("Telas", [258, "Fila com quem trabalha agora"], [137, "Painel de arrumação das ideias"]),
    ...done("Leitura do GitHub", [136, "Separar as tarefas por regras"]), ...done("Telas", [232, "O dia em uma lista"], [233, "Tudo abre no mesmo lugar"]),
  ] },
  { id: "asks", name: "Pedidos e entregas", gain: "O que pedem é claro, e o que entrou dá para testar", tasks: [
    { id: 204, title: "Cada entrega diz o que mudou", part: "Leitura do GitHub", state: "runs", work: "gardener", minutes: 51 },
    { id: 216, title: "Pedidos e novidades no formigueiro", part: "Telas", state: "queued", after: 257 },
    ...queued("Telas", [207, "Ver o que entrou, para testar"], [252, "Ver a lista do que a formiga vai fazer"], [253, "Mandar um recado sem parar o trabalho"], [255, "Juntar uma foto à ideia"]),
    ...done("Telas", [201, "Todo pedido tem as mesmas partes"], [206, "A tela dos pedidos"], [250, "Ver a prova antes do sim"], [251, "Dizer se a entrega serviu"]),
  ] },
  { id: "alone", name: "Trabalhar sozinho", gain: "A fila anda sem ninguém olhando", tasks: [
    { id: 199, title: "A fila de um projeto anda sozinha", part: "Fila e começo", state: "failed", why: "Os testes não passaram três vezes" },
    { id: 200, title: "O botão que liga e desliga a fila", part: "Fila e começo", state: "queued", after: 199 },
    ...queued("Fila e começo", [203, "O que passou em tudo entra sozinho"], [219, "Entender por que não abriu mais uma tarefa"], [113, "Agendar início para até um dia"]),
    ...done("Fila e começo", [81, "Duas tarefas ao mesmo tempo"], [20, "Escolher quantas rodam juntas"]),
  ] },
  { id: "limits", name: "IAs e limites", gain: "Você sabe quem faz cada tarefa e quanto gasta", still: 9, tasks: [
    ...queued("Medidas", [239, "O limite do Google ao lado do Claude"], [112, "Quanto da semana cada IA gastou"], [129, "Comparar projetos lado a lado"], [120, "Onde os agentes mais tropeçam"]), ...queued("Fila e começo", [18, "Revezamento automático entre IAs"]),
    ...done("Medidas", [21, "Saber quanto trabalho cabe no limite"], [39, "Guardar uso para sugerir melhorias"], [115, "Mostrar qual IA atuou"]),
  ] },
  { id: "nest", name: "O ninho e as formigas", gain: "O desenho mostra o trabalho de um jeito vivo", tasks: done("Desenho do ninho", [151, "Formigueiro com profundidade"], [214, "Câmaras dentro de cada parte"], [247, "Tarefa parada vai para o lixo"], [245, "A soldada defende a entrada"], [68, "Terreno vivo"]) },
];
/** A task in no front, and the one the program proposes. */
export const LOOSE: { task: Task; into: string } = { task: { id: 124, title: "Atualizar os guias do projeto", part: "Guias", state: "queued" }, into: "works" };

const of = (front: Front, state: State) => front.tasks.filter((task) => task.state === state);
export const titleOf = (id: number) => FRONTS.flatMap(({ tasks }) => tasks).find((task) => task.id === id)!.title;
/** The five things a front says with no click; the first is its `gain`. */
export function factsOf(front: Front) {
  const runs = of(front, "runs"), waits = of(front, "waits"), failed = of(front, "failed"), next = of(front, "queued"), came = of(front, "done"), held = next.filter(({ after }) => after), closed = came.length === front.tasks.length;
  return {
    runs, waits, failed, next, came, closed, total: front.tasks.length,
    stuck: failed.length ? { bad: true, says: `Parou: ${failed[0].why!.toLowerCase()}` }
      : front.still ? { bad: false, says: `Nada anda há ${front.still} dias` }
      : held.length ? { bad: false, says: `Uma tarefa espera a vez em ${held[0].part}` } : null,
  };
}
export type Facts = ReturnType<typeof factsOf>;
