# The features behind the ready parts of AI applications

## Em português, para decidir

Aplicativos feitos em volta de IA usam peças prontas: a lista de passos, o pedido de um sim, a fila de recados. Esta pesquisa leu cinco
coleções dessas peças para achar funções que faltam aqui. Nada foi instalado nem testado: tudo vem da leitura das páginas e do código deste app.

**O que descobrimos.** A janela já tem boa parte: as etapas, o que o agente diz e pensa, as perguntas com opções, o seu sim antes de entrar, a fila e o limite.
O que mais falta é ver a prova. A janela já não deixa entrar o que falhou nos testes, e o cartão já diz por que a tarefa espera você: por exemplo, ela muda uma tela, mexe nas regras ou apaga um arquivo.
Mas não diz quais partes mudaram, de que tamanho é a mudança nem quais conferências passaram. Da revisão, diz no máximo que ainda há pontos abertos, e não quais.

**Seis funções, na ordem em que valem a pena.** Nenhuma pede um lugar novo na janela.

1. **O que mudou, antes do seu sim.** Quais partes do projeto foram mexidas, o tamanho da mudança, quais conferências passaram e o que a revisão achou.
   Fica no cartão da tarefa que espera você.
2. **O que o comando respondeu, quando falha.** Hoje se vê o comando, mas não a resposta. O erro apareceria dobrado, embaixo dele. Fica nos passos, no cartão da tarefa.
3. **A lista do que o agente vai fazer.** Os itens que ele mesmo anotou, marcados conforme ficam prontos. Fica no cartão da tarefa que roda, embaixo da etapa.
4. **Um recado sem parar o trabalho.** Você escreve "use a cor mais escura", e o agente lê assim que termina o que está fazendo. Hoje é preciso parar ou esperar uma pergunta.
   Fica no cartão da tarefa que roda.
5. **Serviu ou não serviu.** Um toque na tarefa entregue. Com o tempo, a "Gestão" mostra onde os agentes acertam. Fica no cartão da tarefa entregue.
6. **Uma foto junto da ideia ou da resposta.** Para mostrar em vez de explicar. Fica no campo de ideias e no campo de resposta.

**O que ficou de fora.** Falar em vez de escrever: o Windows já oferece isso em campos de texto, com a tecla Windows e a letra H (precisa de internet, e não foi testado na janela do Ant Farm). Voltar atrás numa entrega, escolher a IA e a habilidade de
cada fase, e ver o plano antes de começar já foram pedidos em outras tarefas (43, 23 e 111).

**Peça pronta ou nossa?** Nossa, nas seis. As peças prontas são desenho: não trazem a informação, que é a parte difícil. Elas também pesam na memória, que aqui tem teto.
A biblioteca que já usamos na lista de passos continua onde está.

**O que arrisca.** Quase todas dependem de o programa que faz as tarefas anotar mais coisas, e ele fica fora deste app. O recado é a mais trabalhosa, porque muda como ele conversa
com o agente. O recado também daria ao app permissão para fazer uma coisa a mais nos seus projetos: falar com quem está trabalhando. Isso muda uma regra, e só vale com o seu sim.
Uma foto pode mostrar algo particular, então ela não poderia ir junto de uma resposta que fica pública.

**Quanto custa.** Nenhuma assinatura. As funções 1, 2, 3 e 5 não chamam IA nenhuma. Um recado ou uma foto gasta um pouco do limite, e não sabemos quanto.

**Como se volta atrás.** Cada função é separada: tira-se uma e as outras continuam.

### Pergunta

Quais dessas funções entram primeiro na janela?

- **Ver a prova antes do sim**: primeiro as funções 1 e 2; você decide vendo o que mudou e o que falhou; a 2 e os pontos da revisão dependem de o programa que faz as tarefas anotar mais
- **Acompanhar e corrigir no meio**: primeiro as funções 3 e 4; você vê o que falta e corrige o rumo, mas o programa que faz as tarefas muda mais, e o app ganha uma permissão nova
- **Ensinar com um toque**: primeiro as funções 5 e 6; o ganho da 5 só aparece depois de muitas entregas; a 6 ajuda logo, mas não vale onde a resposta fica pública
- **As seis, nesta ordem**: tudo entra aos poucos, da primeira à sexta; ocupa os agentes por mais tempo, e a quarta pede a permissão nova
- **Nenhuma por agora**: não custa nada; antes do sim você continua com o motivo da espera e a frase do agente, ou abre o GitHub

