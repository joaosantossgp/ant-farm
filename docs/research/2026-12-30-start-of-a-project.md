# What a project made by agents has to settle at its start

## Em português, para decidir

### Título

O que um projeto feito com agentes precisa ter no começo

Um projeto costuma nascer de uma dor: algo que incomoda e que você quer resolver. Esta pesquisa procurou o que precisa estar claro nessa hora, quando quem constrói são
agentes. Juntou três tipos de fonte: estudos, ferramentas do mercado e relatos de quem já fez, também no Brasil. Nada foi testado aqui.

**Aviso.** Não achamos nenhum estudo sobre o seu caso exato: uma pessoa que não programa, tocando um projeto inteiro com agentes. O que segue junta pedaços próximos.

**O que descobrimos**

- **Em correções de programas, poucas perguntas boas renderam quase tudo.** Um pedido vago deu certo em 22 de cada 100 vezes. Com umas 3 perguntas, feitas por uma IA treinada só para perguntar, em 37. Com tudo explicado, em 42. IAs comuns precisaram de umas 5, e nem todas chegaram lá: conta mais a qualidade da pergunta do que a quantidade.
- **O agente raramente pergunta sozinho.** Quando falta algo, ele supõe e segue. O app precisa mandar perguntar, e mostrar o que foi suposto.
- **Conferir rodando ajuda.** Quando o agente testou o que fez e consertou o que falhou, o resultado melhorou. Já o plano grande escrito antes quase não foi testado: não há prova de que ajude, nem de que atrapalhe.
- **Dizer o que é proibido ajuda, mas não garante.** Com o limite escrito, os agentes quase não passaram dele num teste. Mas, quando alguém reclama de um agente, muitas vezes é porque ele quebrou um limite. Por isso, no que é grave, o app deve impedir, e não só avisar.
- **Preparar muito não garantiu.** Num caso, depois de semanas de preparo e 47 tarefas fechadas, o dono não conseguia nem entrar no sistema. Quem conta não diz que a culpa foi do preparo.
- **O arrependimento mais contado** é deixar o agente decidir sozinho como o projeto se divide e como os dados são guardados. Três pessoas também contaram que um agente apagou dados ou arquivos; nem todas conseguiram recuperar.

**O que você diz no começo.** São quatro coisas, e a dor vem primeiro:

1. **A dor**: o que incomoda hoje, e a quem.
2. **Como você vai saber que resolveu**: uma coisa que você vai conseguir fazer e hoje não consegue. É ela que você testa no fim.
3. **O primeiro pedaço**: o menor que já alivia a dor, e o que fica de fora por agora.
4. **O cuidado**: quatro perguntas de clique: quem vai usar, quanto custa um erro, se tem dinheiro ou dado privado, e quanto tempo o projeto vai durar. Com as respostas, o app escreve uma lista do que nunca pode acontecer, e você corrige.

**O que o agente pergunta depois.** Só o que ele não consegue descobrir e que muda o resultado: até 5 perguntas, uma por vez, cada uma com a resposta que ele recomenda.
O resto ele decide e mostra numa lista, "decidi por você", que você corrige se quiser. Para o visual, ele mostra opções em vez de perguntar.

Somando tudo, são umas 12 respostas suas: três frases, quatro cliques e até 5 perguntas.

**O que o app faz sem te pedir nada**

- Separa os dados de verdade dos de teste, e deixa um jeito de voltar atrás.
- Prepara conferências que rodam sozinhas a cada mudança.
- Escreve como o projeto se divide e como guarda os dados, com outro agente revisando. **Isto é aposta nossa:** nos relatos, quem consertou esse problema foi uma pessoa que programa, e não achamos prova de que um segundo agente faça o mesmo.
- Faz primeiro um caminho simples funcionar do começo ao fim, para você usar logo.

**Quando a dor cresce.** Um projeto pequeno vira outra coisa. Três sinais pedem uma parada para reforçar: outras pessoas começam a usar, entram dados de verdade ou dinheiro, ou boa parte
do trabalho passa a ser consertar o que já funcionava. Aí o app refaz as quatro perguntas de clique, e o cuidado sobe junto. Também é ideia nossa, tirada de poucos relatos.

**O que arrisca.** Muitos dos estudos são recentes e ainda não passaram por revisão de outros cientistas. Os relatos são de quem quis contar. O número de 5 perguntas é escolha nossa: ninguém mediu o ideal para um projeto inteiro.

**Como se volta atrás.** Cada peça é separada: tira-se uma pergunta ou muda-se o limite, e o resto continua.

### Pergunta

Como um projeto novo deve começar?

