/** What tests/pictures.mjs puts in the place of Python, and what it counts as an error of the page. Apart from it, so that a test needs no browser. */

/** The land with a question that has every part: of something seen, with its pictures. */
const whole = (land) => ({ ...land, projects: land.projects.map((one) => (one.name !== "Loja" ? one : { ...one, waits: one.waits.map((wait) => ({ ...wait, lacks: [], questions: [wait.questions[0]] })) })) });

/** The same, of what cannot be undone, with this question. */
const final = (text) => (land) => { const all = whole(land); return { ...all, projects: all.projects.map((one) => (one.name !== "Loja" ? one : { ...one, waits: one.waits.map((wait) => ({ ...wait, version: text, questions: [{ ...wait.questions[0], text, kind: "final" }] })) })) }; };

/** The land with another one that waits for the yes. */
const held = (more) => (land) => ({ ...land, projects: land.projects.map((one) => (one.name !== "Receitas" ? one : { ...one, waits: one.waits.map((wait) => ({ ...wait, ...more })) })) });
const LONG = "Uma frase comprida, como a de quem explica tudo de uma vez: a capa troca o desenho pela foto do bolo, e a lista de receitas passa a mostrar a mesma foto, menor, ao lado do nome de cada uma.";
const long = held({
  title: "Capa nova do caderno, com a foto do bolo de cenoura no lugar do desenho que estava lá desde o começo",
  request: { what: LONG, changes: LONG, otherwise: LONG, seen: true, pictures: [{ file: "capa-antes.png", name: "Antes", spot: null }, { file: "capa-agora.png", name: "Agora", spot: [0.2, 0.1, 0.6, 0.5] }], kind: null, recommended: "let_in", why: LONG },
  review: { head: "62".repeat(20), points: [{ text: LONG, fixed: false }, { text: "A foto ficava cortada em telas pequenas.", fixed: true }] },
});

/** The land where the task that runs in "Loja" is made by this AI. */
const made = (more) => (land) => ({ ...land, projects: land.projects.map((one) => (one.name !== "Loja" ? one : { ...one, running: one.running.map((task) => ({ ...task, ...more })) })) });

/** The land where nothing waits, failed or runs, and with `more` in each project. */
const still = (more) => (land) => ({ ...land, projects: land.projects.map((one) => ({ ...one, driver: "idle", problem: null, cut: [], waits: [], failed: [], running: [], queued: 0, next: null, today: [], github: land.projects[0].github, ...more })) });

/** The land with the steps of a run, which `read` below gives to the task that is open. `answer`: of its command that failed; null: an older driver, which does not say that one did. */
const ran = (answer) => (land) => {
  const at = "2030-01-08T14:42:00-03:00", failed = (line, answer) => ({ answer, line }), step = (id, kind, text, tool = null, failed = null) => ({ id: `${id}`, at, kind, tool, text, failed });
  return { ...land, stages: [{ id: "1", number: 4, name: "Author session", at, until: null, steps: [
    step(2, "said", "Vou somar o frete ao preço das portas."), step(3, "tool", "src/frete.ts", "Read", answer === null ? null : failed(4, "")), step(5, "tool", "src/preco.ts", "Read"),
    step(6, "tool", "npm test -- --run carrinho/frete-por-cidade-e-por-tamanho-da-porta.test.ts", "Bash", answer === null ? null : failed(7, answer)),
    step(8, "said", "Faltava o frete de uma cidade. Já pus."), step(9, "tool", "src/cidades.ts", "Edit"),
  ] }] };
};