Recomendada: Ver a prova antes do sim. O sim é a parte que só você pode fazer, e hoje o cartão diz por que a tarefa espera, mas não quais partes mudaram nem o que foi conferido.

### Próximos passos

- Mostrar o que mudou antes do seu sim: o cartão diz quais partes foram mexidas e o tamanho da mudança
- Mostrar o que foi conferido e o que a revisão achou: o cartão que espera o seu sim mostra o resultado, e diz quando ninguém o anotou
- Mostrar a resposta do comando que falhou: o erro aparece dobrado embaixo do comando, na lista de passos
- Mostrar a lista do que o agente vai fazer: cada item anotado por ele fica marcado quando termina, embaixo da etapa
- Mandar um recado a quem está trabalhando: você corrige o rumo sem parar a tarefa, e o cartão diz quando o recado foi lido; muda uma regra do app, com o seu sim
- Perguntar se a entrega serviu: um toque na tarefa entregue fica guardado neste computador, e a "Gestão" soma
- Juntar uma foto à ideia ou à resposta: a foto fica guardada neste computador e vai só para o agente que lê a ideia ou a resposta

## Question

Which features do the ready component libraries for AI applications point to, which of them does this window lack, and which would let more be delivered with less of the person's time?

## Options compared

Nothing was installed, built or measured. "Maker" marks what somebody says of their own product.

### The libraries

**One thing changed under the question: the AI Elements of Vercel moved.** Its last release, of 2026-10-14, only announces the end of the project for the end of November 2026 [4], and its page sends new projects to shadcn/ui [5].
There, since October 2026, "AI Elements" is a set of 21 patterns with no package: one copies the code [2]. So the first and the last library of the issue are now one.

| Library | Licence | Last release | Size | React 19, Tailwind 4, Vite 6 | Without a server of its own |
|---|---|---|---|---|---|
| AI Elements, the old one of Vercel | Apache 2.0 [6] | 1.9.1, 2026-10-14 [4] | Not found | React 19 and Tailwind 4 (maker) [5]. It asks for a Next.js project [5], not Vite | Not said |
| shadcn/ui, with the new AI Elements | MIT [17] | CLI 4.24.1, 2026-12-04 [18] | Copied code: Trace is some 6 kB of source [20], Code Block some 9 kB [47]. In the version we read, Trace needs Collapsible [20], which needs Base UI [21], a package of 11.1 MB unpacked [22]. Its own package of behaviours has 56 kB and needs nothing else [51] | React 19 and Tailwind 4, yes (maker) [19]. It has a guide for Vite, which names no version [46] | The examples of Plan and Tool read the AI SDK [24][28], but Trace itself reads no such data [28], so ours could feed it (our reasoning) |
| assistant-ui | MIT [7] | 0.16.0, 2026-12-24 [8] | 3.1 MB unpacked [7]; **176 kB in our build**, on demand (`docs/decisions.md`) | Yes: this window runs it with the three (`ui/package.json`) | Yes: `ui/src/screens/Steps.tsx` gives it only our own data |
| CopilotKit | MIT [10] | 1.93.2, 2026-12-26 [11] | `react-core` alone is 11.4 MB unpacked, with charts, maths and maps beside it [10] | React 19, yes [10]. The guide names Vite, with no version [12]. Tailwind: not found | **No.** A page alone needs a runtime server of its own [12] |
| prompt-kit | MIT [15] | None found; last commit 2026-09-28, of its showcase [16] | Copied code; not measured | React 19 [52]; its own project uses Tailwind 4 [15]. Vite: not said | Not said. Steps and Feedback Bar take plain props [36][53] |