- **Conversa curta que parte da dor**: você diz as quatro coisas, responde até 5 perguntas, e testa logo um primeiro caminho; o plano cresce a cada pedaço
- **Só a frase e os cliques**: começa mais rápido; o agente supõe mais, e você descobre depois o que ele entendeu errado
- **Plano completo antes de tudo**: cada parte escrita e aprovada antes de construir; pede mais de você. Quase não foi testado para quem não programa, mas uma pessoa que nunca tinha programado, com décadas de experiência em produtos, conta que fez um app assim

Recomendada: Conversa curta que parte da dor. Pede pouco de você e deixa você usar cedo, que é onde um erro de entendimento aparece. É a nossa leitura das fontes, e não algo provado.

### Próximos passos

- Começar um projeto pela dor: a pessoa diz as quatro coisas em uma tela, e vê o que o app entendeu antes de qualquer tarefa
- Limitar as perguntas do agente no começo: até 5, uma por vez, com recomendação, e uma lista do que ele decidiu sozinho
- Tirar das respostas de clique o que nunca pode acontecer: a lista aparece para corrigir, e o app impede o que é grave
- Pedir um primeiro caminho que funciona: o primeiro foco só fecha quando a pessoa faz de verdade o que queria fazer
- Avisar que um projeto mudou de tamanho: o app nota os sinais e refaz as perguntas do cuidado

## Question

What has to be known or decided at the start of a project that autonomous agents build and one person who does not program directs? Which of it must the person say, which should the agent ask, and which should a
program settle with no question?

## How to read the evidence

- **Study**: a paper. "Preprint" means that we found no reviewed venue. Most figures were taken from the page of the paper by a reading tool, so one that carries a decision deserves another look.
- **Product**: what the maker says of its own tool. It shows what is usual, and not that it works.
- **Account**: one person or team that tells what they did. The counts are of a sample that is not representative.

## What the studies say

| Finding | Figures | Limits | Source |
|---|---|---|---|
| Missing information hurts, and a few good questions recover most of it | Vague requests 22.4%; 3.0 questions of a model trained to ask 36.8%; the whole issue 41.6%. GPT-5 needed 5.1 for 35.6%, and GPT-5 Nano with 5.2 reached 29.6% | Fixes of bugs, all questions in one turn, and an invented user who knew every answer. So the quality counts, and this sets no limit. Preprint | [1] |
| Agents rarely ask unless told to | Without an explicit prompt the models almost never did | The same kind of task | [2] |
| Interviewers made of AI miss what nobody said | The best drew out 32% of the needs left unsaid, and about 1% of those on visual style | Invented users, websites. The models mostly did not ask about style, so it does not show that asking fails. Preprint | [3] |
| Checks that run in a loop help | 15.5 to 23.7 points more. The other group had the same checks written down, so the loop made the gain | 20 web applications. With a weak model as its own judge the gain was gone. Preprint | [4] |
| A long document alone does not give the whole product | The best agent passed some 40% of the tests, and 59% when it could see them | Libraries, one run each. Preprint | [5] |
| Specifications: no effect found | 88,052 pull requests, no less rework and no fewer defects | "Specification" mostly meant a link to a ticket, and few of the changes were by an AI. So the tools of today remain untested | [6] |
| Files of context: no clear gain in success | Some 20% more cost | Python only. An earlier version said that they did harm, and the current one does not. A small study found less time, and did not look at whether the result was right [8] | [7] |
| In real use, vagueness is not the first cause of trouble | Of 16,118 episodes, 36% came from an instruction that was there and not followed, 15% from a vague one. 38% broke a limit that had been stated | Labels by an AI. The shares are of episodes in which somebody complained, and not of all the limits given | [9] |
| Saying what is allowed keeps an agent inside it | Without that text, acts out of scope went from between 0 and 4% to between 16 and 21% | Claude Code only, with three models. The authors call it an upper bound. Preprint | [10] |
| Runs often fail from a false premise, and in silence | 30.7% of the decisive errors; 28% of the failures gave no sign | Tasks in a terminal, labels by an AI. The premises are about the task and the machine, and the authors want the agent to check them. Preprint | [11] |
| Much preparation was no guarantee in one project | Weeks of requirements, 47 of more than 180 issues closed, checks passing, and the owner could not sign in | One case, told by who lived it, an architect at a large maker of software. The authors do not blame the preparation, and did not test their remedy, an early trial by a person. Preprint | [12] |
| People who do not program give less context and get lost more when they check | 162 people. No difference found in how much they plan | They describe themselves. Preprint | [13] |