/** The first six projects, with these fronts in "Loja", where one more task runs in a front and another in none. `places`: the part of each task there, in the place of what `read` says. */
const fronted = (fronts) => (land) => ({
  ...land, fronts, places: { 38: { part: "Dados", cut: 1 }, 41: { part: "Telas", cut: 0.4 }, 42: { part: "Relatórios", cut: 0 }, 43: { part: "Telas", cut: 0 }, 45: { part: "Avisos", cut: 0 }, 46: { part: "Relatórios", cut: 0 }, 47: { part: "Telas", cut: 0.4 }, 48: { part: "Avisos", cut: 0 }, 49: { part: "Avisos", cut: 0.2 }, 50: { part: "Dados", cut: 0 } },
  projects: land.projects.slice(0, 6).map((one) => (one.name !== "Loja" ? one : { ...one, running: [...one.running, ...[[47, "Portas que brilham no escuro"], [49, "Arrumar o aviso de entrega"]].map(([issue, title]) => ({ ...one.running[0], issue, title, minutes: issue - 40 }))] })),
});
const part = (issue, title, more) => ({ issue, title, original: null, ...more }), next = (issue, title, why = null, ready = true) => part(issue, title, { ready, why });
const front = (number, name, sentence, more) => ({ number, name, original: null, sentence, done: 0, total: 0, running: [], waits: [], failed: [], to_come: [], moved: "2030-01-08T14:42:00-03:00", nothing_open: false, still_days: null, stuck: [], cut: false, ...more });
/** One that asks and runs, a calm one, one that failed, one with nothing open, one with a long name that is stuck, and one without its sentence. */
const SIX = [
  front(1, "Comprar sem dúvida", "Quem escolhe uma porta sabe o preço e o prazo", { done: 4, total: 8, running: [part(41, "Mostrar o frete antes de pagar")], waits: [part(38, "Escolher a cor do botão de comprar")], to_come: [next(42, "Guardar o carrinho por um mês"), next(43, "Pagar em duas vezes", "blocked by #41")] }),
  front(2, "Portas vistas de perto", "As fotos mostram a madeira e a maçaneta", { done: 6, total: 7, to_come: [next(45, "Girar a porta na foto", null, false)] }),
  front(3, "Loja aberta à noite", "Dá para comprar a qualquer hora", { done: 1, total: 3, running: [part(47, "Portas que brilham no escuro")], failed: [part(46, "Relatório da noite", { why: "the local check failed" })], stuck: [{ kind: "failed", issue: 46, why: "the local check failed" }] }),
  front(4, "Medidas certas", "A porta que chega cabe no lugar dela", { done: 5, total: 5, nothing_open: true }),
  front(5, "Entregar em qualquer cidade do país, também nas que ficam longe e nas ilhas", "Quem mora longe também recebe, e sabe o dia antes de pagar", { done: 2, total: 3, to_come: [next(48, "Prazo para as ilhas", "blocked by #42")], still_days: 9, stuck: [{ kind: "blocked", issue: 48, why: "blocked by #42" }] }),
  front(6, "Cartazes e promoções", null, { done: 0, total: 0, nothing_open: true }),
];
const SEVEN = [...SIX, front(7, "Portas sob medida", "A pessoa desenha a porta dela", { done: 1, total: 3, waits: [part(50, "Escolher as madeiras"), part(51, "Escolher as ferragens")] })];

/** What the window is seldom seen with: a picture each, by its `name`. `change`: what is another in the invented land. `fails`: the methods that Python refuses, and
 * its words. `wide`: in the usual window, and not in the smallest. `then`: what comes after, one by one: a `click` on the button that begins so, a key to `press`, which leaves the focus `on` what begins so, what to `write` where the focus is, or another `change`, with `words` that show then. `chosen`: what the person chose of the look. `typed`: in the search. `find`: typed there too, and then opened. `at`: where that leads. `words`: on the screen all together only in this state. */