- **An unpacked size is not what a window loads.** It only orders them. The site that measures the built size refused to answer (see "What was tried").
- **CopilotKit is out.** Hard rule 4 of `AGENTS.md` keeps the policy of the page as it is, and that policy allows no connection (`docs/decisions.md`, "the page comes from a private address").
- **The room is small.** The newest measure of the whole app with 40 projects peaked at 331 to 338 MB of the 400; an older one, with the list of all the tasks open, reached 411 for a moment (`docs/decisions.md`).

### The features, joined

AE is the new AI Elements of shadcn/ui [3], SH its base components [23], AU assistant-ui [9], CK CopilotKit [13][48], PK prompt-kit [14]. A library that is missing in a row means that we did not see the part in the pages we read, not that it has none.

| Feature | In | Here today | What more it would let be delivered |
|---|---|---|---|
| Plan and steps, todo list | AE (Plan, Queue, Task), AU, PK (Steps) | **Part.** Stages of the driver and a bar (`ui/src/screens/Task.tsx`), never the agent's own list | A run on the wrong path is seen early. **Proposed, 3** |
| Reasoning that folds | AE, AU, PK | **Has it.** Thoughts in italics, commands folded (`ui/src/screens/Steps.tsx`) | |
| Tool call with input and result | AE, AU, CK, PK | **Part.** The command and a refusal, never what it answered (`docs/driver.md`: `<tool> <detail>`) | The cause of a failure without leaving the window. **Proposed, 2** |
| Files changed, test results | AE (File Tree, Test Results) | **Part.** Work enters only when the checks passed, or on the word of the driver where a project has none (`ant_farm/acts.py`), and the card of a held run gives the driver's reason for holding it: it changes a screen, the rules or how the program works (`ui/src/lib/request.ts`), it deletes a file, the review has open points (`ui/src/lib/projects.ts`). The rest is the agent's own text (`docs/data-sources.md`, "Ready to be let in"). Which files, how large, which checks and what the review found are not there | A yes that rests on facts. **Proposed, 1** |
| Approval before an act | AE, AU, CK | **Has it**, for letting work in, with a dialog of Windows (`ui/src/screens/Deeds.tsx`). The ready part asks before each command [50] | Little: a run that nobody watches would stop at each one |
| Questions with options | SH (Questionnaire, since August 2026 [1]) | **Has it**, up to 8 one by one, with a way back, as the ready part [49] (`ui/src/lib/interview.ts`) | |
| Sources | AE, AU, PK | **Part.** They are in the text of a research (`ui/src/screens/Reports.tsx`) | Little: the person reads the part in Portuguese |
| Context and spending meter | AE, AU | **Part.** The plan limit in the header (`ui/src/screens/Limits.tsx`), the usual use (`ui/src/lib/management.ts`) | Little: the ready part of AE shows how full the context is, and no cost [29], which helps nobody decide here. Spending for each task is asked in #43 |
| Queue of messages | AU | **Does not**, for a run at work. An answer goes only to one that waits (`docs/driver.md`) | A correction without a stop. **Proposed, 4** |
| Checkpoint and going back | AE, AU | **Does not.** A stop keeps the work (`docs/decisions.md`) | Named in the map of #43 as work of a program. The ready parts only draw the point: the app has to go back by itself [30][31]. Claude Code can undo its own edits, and says that this does not replace git [35] |
| Branch of an answer | AU | **Does not** | Two tries of one task cost twice the limit. For the look, alternatives are #16 |
| Artifact beside the talk | AU (Artifact, Canvas) | **Has it, in its way.** Pictures in a request (`ui/src/screens/Request.tsx`), researches (`ui/src/screens/Reports.tsx`) | A preview before the start is #111 |
| Choosing the model | AE, AU | **Does not.** The window shows which one works, and gives the driver only a number (`docs/driver.md`) | Asked in #43 and near to #23 |
| Attachments | AE, SH, AU, PK | **Does not.** An idea and an answer are text (`ui/src/lib/bridge.ts`) | Showing in place of explaining. **Proposed, 6** |
| Suggestions | AE, AU, CK, PK | **Has it, in its way.** Options, and next steps that become tasks (`ui/src/screens/Reports.tsx`) | |
| Voice | AU, CK | **Does not** | Windows types by voice in text boxes, Portuguese of Brazil included, with an internet connection [37] |
| Was it useful? | PK (Feedback Bar) | **Does not** | A judgement no program can make. **Proposed, 5** |
| A subagent and its steps | AE | **Does not** | Little, until a driver writes them |