**Older research.** In 228 companies the problems named most were hidden requirements, poor communication with who asked and goals that move [14]. That is opinion, and it still fits. Two famous figures are left out on
purpose: that a late fix costs far more found no support in 171 projects [15], and the percentages of the Standish reports are disputed.

## What the market asks

| Product | At the start | How many |
|---|---|---|
| Spec Kit [16] | A free description, then what is missing, by its effect | Up to 3, then up to 5, one at a time |
| Agent OS [17] | The problem, for whom, what is different, the first version, later, the technology | 6, one at a time |
| Conductor, of Google [18] | Product, tone, technology, way of working | Up to 4 on the product |
| Lovable [19] | What, for whom, why, the one key action | 4 that the person answers alone |
| Base44 [20] | Goal, public, flows, and the look from 4 previews | Only what is missing |

- **What they share:** the problem and why, for whom, what the first version does, what stays out, how one knows it is done. The technology comes later.
- **A hole, by our reading:** in the pages we read, no builder for people who do not program asks first about private data, money or what must never happen.
- **Older practices that fit one person:** a limit of how much the thing is worth and a list of what will not be done, from Shape Up [21].

## What people tell

- **Architecture and the shape of the data decided early: 9 accounts, 1 against.** One threw away the first month of three, and what cured it was that the author, who programs, took
  back every decision of design [22]. Who is against says that the right system comes out of the iteration, and had tests, checks and security scans on every commit [23].
- **Checks that do not rest on the word of the agent: 8.** A Brazilian team tells of work declared done that was not [24]. Two warn that tests alone gave false comfort.
- **Heavy specifications: 6 against, though 8 want things settled before the code.** In one trial of one feature: 2,577 lines of text for 689 of code, and some ten times slower; its author, who programs, asks whether the tool is
  meant for people who do not [25]. One person who had never written production code, with decades of work on products, made an app with full documents; it was under review by the store when they told it [26]. That is the account nearest to
  this case, and it goes against the recommendation. What most like is a short plan for the next piece.
- **A small first piece with a written limit: 6.** One person who does not program allows three things that must be there, at most [27].
- **Data or files deleted by an agent: 3.** In one, the test and the real data were the same database; the data was recovered [28].
- **A project that grew:** in the project of somebody who does not program, about half of the sessions of the third month went to not breaking what worked, by the part of the text that the AI wrote. Precise requests, a file of rules and an independent audit came later [29].
- **How many questions:** interviews of 13 to 40 are told. In one of 22, some 5 changed the architecture and 1 was truly for the person. Who was asked proposed a list of the rest as "assumed, correct it if wrong" [30]. Seven to nine at once was too many for two people [31].

The counts come from the notes of the search, and only one or two accounts of each are linked here. They say how often a thing was told, and not how often it happens.

## Who settles what

Our reasoning, from the three kinds of source together. **No study tested this set as a whole.**

| | What | Why there |
|---|---|---|
| The person says | The pain and whose it is; the one thing they will be able to do; the first piece and what stays out; the four answers of `ant_farm/levels.py` | Only they know it, and it is what most tools ask |
| The agent asks, up to 5, one at a time, each with the answer it recommends | What it can neither find nor try, and what changes the result | The gain flattens after a few [1], and in one long interview most questions did not need the person [30]. One at a time and with a recommendation is what people say they like, and no study measured it |
| The agent decides and shows | All the rest, as a list to correct | Our bet: the person cannot correct what they do not see. A false premise about the task or the machine is for the agent to check [11], and a list does not replace it |
| Shown, and not asked | The look, as options | Agents hardly ask about style [3], and options are easier to judge than words. Our reading |
| A program does | Real data apart from test data, a way back, checks at each change, the grave limits | When people complain, a broken limit is common [9]; three accounts of deleted data or files |
| An agent writes, another reviews | How the project is divided, who owns which data | The regret told most, and this person cannot judge it. **Our bet, and the weakest point here:** in the accounts a person who programs took these decisions, and no source shows that a second agent does as well |

**When it grows.** Three signs, drawn from few accounts: other people begin to use it; real data or money comes in; much of the work goes to repairing what already worked. The four questions are then asked again. No source tested this.

**What it asks of the person.** Three statements, four clicks and up to five answers: about twelve.

**Against the proposal of 2026-12-30** (one sentence, the four answers, the first focus): it holds, and lacks three things: how the person will know that it is solved, what must never happen, and what the agent supposed.

**What would change this:** a trial on a real new project where the 5 questions left out something that the person only noticed at the first use; or a study with real owners in place of invented users.

## What was tried