export const STATES = [
  { name: "no-project", change: (land) => ({ ...land, projects: [] }), words: ["Nenhum projeto ainda"] },
  { name: "one-project", change: (land) => ({ ...land, projects: land.projects.slice(0, 1) }), words: ["Vende portas pintadas à mão"] }, // on its card: from afar only a few have theirs open
  { name: "first-reading-failed", fails: { land: "[WinError 5] Access is denied" }, words: ["A leitura falhou", "Tentar de novo"] },
  {
    name: "github-silent-and-old", words: ["GitHub não respondeu: sem internet, visto há 3 h"], // with only some of them silent, it says how many
    change: (land) => { const { github } = land.projects.find((one) => one.github.failed); return { ...land, projects: land.projects.map((one) => ({ ...one, github })) }; },
  },
  { name: "day-with-nothing", change: still(), words: ["Nada espera você agora", "Nada roda agora", "Nada ainda"] },
  { name: "day-that-nobody-read", change: still({ driver: "unreadable", problem: "The records folder does not exist", queued: null, today: null }), words: ["Não se sabe tudo o que espera você em 12 projetos", "As entregas não foram lidas"] },
  { name: "day-opened-by-its-key", find: "Escolher a cor do botão de comprar", at: "nest", words: ["Pergunta 1 de 3"], then: [{ press: "d", on: "Qual cor fica", words: ["Entregue hoje"] }, { press: "ArrowDown", on: "mais 5 em", words: [] }] },
  { name: "day-with-nothing-by-its-key", change: still(), words: ["Nada espera você agora"], then: [{ press: "d", on: "Com você", words: [] }, { press: "ArrowDown", on: "", words: [] }] },
  { name: "fronts", wide: true, change: fronted(SIX), find: "Loja", at: "nest", words: ["4 de 8", "Parou: as verificações falharam", "Nada aberto. Falta alguma coisa?", "Nada anda há 9 dias", "2 frentes", "Sem frente", "2 entregues hoje"], then: [
    { press: "Escape", on: "", words: [], gone: "Pergunta 1 de 3" }, { press: "d", on: "Comprar sem dúvida", words: [], seen: "Cartazes e promoções" }, // the last of the six is in sight with no scroll
  ] },
  { name: "fronts-one-open", wide: true, change: fronted(SIX), find: "Loja", at: "nest", words: ["4 de 8"], then: [
    { press: "d", on: "Comprar sem dúvida", words: [] }, { press: "ArrowDown", on: "Portas vistas de perto", words: [] }, { press: "ArrowUp", on: "Comprar sem dúvida", words: [] }, { press: "Enter", on: "", words: ["Já entrou", "Espera a tarefa 41"], gone: "Pergunta 1 de 3" },
    { press: "ArrowDown", on: "Qual cor fica", words: [] }, { press: "Enter", on: "", words: ["Pergunta 1 de 3"], gone: "Já entrou" }, { press: "Escape", on: "Qual cor fica", words: ["Já entrou"] },
    { press: "Escape", on: "Comprar sem dúvida", words: [], gone: "Já entrou" }, { press: "Enter", on: "", words: ["Já entrou"] },
  ] },
  { name: "fronts-stuck-one-open", wide: true, change: fronted(SIX), find: "Loja", at: "nest", words: ["4 de 8"], then: [{ click: "Entregar em qualquer cidade", words: ["Prazo para as ilhas", "Espera a tarefa 42"] }] },
  { name: "fronts-with-nothing-open", wide: true, change: fronted(SIX), find: "Loja", at: "nest", words: ["4 de 8"], then: [{ click: "Medidas certas", words: ["O app não fecha a frente sozinho", "5 tarefas"] }] },
  { name: "fronts-that-scroll", change: fronted(SEVEN), find: "Loja", at: "nest", words: ["Pergunta 1 de 3"], then: [
    { press: "d", on: "Comprar sem dúvida", words: ["2 esperam você mais abaixo"] }, { click: "2 esperam você mais abaixo", words: ["1 espera você mais acima"], seen: "Portas sob medida" },
  ] },
  { name: "fronts-gone-with-their-nest", wide: true, change: fronted(SIX), find: "Loja", at: "land", words: ["4 de 8"], then: [{ press: "Escape", on: "", words: [], gone: "Pergunta 1 de 3" }, { press: "Escape", on: "", words: ["Entregue hoje"], gone: "4 de 8" }] },
  { name: "fronts-that-nobody-read", wide: true, change: fronted(null), find: "Loja", at: "nest", words: ["As frentes não foram lidas", "Entregue hoje"] },
  { name: "question", find: "Escolher a cor do botão de comprar", at: "nest", words: ["Pergunta 1 de 3", "Recomendada.", "Laranja"] },
  { name: "another-answer-and-the-next", find: "Escolher a cor do botão de comprar", at: "nest", words: ["Pergunta 1 de 3"], then: [
    { click: "Azul", words: ["Pergunta 2 de 3"] }, { click: "Anterior", words: ["Pergunta 1 de 3"] }, { click: "Outra resposta", words: ["Próxima"], gone: "Laranja" },
    { click: "Próxima", words: ["Pergunta 2 de 3", "Recomendada."] },
  ] },
  { name: "stopped-with-no-words", find: "Juntar as duas agendas", at: "nest", words: ["Falta explicação.", "Pedir para explicar melhor", "Tentar de novo"] },
  { name: "question-whole", change: whole, find: "Escolher a cor do botão de comprar", at: "nest", words: ["O que muda para você", "Recomendada.", "Um clique chega perto"] },
  { name: "question-on-the-desk", change: whole, chosen: { desk: true }, find: "Escolher a cor do botão de comprar", at: "nest", words: ["Prontos para decidir", "Falta explicação", "Recomendada.", "Um clique chega perto"] },
  { name: "request-that-changed", change: final("Qual cor fica no botão?"), chosen: { desk: true }, find: "Escolher a cor do botão de comprar", at: "nest", words: ["Prontos para decidir", "Qual cor fica no botão?"], then: [
    { click: "Azul", words: ["isto não tem volta. É isso mesmo?"] },
    { change: final("Apagar as cores antigas?"), words: ["O pedido mudou enquanto estava aberto", "Qual cor fica no botão?"] }, // and nothing of the new one is under the pointer
    { click: "Ver o pedido novo", words: ["Apagar as cores antigas?", "Recomendada."], gone: "É isso mesmo?" },
  ] },
  { name: "answer-called-back", change: whole, chosen: { desk: true }, find: "Escolher a cor do botão de comprar", at: "nest", words: ["Prontos para decidir"], then: [
    { click: "Azul", words: ["Resposta dada, vai em instantes", "Desfazer"] },
    { click: "Desfazer", words: ["Resposta desfeita, nada foi enviado", "Recomendada."] },
  ] },
  { name: "ready-to-let-in", find: "Capa nova do caderno", at: "nest", words: ["Pronta para entrar", "A primeira página que abre passa a ter foto.", "Um clique chega perto", "214 linhas", "As 3 conferências passaram", "A revisão passou, com 1 ponto corrigido", "Pode entrar"] },
  { name: "ready-by-an-older-driver", change: held({ review: null }), find: "Capa nova do caderno", at: "nest", words: ["Ninguém anotou as conferências", "Ninguém anotou a revisão", "Pode entrar"] },
  { name: "ready-with-a-long-text", wide: true, change: long, find: "Capa nova do caderno", at: "nest", words: ["1 de 3 conferências falhou, 1 ainda roda", "A revisão deixou 1 ponto em aberto", "Pode entrar"] },
  { name: "ready-in-the-details", wide: true, change: long, find: "Capa nova do caderno", at: "nest", words: ["Pode entrar"], then: [{ click: "Detalhes", words: ["paginas/capa.html", "testes no Windows", "em aberto"] }] },
  { name: "ready-with-github-silent", wide: true, fails: { change: "error connecting to api.github.com" }, find: "Capa nova do caderno", at: "nest", words: ["As partes que mudaram não foram lidas", "Conferências não lidas", "Pode entrar"] },
  { name: "running-with-its-ai", change: made({ ai: null, effort: null, choosing: true }), find: "Mostrar o frete antes de pagar", at: "nest", words: ["Constrói · Escolhendo a IA · 18 min"], then: [
    { change: made({ ai: "gemini-4-neon-high", effort: "high" }), words: ["Constrói · Gemini 4 Neon · esforço alto · 18 min"], gone: "Escolhendo a IA" },
  ] },
  { name: "task-failed", find: "Medir a umidade", at: "nest", words: ["Não deu certo", "O executor parou no meio dela", "Tentar de novo"] },
  { name: "step-that-failed", change: ran("Error: no price for <b>Recife</b>\n1 failed, 11 passed"), find: "Mostrar o frete antes de pagar", at: "nest", words: ["Falhou"], then: [{ click: "Falhou", words: ["O comando não deu certo e respondeu:", "<b>Recife</b>", "Depois: Edit src/cidades.ts"] }] },
  { name: "step-that-failed-by-an-older-driver", change: ran(null), find: "Mostrar o frete antes de pagar", at: "nest", words: ["Vou somar o frete"], then: [{ click: "3 comandos", words: ["frete-por-cidade"], gone: "Falhou" }] },
  { name: "step-that-failed-with-a-long-text", wide: true, change: ran(`${"Error: expected the price of the door with its delivery, and got the price of the door alone. ".repeat(4)}\n    at total (C:/invented/shop/src/a-folder-with-a-long-name/another-folder-with-a-long-name/frete-por-cidade.ts:118:24)\n    at test (carrinho.test.ts:40:3)\n1 failed, 11 passed\nTime: 4.2 s`), find: "Mostrar o frete antes de pagar", at: "nest", words: ["Falhou"], then: [{ click: "Falhou", words: ["got the price of the door alone", "Time: 4.2 s", "Depois: Edit src/cidades.ts"] }] },
  { name: "list", find: "Projetos", words: ["Em ordem: Quem precisa de você", "Próxima: Trocar xícaras por gramas"] },
  { name: "limit", find: "Limite", words: ["Quem usou a semana", "Livre"] },
  { name: "who-is-who", find: "Quem é quem", words: ["Na natureza", "O jardim"] },
  { name: "queue", find: "Loja", at: "nest", words: ["Pergunta 1 de 3"], then: [{ press: "d", on: "Qual cor", words: ["Andando"] }, { click: "Guardar o carrinho", words: ["é a próxima"], gone: "Pergunta 1 de 3" }] },
  { name: "back-step-by-step", find: "Loja", at: "nest", words: ["Pergunta 1 de 3"], then: [
    { click: "Mais", words: ["Quem é quem", "Gestão"] }, { click: "Todas as tarefas", words: ["Sem plano ainda"] }, { press: "ArrowDown", on: "", words: [] }, { press: "Enter", on: "", words: ["Pergunta 1 de 3"], gone: "Sem plano ainda" },
    { press: "Escape", on: "", words: ["Sem plano ainda"], gone: "Pergunta 1 de 3" }, { press: "Escape", on: "Todas as tarefas", words: ["Quem é quem"] },
  ] },
  { name: "map-over-a-sheet", find: "Loja", at: "nest", words: ["Pergunta 1 de 3"], then: [
    { press: "d", on: "Qual cor", words: ["Andando"] }, { click: "Guardar o carrinho", words: ["é a próxima"] }, { press: "ArrowDown", on: "Guardar o carrinho", words: [] }, { press: "m", on: "Mapa", words: [] }, { press: "ArrowDown", on: "Mapa", words: ["é a próxima"] },
  ] },
  { name: "more-with-no-project", change: (land) => ({ ...land, projects: [] }), words: ["Nenhum projeto ainda"], then: [{ click: "Mais", words: ["O que cada formiga faz"], seen: "Quem é quem" }] },
  { name: "sheet-closed", find: "Loja", at: "nest", words: ["Pergunta 1 de 3"], then: [{ press: "l", on: "", words: ["Em ordem"], gone: "Pergunta 1 de 3" }, { press: "Escape", on: "", words: [], gone: "Em ordem" }] },
  { name: "management", find: "Loja", at: "nest", words: ["Pergunta 1 de 3"], then: [{ click: "Mais", words: ["Gestão"] }, { click: "Gestão", words: ["Para onde vai o tempo"] }] },
  { name: "management-tasks", find: "Loja", at: "nest", words: ["Pergunta 1 de 3"], then: [
    { click: "Mais", words: ["Gestão"] }, { click: "Gestão", words: ["Para onde vai o tempo"] },
    { click: "Tarefas", words: ["Fotos maiores na página do produto", "Tarefa 29", "não medido"] },
    { click: "5 h", words: ["12%", "9%"] },
    { click: "Fotos maiores na página do produto", words: ["Pronta há", "Não serviu"], gone: "Para onde vai o tempo" },
    { press: "Escape", on: "", words: ["Fotos maiores na página do produto", "não medido"], gone: "Não serviu" },
  ] },
  { name: "management-months", find: "Loja", at: "nest", words: ["Pergunta 1 de 3"], then: [
    { click: "Mais", words: ["Gestão"] }, { click: "Gestão", words: ["Para onde vai o tempo"] },
    { click: "Meses", words: ["jan 2030", "dez 2029", "poucas para dizer"] },
  ] },
  { name: "management-what-was-useful", wide: true, find: "Loja", at: "nest", words: ["Pergunta 1 de 3"], then: [{ click: "Mais", words: ["Gestão"] }, { click: "Gestão", words: ["Telas acerta 9 de 10", "Dados: 3 respostas"] }, { click: "Serviram para você", words: ["IA não informada: 3 respostas"] }] }, // by an older driver, which names no AI
  { name: "delivered-and-useful", find: "Fotos maiores na página do produto", at: "nest", words: ["Pronta há", "Não serviu"], then: [{ click: "Serviu", words: ["Desfazer"] }] },
  { name: "delivered-and-not-useful", wide: true, find: "Tempo de forno ao lado do nome", at: "nest", words: ["Pronta há", "Desfazer", "Virar ideia"] }, // with a long text
  { name: "research", find: "Loja", at: "nest", words: ["Pergunta 1 de 3"], then: [{ click: "Mais", words: ["Pesquisas"] }, { click: "Pesquisas", words: ["Como outras lojas mostram o frete"] }, { click: "Como outras lojas", words: ["Próximos passos", "Virar tarefa"] }] },
  { name: "structure", wide: true, change: (land) => ({ ...land, unread: [{ kind: "saved", issue: 42 }] }), find: "Loja", at: "nest", words: ["Telas", "Relatórios"], then: [
    { click: "Telas", words: ["Estrutura", "tela-1.tsx", "Não dá para saber se", "fila não lida"] }, { click: "Ver no ninho", words: ["Ver pastas e arquivos"], seen: "Ver pastas e arquivos" }, { click: "Ver pastas e arquivos", words: ["tela-1.tsx"] },
    { click: "Ver no ninho", words: [], seen: "Ver pastas e arquivos" }, { click: "Ver pastas e arquivos", words: ["tela-1.tsx"] }, // and the panel that was open already stays
    { press: "End", on: "README.md", words: [] }, { press: "ArrowUp", on: "Avisos", words: ["não é uma pasta só"] }, { press: "Home", on: "Telas", words: [] }, { press: "ArrowLeft", on: "Telas", words: [], gone: "tela-1.tsx" },
    { change: (land) => ({ ...land, grew: true, unread: [{ kind: "saved", issue: 42 }] }), words: [] }, // one more file, while its folder is closed: only `tree` reads it
    { press: "ArrowRight", on: "Telas", words: ["tela-1.tsx"] }, { press: "End", on: "README.md", words: ["porta-nova.tsx"] }, { press: "Home", on: "Telas", words: [] }, { press: "ArrowDown", on: "tela-1.tsx", words: [] }, { press: "Enter", on: "tela-1.tsx", words: ["A porta vista de perto"] },
  ] },
  { name: "structure-searched-too-soon", change: (land) => ({ ...land, slow: true }), find: "Loja", at: "nest", words: ["Pergunta 1 de 3"], then: [ // and then the folders beside an open file
    { press: "/", on: "Procurar em tudo", words: [] }, { write: "Estrutura", words: ["Estrutura"] }, { press: "Enter", on: "Voltar", words: ["Lendo a estrutura do projeto"] }, { press: "/", on: "Procurar um nome", words: [] }, { write: "tela-299", words: ["Procurando em todas as pastas"] },
    { change: (land) => ({ ...land, unread: [{ kind: "saved", issue: 42 }] }), words: ["tela-299.tsx"], gone: "Procurando em todas as pastas" }, { press: "Enter", on: "Voltar", words: ["A porta vista de perto"] },
    { press: "Home", on: "Telas", words: [] }, { press: "ArrowLeft", on: "Telas", words: ["Pedir descrição"], gone: "tela-1.tsx" },
  ] },
  { name: "search-found", typed: "foto", words: ["Projetos", "Tarefas", "Entregas", "Girar a foto deitada", "Fotos maiores na página do produto"] },
  {
    name: "settings-not-kept", find: "Do seu jeito", words: ["Corrija ou apague o arquivo settings.local.json"],
    fails: { settings: "settings.local.json cannot be read, and was left as it is: Expecting value: line 1 column 1 (char 0)" }, // as `read` in ant_farm/kept.py
  },
];