### The six that are proposed

The order and the value are our reasoning. **Own code in all six**, for three reasons: the window already has its folds, lists and buttons; the parts draw data that somebody else must bring; and each library has its look, while the colors here come from one file (`ui/src/tokens.css`).

| | Home, which exists | What the ready part does | What is missing here |
|---|---|---|---|
| 1. What changed | The card of the task that waits, whole under "Detalhes" | File Tree takes a list of files that the app gives [26]; Test Results draws suites that a tool gave back [25] | For work that waits for the yes `ant_farm/github.py` asks for the title, the text, the commit and whether it comes from a fork, and at the click for the state of the checks as one word. The names of the files of a waiting task are already read (`_changed` in `ant_farm/parts.py`); the lines and each check have to be asked for. The ledger has `change` and `reviews`, in a line for each run that ended (`docs/driver.md`), so what the review found may need a new optional field in the state of a held run |
| 2. The answer of a failed command | The steps in the card | Tool shows a failed call as a line that opens to its error [28] | A new optional line in `run.log`, cut to a few lines. Claude Code can give a program its events as they come, and the page names calls and results of tools among those of a subagent [34]; for the main talk it does not say so outright, and whether the driver gets and can write them is not proven. An output can hold a secret or a path: it stays in the records and is drawn as text |
| 3. The agent's list | The card of the task that runs, under the bar of stages | Queue reads the newest list that the agent wrote with a tool [27]; Plan replaces the list in place [24] | A new optional line in `run.log`. A list is what the agent says, not proof, so it never moves the bar |
| 4. A message without a stop | The card of the task that runs, in the field that an answer uses | It lists what was sent meanwhile, and lets one take it back [32] | The driver has to keep the session open for messages; Claude reads one after the tool calls that are under way [33]. A new command in `docs/driver.md`, perhaps with a new version. **It changes hard rule 2 of `AGENTS.md`**, which lets the window leave the driver only a stop or an answer, and an answer goes to a run that waits (`docs/driver.md`). A change to the rules waits for the owner's yes (`docs/workflow.md`, Merge) |
| 5. Was it useful | The card of the delivered task; the sum in "Gestão" | Two callbacks and a title, nothing more [36] | A file of our own, on this computer. It serves #43, where for idea, plan and look only the person can judge (`docs/research/2026-12-28-skill-for-each-phase.md`) |
| 6. A picture | The field for an idea, and the one for an answer | Preview, progress and removal [9] | Claude takes pictures in a message [33], but an answer of the standard has only `text` (`docs/driver.md`). Agents already read the ideas that wait, as text, with `ideas` of `ant_farm/dev_control.py` (`docs/data-sources.md`, "The ideas"): that command and the file of the ideas would have to carry the picture, or say where it lies. On a task without a run the answer is a public comment, so there it cannot be offered |

What each costs in memory was not measured. 1 to 5 are lines of text in a card that is there; a picture is the only heavy one, and `docs/driver.md` already limits those of a request to 4 MB each.

**What must be said on screen** (hard rule 6): "ninguém anotou" when the driver wrote no result, no list or no review. An older driver writes none of them.

### Already asked for, and not proposed again

| Asked in | What |
|---|---|
| #43 | The agent and the skill of each phase, seen and changed; what each task spent; two skills compared; going back, as work of a program |
| #23 | Agents of one's own |
| #111 | The plan and a preview before the start (`docs/choices.md`, "Before a go") |
| #16 | Alternatives of the look, side by side |

These come from the files of this session and of this repository. The list of open issues could not be read, so another one may ask for something that is proposed here.