- Three separate searches on 2026-12-30: studies; makers of tools and official guides; accounts in English and Portuguese.
- Reddit refused to open. No podcast and no talk was heard. The proceedings of the Brazilian symposium on software engineering were not searched, so the Brazilian part is thin.
- One case that would fit best, of a product made by somebody who does not program, could not be opened.
- Several of the accounts are of people who sell something near to it.
- A second agent, which did not write this, opened the fifteen sources that carry the decision and tried to refute them. No source fell; six conclusions were too strong and were rewritten. The other sources were not opened a second time, except [26].

## Not proven

- That 5 is the right limit. It is our choice. One tool stops at 5, but for each feature and after up to 3 earlier [16], and the one study is of another kind of task [1].
- That a full plan is worse. It is almost untested for people who do not program, and the nearest account speaks for it [26].
- That a second agent can guard the architecture.
- That the set works for a whole project, or for weeks.
- That the three signs of growth come in time.
- That a person who does not program can always tell the one thing they will be able to do.

## Sources

All read on 2026-12-30.

1. [Asking what matters](https://arxiv.org/html/2604.14624)
2. [Ambig-SWE, ICLR 2026](https://arxiv.org/html/2502.13069v3)
3. [ReqElicitGym](https://arxiv.org/html/2602.18306)
4. [TDDev](https://arxiv.org/html/2605.17242)
5. [NL2Repo-Bench](https://arxiv.org/html/2512.12730v2)
6. [Specification artifacts do not reduce defects, ESEM 2026](https://drops.dagstuhl.de/storage/00lipics/lipics-vol394-esem2026/LIPIcs.ESEM.2026.84/LIPIcs.ESEM.2026.84.pdf)
7. [Evaluating AGENTS.md](https://arxiv.org/html/2602.11988)
8. [The impact of AGENTS.md on efficiency](https://arxiv.org/html/2601.20404v2)
9. [How coding agents fail their users, EMNLP 2026](https://arxiv.org/html/2605.29442)
10. [Overeager coding agents](https://arxiv.org/html/2605.18583)
11. [Failure of agents in the terminal](https://arxiv.org/html/2607.09510)
12. [Everything but the software](https://arxiv.org/pdf/2611.38898)
13. [From prompting to verification](https://arxiv.org/html/2605.24521)
14. [NaPiRE](https://www.arxiv.org/pdf/1611.10288)
15. [Are delayed issues harder to resolve?](https://arxiv.org/abs/1609.04886)
16. Spec Kit, [specify](https://github.com/github/spec-kit/blob/main/templates/commands/specify.md) and [clarify](https://github.com/github/spec-kit/blob/main/templates/commands/clarify.md)
17. [Agent OS, plan a product](https://github.com/buildermethods/agent-os/blob/main/commands/agent-os/plan-product.md)
18. [Conductor, setup](https://github.com/gemini-cli-extensions/conductor/blob/HEAD/skills/conductor-setup/SKILL.md)
19. [Lovable, best practice](https://docs.lovable.dev/tips-tricks/best-practice.md)
20. [Base44, the first prompt](https://docs.base44.com/Getting-Started/starting-from-your-first-prompt.md)
21. [Shape Up, write the pitch](https://basecamp.com/shapeup/1.5-chapter-06)
22. [250 hours in three months](https://lalitm.com/post/building-syntaqlite-ai/)
23. [From zero to production in a week, in Portuguese](https://akitaonrails.com/2026/02/20/do-zero-a-pos-producao-em-1-semana-como-usar-ia-em-projetos-de-verdade-bastidores-do-the-m-akita-chronicles/)
24. [Two apps in 5 and 3 days, in Portuguese](https://blog.codeminer42.com/?p=13363)
25. [Spec Kit through its paces](https://blog.scottlogic.com/2025/11/26/putting-spec-kit-through-its-paces-radical-idea-or-reinvented-waterfall.html)
26. [An app with full documents first](https://news.ycombinator.com/item?id=48925551)
27. [An app made by somebody who is not a programmer](https://dev.to/inuken/im-not-a-programmer-i-built-and-launched-an-app-from-my-iphone-with-claude-code-59mb)
28. [One database for test and production](https://www.saastr.com/replits-new-release-address-most-of-the-challenges-we-hit-vibe-coding-but-is-prosumer-vibe-coding-really-ready-for-commercial-apps-yet)
29. [A project that grew in three months](https://bagholderai.lol/blog/vibe-coding-a-real-business)
30. [An interview of 22 questions](https://github.com/mattpocock/skills/issues/1112)
31. [Seven to nine questions at once](https://github.com/mattpocock/skills/issues/789)