/** Runs in the page, before it, sent as text: it can use nothing of this file. Python, the hour of the examples, and `resting()`, true
 * when the drawing has nothing left to do since `stir()`. `fails`, `chosen`: as in STATES. */
export function standIn(land, parts, hour, fails = {}, chosen = {}) {
  const shift = Date.parse(hour) - Date.now(), { Date: RealDate, Worker: RealWorker } = window;
  window.Date = class extends RealDate {
    constructor(...given) { super(...(given.length ? given : [RealDate.now() + shift])); }
    static now() { return RealDate.now() + shift; }
  };
  let jobs = 0, since = Infinity; // the drawing asked its worker for nothing yet
  window.stir = () => { since = performance.now(); };
  window.Worker = class extends RealWorker {
    constructor(...given) {
      super(...given);
      const ended = () => { jobs--; window.stir(); };
      this.addEventListener("message", ended);
      // ui/src/scene/helper.ts prevents the default of an error, and then the browser tells nobody of it
      this.addEventListener("error", ({ message }) => { ended(); console.error(message || "a worker did not start"); });
    }
    postMessage(...given) { jobs++; super.postMessage(...given); }
  };
  window.resting = () => jobs === 0 && performance.now() - since > 500 && document.fonts.status === "loaded";
  /** Only `{stamp}` when nothing changed, as `_stamped` in ant_farm/__main__.py does. */
  const stamped = (answer, asked) => {
    const { stamp: _, ...body } = answer, text = JSON.stringify(body);
    let a = 2166136261, b = 2166136261;
    for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c ^ i, 2246822519); }
    const stamp = `${(a >>> 0).toString(16)}-${(b >>> 0).toString(16)}`;
    return asked?.stamp === stamp ? { stamp } : { ...body, stamp };
  };
  const read = (asked) => {
    const { project, opened } = asked, { repo, github, next, last, running, waits } = land.projects[project], names = parts.list.map(({ id }) => id);
    const tasks = Object.fromEntries([...running, ...waits, next, last].filter(Boolean).map(({ issue }, place) => [issue, { part: names[place], cut: [0.4, 1, 0, 1][place] ?? null }]));
    const needs = waits.filter(({ kind }) => kind === "green").map(({ issue, title, pr, since }) => ({
      issue, title, pr, since, kind: "green", why: "it changes a screen", body: null, comment: null, outsider: null, change: { title, body: "A capa mostra o prato do dia." },
    }));
    return stamped({
      error: null, projects: land.projects.map(({ name }) => name), repo, github, notices: [], stages: 9, needs, running: [], lock: "none", last_run: null, queue_end: null,
      next: next ? [{ ...next, kept: false, why: null }] : [], delivered: last ? [{ ...last, pr: null, how: null, minutes: null, published: { state: "unknown" } }] : [],
      quota: { five_hour: null, seven_day: null }, opened: opened ? { issue: opened, title: null, live: false, view: land.stages ? { stages: land.stages } : null, problem: null } : null, replay: null, parts: { ...parts, tasks: project ? tasks : { ...tasks, ...land.places }, done: [] },
      fronts: { ...github, stale: false, cut: [], list: project || land.fronts === undefined ? [] : land.fronts, loose: [] },
    }, asked);
  };
  const picture = ({ name }) => { // a page of a shop: its bar, a door and a button, where the `spot` of the examples is
    const canvas = document.createElement("canvas"), c = canvas.getContext("2d");
    Object.assign(canvas, { width: 1280, height: 800 });
    for (const [color, ...box] of [["#efe6d8", 0, 0, 1280, 800], ["#6b4a34", 0, 0, 1280, 90], [name.includes("antes") ? "#a9b4bd" : "#3d6f9e", 320, 150, 330, 560], ["#8d8d8d", 768, 560, 384, 96]]) { c.fillStyle = color; c.fillRect(...box); }
    return { picture: canvas.toDataURL() };
  };
  const change = ({ project, commit }) => { // by its review: none is of an older driver, and one with an open point has a check of each kind and many parts
    const { review } = land.projects[project].waits.find((one) => one.commit === commit), hard = review?.points.some(({ fixed }) => !fixed), file = (path, lines) => ({ path, lines });
    const more = hard ? ["Relatórios que saem na impressora da cozinha e na do escritório", "Avisos", "Dados", null].map((name, place) => ({ name, files: [file(`outros/pasta-${place}/uma-pagina-com-um-nome-bem-comprido.html`, 90 - place * 20)] })) : [];
    const checks = [["testes no Windows", "green"], ["fotos da página", hard ? "failed" : "green"], ["regras do projeto", hard ? "pending" : "green"], ["publicação", "skipped"]].map(([name, state]) => ({ name, state }));
    return { parts: [{ name: "Avisos da capa", files: [file("paginas/bolo.jpg", 0)] }, { name: "Telas", files: [file("paginas/capa.html", 180), file("paginas/capa.css", 34)] }, ...more], checks: review ? checks : [], why: null };
  };
  const ideas = ({ project }) => (project ? [] : [{ id: "1", repo: land.projects[0].repo, text: "Mostrar a porta aberta e fechada", at: hour, became: null, ended: null }]);
  const ago = (days) => new Date(Date.parse(hour) - days * 864e5).toISOString(), task = (issue, title, group, days, why = null) => ({ issue, title, original: null, group, at: days === null ? null : ago(days), why });
  const tasks = (asked) => {
    const { waits, running, next } = land.projects[asked.project], known = [...waits.map((one) => ["waits", one]), ...running.map((one) => ["runs", one]), ...(next ? [["queue", next]] : [])].map(([group, { issue, title }]) => task(issue, title, group, null));
    return stamped({ at: ago(0), failed: null, why: null, reading: false, goals: 2, done: ago(0), tasks: [
      ...known, task(60, "Aviso quando a porta volta ao estoque", "queue", null, "blocked by #42"), task(61, "Medidas da porta em centímetros e em polegadas", "unplanned", 3), task(62, "Página de quem somos", "unplanned", 12),
      ...["Foto maior na lista", "Filtro por cor", "Endereço pelo CEP", "Porta aberta na foto"].map((title, place) => task(30 + place, title, "done", 1 + place * 5)),
    ] }, asked);
  };
  const steps = [{ title: "Frete na lista de portas", changes: "o preço já vem com ele", mark: "m1" }], study = (name, title, more) => ({ name, date: hour.slice(0, 10), title, original: null, question: null, steps: null, why: null, ...more });
  const list = [study("a.md", "Como outras lojas mostram o frete", { steps, question: { text: "Onde mostrar o frete?", options: [{ name: "Na lista", meaning: "Aparece antes de abrir a porta" }, { name: "No fim", meaning: "Só no carrinho, como hoje" }], recommended: "Na lista", why: "Quem compra desiste menos." } }), study("b.md", "Fotos que pesam menos")];
  const spread = (median) => ({ tasks: 12, p25: median * 0.7, median, p75: median * 1.6 }), month = (of) => ({
    tasks: 12, enough: true, days: Object.fromEntries([2, 0, 3, 1, 4, 2].map((count, back) => [ago(back).slice(0, 10), count])), minutes: spread(of), input: spread(1), cache_read: spread(1), cache_write: spread(1), output: spread(1), points_five_hour: { ...spread(6), tasks: 10, per_task: 6 },
    beside: 2, stages: { tasks: 12, parts: { 4: 0.62, 7: 0.28, 9: 0.1 }, minutes: of }, corrected: { tasks: 3, of: 12 }, started_again: { tasks: 1, of: 12 }, waited: { ...spread(90), of: 12 },
  });
  const tree = (asked) => { // the first part has more files than fit, and one more once the land `grew`; the last is not one folder
    const { project, path = "", part = null } = asked, { name, running } = land.projects[project], first = parts.list[0].id, inside = part === first, runs = running.map(({ issue }) => issue);
    const file = (path, more) => ({ name: path.split("/").at(-1), path, size: 1200, changed_week: false, running: [], planned: [], sensitive: [], ...more });
    const folders = part !== null ? [] : parts.list.map(({ id, name, size }, place) => ({ name, path: id === parts.list.at(-1).id ? "" : id, part: id, files: place ? size : 300, size: size * 1200, changed_week: place, about: place ? null : "O que a pessoa vê e toca", about_file: null, running: place ? [] : runs, planned: [], sensitive: place ? 0 : 1 }));
    const files = part === null ? [file("README.md")] : !inside ? [] : [
      ...Array.from({ length: 300 }, (_, at) => file(`${first}/tela-${at + 1}.tsx`, at ? {} : { changed_week: true, running: runs, sensitive: [{ rule: "frequent", count: 5, of: 20 }] })), ...(land.grew ? [file(`${first}/porta-nova.tsx`)] : []),
    ];
    if (land.slow) return stamped({ path, part, name, about: null, about_file: null, folders: null, files: null, running: null, planned: null, unread: null, reading: true, why: null, behind: null, github: true, driver: true }, asked); // its first reading did not end
    return stamped({ path: path || part || "", part, name: part ?? name, about: inside ? "O que a pessoa vê e toca" : null, about_file: null, folders, files, running: [], planned: [], unread: land.unread ?? [], reading: false, why: null, behind: false, github: true, driver: true }, asked);
  };
  const others = {
    tree, tree_file: ({ path }) => ({ path, size: 1200, limit: 262144, text: "// A porta vista de perto, com a maçaneta.\nexport const porta = 1;", why: null, said: null }), tasks, researches: () => ({ why: null, said: null, list }), research: ({ name }) => ({ why: null, said: null, research: { ...list.find((one) => one.name === name), part: "Seis lojas olhadas. Quatro mostram o frete já na lista.", next: "- Frete na lista de portas: o preço já vem com ele", rest: "" } }),
    management: () => ({
      at: hour, last: month(34), before: month(41), stages: { 4: "Author session", 7: "Wait for the checks and the review", 9: "Merge" }, problems: [], others: [],
      useful: { parts: [{ part: "Dados", useful: 2, of: 3 }, { part: "Telas", useful: 9, of: 10 }], makers: [{ ai: "claude-opus-5-6", effort: "high", useful: 9, of: 10 }, { ai: null, effort: null, useful: 2, of: 3 }] },
      tasks: [
        { issue: 37, title: "Fotos maiores na página do produto", original: null, minutes: 52, points_five_hour: 9, corrected: true, started_again: false },
        { issue: 31, title: "Filtro por cor", original: null, minutes: 18, points_five_hour: 12, corrected: false, started_again: false },
        { issue: 29, title: null, original: null, minutes: null, points_five_hour: null, corrected: false, started_again: true },
      ],
      months: { "2030-01": month(34), "2029-12": month(41), "2029-11": { tasks: 3, enough: false, days: {} } },
    }), dev_picks: () => ({}), task_text: () => ({ by: "ana", outside: false, body: "Trocar a cor do botão.", more: 0, comments: [] }),
  };
  const acts = [];
  const act = (deed) => { // an answer, and its undoing
    if (deed.kind === "answer") acts.unshift({ id: `${acts.length}`, project: deed.project, issue: deed.issue, kind: "answer", at: new Date().toISOString(), state: "sent", why: { code: "held" }, unsaid: false, mark: null });
    else acts[0] = { ...acts[0], state: "refused", why: { code: "taken_back" } };
    return acts[0];
  };
  const judge = ({ project, issue, useful, missing = null, idea = null }) => (useful === null ? null : { repo: land.projects[project].repo, issue, useful, part: "Telas", ai: "Demo A", effort: "high", missing, idea, at: hour });
  const verdict = ({ project, issue }) => (issue !== 97 ? null : judge({ project, issue, useful: false, missing: "O tempo aparece ao lado do nome, mas some quando a receita tem duas fornadas, e na folha impressa fica embaixo da foto. Também faltou dizer se o forno precisa esquentar antes, porque quem começa pela lista só descobre isso quando a massa já está pronta e não dá mais para esperar." }));
  window.turn = (other) => { land = other; };
  const answers = { request_picture: picture, change, settings: () => chosen, land: (asked) => stamped(land, asked), read, act, acts: () => [...acts], ideas, verdict, judge, note_failure: () => null, ...others };
  window.pywebview = { api: new Proxy(answers, { get: (_, name) => async (asked) => {
    if (Object.hasOwn(fails, name)) throw new Error(fails[name]);
    if (Object.hasOwn(answers, name)) return answers[name](asked);
    console.error(`tests/stand_in.mjs has no answer for "${String(name)}"`); // the page would say it only on the screen
    throw new Error("no answer");
  } }) };
}

/** What went wrong in the page, from one event of the browser. null: nothing did. */
export function faultOf(method, params) {
  if (method === "Runtime.exceptionThrown") return params.exceptionDetails.exception?.description ?? params.exceptionDetails.text;
  if (method === "Runtime.consoleAPICalled" && params.type === "error") return params.args.map(({ value, description }) => value ?? description).join(" ");
  if (method !== "Log.entryAdded" || params.entry.level !== "error") return null;
  const fault = `${params.entry.text} ${params.entry.url ?? ""}`.trim();
  return fault.includes("/favicon.ico") ? null : fault; // a browser asks for it by itself, and the policy of the page refuses it
}