### Skills: how a person sees, adds, turns on and compares them

| Product (maker) | Sees | Adds | Turns on and off | Compares |
|---|---|---|---|---|
| Claude Code [38] | A menu of the loaded ones, and a report of what each costs in context and how often it is used | A folder, or a plugin | A key in the menu, with four levels from on to off | Runs with and without it; a command does that for a plugin and scores both |
| Claude, the app [39] | A list with a short description and the date | Uploads a package, or takes one that was shared | A switch for each | Not described |
| ChatGPT and Codex [40] | A list in the side bar; a command in Codex | Describes it, shows it once, writes it, or installs a chosen one | A line in a settings file; no switch is described | Not described |
| JetBrains AI Assistant [41] | A settings page with the sources | A button, for the program, the project or one agent | A button turns it off | Only a try of one |
| skills.sh [42] | A public list ordered by installs | One command | Not described | Only by installs, which says how known it is and not how good (our reasoning) |
| CopilotKit [43] | A panel with the talks each came from | Proposed from past runs, and a person approves | Delivery on or off, a version pinned. The learning itself is not offered in the plans of today | Not described |

- **Of the other four libraries, none has a part for this** in the lists we read [3][9][14][23]. What assistant-ui and shadcn/ui call skills are texts that teach a coding agent to use them [44][45]. CopilotKit has a panel, but in the dashboard of its own product and not as a part to copy [43]: an example to look at.
- **The window shows no skill today:** the word is nowhere in `ui/src`.
- **For #43:** three things to take are the switch for each skill, what it costs beside how often it is used, and the pinned version. The comparison with and without is rare: of the six, only Claude Code describes it. Its home would be "Gestão", with the name of the skill on the card of the task (our reasoning).
- The maker of Claude advises to read a skill before it is turned on, because it can carry orders or code that do harm [39].

## Recommendation

**First 1 and 2, the proof before the yes, with own code and no new library.** Our reasoning:

- For work that is held, the yes is an act that only the person can do (hard rule 2 of `AGENTS.md`). The checks have passed by then, and the card already gives the driver's reason for holding the work, as a screen, the rules or a deleted file (`ui/src/lib/request.ts`, `ui/src/lib/projects.ts`). What lacks is which files, how large, which checks and what the review found: for these the person opens GitHub or trusts the text of the author.
- Both are read-only, call no AI, and need no change that an older side would misread: a new optional field takes no new version (`docs/driver.md`).
- Half of 1 needs no driver: the names of the files are already read (`_changed` in `ant_farm/parts.py`), and GitHub knows the lines and the checks. What the review found, and all of 2, need a driver that writes more, so 2 begins with a look at whether it can.

Then 3 to 6, in their order. 4 is the largest: it needs the owner's yes for a change of hard rule 2, and begins with a look at how the driver talks with its agent; if that turns out hard, 5 can go before it. 6 comes last, though it helps from the first picture: it is the only heavy one, it changes two ways to the agent (the ideas and the answer), and it cannot go with an answer that is a public comment. For ideas alone it needs no driver, so that half could come sooner.

**Libraries:** keep assistant-ui for the steps, where it is loaded on demand, and add none. The patterns of shadcn/ui are worth reading as drawings: what a line says while it runs, when it failed, when it was denied [28].
What would change this: a real conversation with an agent inside the window. Then the message list and the queue of assistant-ui are the first to try, because its weight is already paid (`docs/decisions.md`, "ready parts instead of our own").

## What was tried

- The pages of the makers first, then the package registry and the releases on GitHub. Most pages were read through a tool that answers questions about a page, so a part can have been missed.
- **The built size:** the site that measures packages refused three times (error 403). So only the unpacked sizes and our own 176 kB are given.
- **The open issues of this repository** were not read: its address has the name of its owner. The numbers come from the issue, its goal and the documents here.
- **The page of LobeHub about skills** did not open (error 404), and what a search said of it is not used.
- The old site of AI Elements gave no list of its parts, so the table uses the new one.
- The pages of CopilotKit that we read name no part for reasoning, sources or branches. Its longest reference was not read.

## Not proven

- That any of the six saves time. No figure of how long the person takes to say yes was looked for; "Gestão" has one ("Esperaram para entrar").
- That Trace, or any other copied part, works in this window with its policy. Only assistant-ui is known to.
- What each feature weighs in memory. Measure with `tests/measure_window.py` when one is built.
- Whether the driver can write what a failed command answered (feature 2, half of the recommended option), can keep a session open for a message, can write the list of the agent, and what it records of a held run, the findings of the review included: its code is not here.
- Whether typing by voice works in this window: Windows promises it for text boxes in general, and nobody tried here.
- That the issues named are still open, and that none of the others asks for one of the six.
- The seven places of the window as #225 counts them: `docs/design.md` names the land, the nest, the list of the day, the card and the thin bars, and every home above is in one of these or in "Gestão", which exists.

## Sources

1. [shadcn/ui: list of changes](https://ui.shadcn.com/docs/changelog), no date, read 2026-12-28
2. [shadcn/ui: Trace, Code Block and AI Elements](https://ui.shadcn.com/docs/changelog/2026-10-ai-elements), 2026-10, read 2026-12-28
3. [shadcn/ui: the 21 AI Elements](https://ui.shadcn.com/docs/ai-elements), no date, read 2026-12-28
4. [AI Elements of Vercel: releases](https://api.github.com/repos/vercel/ai-elements/releases?per_page=3), 2026-10-14, read 2026-12-28
5. [AI Elements of Vercel: documentation](https://elements.ai-sdk.dev/docs), no date, read 2026-12-28
6. [AI Elements of Vercel: licence](https://raw.githubusercontent.com/vercel/ai-elements/main/LICENSE), 2023, read 2026-12-28
7. [assistant-ui: the package](https://registry.npmjs.org/@assistant-ui/react/latest), no date, read 2026-12-28
8. [assistant-ui: release 0.16.0](https://api.github.com/repos/assistant-ui/assistant-ui/releases/tags/@assistant-ui/react@0.16.0), 2026-12-24, read 2026-12-28
9. [assistant-ui: index of its parts and guides](https://www.assistant-ui.com/llms.txt), no date, read 2026-12-28
10. [CopilotKit: the package react-core](https://registry.npmjs.org/@copilotkit/react-core/latest), no date, read 2026-12-28
11. [CopilotKit: releases](https://api.github.com/repos/CopilotKit/CopilotKit/releases?per_page=3), 2026-12-26, read 2026-12-28
12. [CopilotKit: first steps](https://docs.copilotkit.ai/quickstart), no date, read 2026-12-28
13. [CopilotKit: repository](https://github.com/CopilotKit/CopilotKit), no date, read 2026-12-28
14. [prompt-kit: list of its parts](https://www.prompt-kit.com/docs/introduction), no date, read 2026-12-28
15. [prompt-kit: its package file](https://raw.githubusercontent.com/ibelick/prompt-kit/main/package.json), no date, read 2026-12-28
16. [prompt-kit: newest commits](https://api.github.com/repos/ibelick/prompt-kit/commits?per_page=3), 2026-09-28, read 2026-12-28
17. [shadcn/ui: licence](https://raw.githubusercontent.com/shadcn-ui/ui/main/LICENSE.md), 2023, read 2026-12-28
18. [shadcn/ui: releases](https://api.github.com/repos/shadcn-ui/ui/releases?per_page=5), 2026-12-04, read 2026-12-28
19. [shadcn/ui: Tailwind 4 and React 19](https://ui.shadcn.com/docs/tailwind-v4), no date, read 2026-12-28
20. [shadcn/ui: code of Trace](https://ui.shadcn.com/r/styles/base-nova/trace.json), no date, read 2026-12-28
21. [shadcn/ui: code of Collapsible](https://ui.shadcn.com/r/styles/base-nova/collapsible.json), no date, read 2026-12-28
22. [Base UI: the package](https://registry.npmjs.org/@base-ui/react/latest), no date, read 2026-12-28
23. [shadcn/ui: list of components](https://ui.shadcn.com/docs/components), no date, read 2026-12-28
24. [AI Elements: Plan](https://ui.shadcn.com/docs/ai-elements/base/plan), no date, read 2026-12-28
25. [AI Elements: Test Results](https://ui.shadcn.com/docs/ai-elements/base/test-results), no date, read 2026-12-28
26. [AI Elements: File Tree](https://ui.shadcn.com/docs/ai-elements/base/file-tree), no date, read 2026-12-28
27. [AI Elements: Queue](https://ui.shadcn.com/docs/ai-elements/base/queue), no date, read 2026-12-28
28. [AI Elements: Tool](https://ui.shadcn.com/docs/ai-elements/base/tool), no date, read 2026-12-28
29. [AI Elements: Context](https://ui.shadcn.com/docs/ai-elements/base/context), no date, read 2026-12-28
30. [AI Elements: Checkpoint](https://ui.shadcn.com/docs/ai-elements/base/checkpoint), no date, read 2026-12-28
31. [assistant-ui: Checkpoints](https://www.assistant-ui.com/elements/checkpoint-history.md), no date, read 2026-12-28
32. [assistant-ui: Message queue](https://www.assistant-ui.com/elements/message-queue.md), no date, read 2026-12-28
33. [Claude: send messages to an agent that runs](https://code.claude.com/docs/en/agent-sdk/streaming-vs-single-mode), no date, read 2026-12-28
34. [Claude Code: run it from a program](https://code.claude.com/docs/en/headless), no date, read 2026-12-28
35. [Claude Code: checkpoints](https://code.claude.com/docs/en/checkpointing), no date, read 2026-12-28
36. [prompt-kit: Feedback Bar](https://www.prompt-kit.com/docs/feedback-bar), no date, read 2026-12-28
37. [Windows: type by voice](https://support.microsoft.com/en-us/windows/use-voice-typing-to-talk-instead-of-type-on-your-pc-fec94565-c4bd-329d-e59a-af033fa5689f), no date, read 2026-12-28
38. [Claude Code: skills](https://code.claude.com/docs/en/skills), no date, read 2026-12-28
39. [Claude, the app: use skills](https://support.claude.com/en/articles/12512180-use-skills-in-claude), no date, read 2026-12-28
40. [ChatGPT and Codex: skills](https://learn.chatgpt.com/docs/build-skills), no date, read 2026-12-28
41. [JetBrains AI Assistant: the page of skills](https://www.jetbrains.com/help/ai-assistant/settings-reference-skills.html), 2026-04-02, read 2026-12-28
42. [skills.sh: documentation](https://www.skills.sh/docs), no date, read 2026-12-28
43. [CopilotKit: Automatic Learning](https://docs.copilotkit.ai/learning), no date, read 2026-12-28
44. [assistant-ui: skills for coding agents](https://www.assistant-ui.com/docs/llm), no date, read 2026-12-28
45. [shadcn/ui: its skill for coding agents](https://ui.shadcn.com/docs/skills), no date, read 2026-12-28
46. [shadcn/ui: installation with Vite](https://ui.shadcn.com/docs/installation/vite), no date, read 2026-12-28
47. [shadcn/ui: code of Code Block](https://ui.shadcn.com/r/styles/base-nova/code-block.json), no date, read 2026-12-28
48. [CopilotKit: the ready chat](https://docs.copilotkit.ai/prebuilt-components/chat), no date, read 2026-12-28
49. [shadcn/ui: Questionnaire](https://ui.shadcn.com/docs/components/questionnaire), no date, read 2026-12-28
50. [AI Elements: Confirmation](https://ui.shadcn.com/docs/ai-elements/base/confirmation), no date, read 2026-12-28
51. [shadcn/ui: the package of behaviours](https://registry.npmjs.org/@shadcn/react/latest), no date, read 2026-12-28
52. [prompt-kit: installation](https://www.prompt-kit.com/docs/installation), no date, read 2026-12-28
53. [prompt-kit: Steps](https://www.prompt-kit.com/docs/steps), no date, read 2026-12-28
