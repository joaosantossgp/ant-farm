# Visual rounds: how to ask a person to pick a look

## Em português, para decidir

Hoje, quando um agente precisa que você escolha um visual, o app só sabe perguntar com palavras. Você lê "cartão largo" ou "cartão estreito" e imagina o
resto. Esta pesquisa procurou como mostrar as opções de verdade. Nada foi construído nem testado: tudo vem da leitura de páginas e dos arquivos deste projeto.

**O que já existe aqui.** O cartão da tarefa faz até oito perguntas, uma por vez. Ele marca a recomendada, deixa voltar à anterior e aceita um texto seu.
Faltam três coisas que você pediu: ver a opção, continuar outro dia depois de fechar a janela, e ver tudo junto antes de mandar.

**Três jeitos de mostrar.**

- **Ao vivo, no cartão.** Você clica em uma opção e a própria janela muda: cor, tamanho, espaço. No fim, passeia por ela com todas as escolhas juntas.
  Só serve para esta janela, e só para o que ela já sabe mudar. Um desenho novo não cabe, nem a troca de uma palavra.
- **Versões prontas, no modo de teste.** O agente constrói cada versão e você troca entre elas, com movimento e tudo. Mostra qualquer coisa. Mas ou
  você abre no seu computador uma janela com código ainda não revisado, ou todas as versões entram no app antes de você escolher.
- **Fotos.** O GitHub já fotografa as mudanças desta janela. As fotos de cada versão apareceriam no cartão, grandes, uma no lugar da outra. Serve também para outros
  projetos que tirem fotos. Não mostra movimento, e as escolhas juntas só aparecem depois que o agente as constrói.

**Quantas de cada vez.** Duas ou três. Mais que isso cansa, e fica difícil dizer a diferença.

**A recomendação pode influenciar.** Estudos mostram que uma opção que já vem marcada é mais escolhida. Sobre uma simples indicação, como a nossa, não achamos
estudo; é provável que também influencie. Por cautela, sugerimos que, no visual, a marca "recomendada" só apareça depois do seu primeiro clique, ou quando você
pedir. Você ainda pode trocar.

**"Nenhuma destas" tem de ajudar.** Sozinha, ela não diz nada ao agente. O app perguntaria qual chegou mais perto e o que incomoda nela, com respostas prontas
para clicar e um espaço para escrever. Escrever não seria obrigatório.

**O que muda para você, no jeito recomendado.** A pergunta chega no mesmo cartão de sempre. Você clica e vê: a janela muda na hora, ou aparece uma foto grande.
Hoje um clique já passa à próxima pergunta. Nas perguntas de visual, ele só experimenta: você vê todas as opções e segue quando quiser. Pode parar e voltar outro dia. No fim há uma lista com todas as escolhas, cada uma com um botão para mudar. O que você não escolheu aparece com a recomendação, e isso é dito.

**Quanto custa.** Nenhum programa novo e nenhuma assinatura. São seis tarefas, listadas abaixo, e as duas primeiras já melhoram as perguntas de
hoje. Quanto tempo levam, não medimos. Em projeto público, as fotos no GitHub são grátis; em projeto privado, gastam os minutos do plano.

**O que arrisca.** Uma foto pode ficar velha ou mostrar só um pedaço; por isso ela diz de quando é. Uma cor ruim pode deixar a janela difícil de ler; por isso um
programa confere antes, e o botão de voltar ao normal fica sempre visível. No jeito recomendado, nenhuma opção traz código para dentro da janela. E a sua escolha é um gosto, nunca
uma autorização para publicar ou gastar.

**Como se volta atrás.** Durante a pergunta, um clique devolve a janela ao normal, e fechar também. Se o jeito não agradar, tiram-se as amostras e a pergunta volta a
ser só de palavras: ela continua funcionando sem elas.

### Pergunta

Como o app mostra as opções quando pede para você escolher um visual?

- **Ao vivo ou por foto, no cartão**: você clica e a janela muda na hora; quando o desenho é novo, vê uma foto grande; é o que dá mais trabalho, mas chega em partes
- **Só ao vivo, no cartão**: você passeia pela janela com tudo aplicado; serve para cores, tamanhos e espaços desta janela, e não para palavras nem desenhos novos
- **Só fotos, no cartão**: mostra qualquer desenho parado, também de outros projetos; as escolhas juntas só aparecem depois
- **Versões prontas, no modo de teste**: mostra tudo, até movimento, mas só desta janela; pede abrir código ainda não revisado, ou pôr no app versões que serão jogadas fora
- **Só palavras, como hoje**: não custa nada; você continua imaginando como cada opção fica

Recomendada: Ao vivo ou por foto, no cartão. Você responde sempre no mesmo lugar, nenhum código de fora entra na janela, e cada parte já serve sozinha enquanto a outra não chega.

### Próximos passos

- Guardar o que você já respondeu: fechar a janela no meio das perguntas não perde nada, e você continua outro dia
- Mostrar tudo junto antes de mandar: uma lista com cada escolha, um botão para mudar, e o que ficou com a recomendação dito com clareza
- Perguntar melhor quando nenhuma serve: você aponta a que chegou mais perto e o que incomoda, com um clique
- Experimentar cores, tamanhos e espaços ao vivo: a janela muda ao clicar em uma opção, volta ao normal com outro clique, e só passa à próxima pergunta quando você manda
- Mostrar fotos nas opções: as fotos que o GitHub tira aparecem grandes no cartão, com a data de cada uma
- Usar em uma decisão de verdade: uma tarefa que espera um visual é a primeira, e vemos o que faltou antes de seguir

## Question

How should the window ask one person, who is not technical, to pick a look: what they click, how many alternatives they see at once, and what they see at the
end? The alternative has to be data that the page draws, because hard rule 4 of `AGENTS.md` and the policy in `ui/index.html` stay as they are.

## Options compared

Nothing was run. "Maker" marks what somebody says of their own product. The costs here are our reading of the code.

| Way | The person clicks | At once | At the end | Beyond what the window has |
|---|---|---|---|---|
| **A. Live, on the card** | An option; the whole window takes that look | One look, two or three options to go through | The window with every choice applied, to walk through | A closed list of values that may change; put on and take off; a click that tries and stays |
| **B. Prototypes in dev mode** | A version, in a window built from the branch | One, or copies side by side | The window with every choice applied | Most of the page side; a pick can be kept already: see below |
| **C. Pictures from GitHub** | An option; its picture, large | One large, the others small beside it | The chosen pictures in a row, each on its own | Pictures for each version, their download, a viewer; a click that tries and stays |
| **A and C on one card** | The same, whichever sample the option carries | The same | A for values; C for the rest, and it says so | Both lists, on one base |
| **Words only** | An option | Two to six lines | Nothing: the last question has the button that sends | Nothing |

### What the window has today

- **The interview.** `ui/src/lib/interview.ts` holds up to eight questions (`QUESTIONS` in `ant_farm/records.py`), one on the card at a time, with a way back, "Decidir o resto" and a line in the
  answer that names what was taken from the recommendation and not chosen.
- **A click goes on.** `pick` in `ui/src/lib/interview.ts` chooses an option and moves to the next question in the same click, so nobody can try the looks of one question in turn. And `Options` in
  `ui/src/screens/Task.tsx` writes "recomendada" from the start.
- **It forgets.** The draft lives in a `Map` of `ui/src/screens/Deeds.tsx`, "while the window is open". So stop and go on works until the window closes. `ant_farm/kept.py` is there to keep it.
- **No view of all the answers.** On the last question the button sends (`ui/src/screens/Deeds.tsx`).
- **An option is only a name and a meaning.** `_question` in `ant_farm/records.py` drops every other field. An older window would then show the question without its sample, and not break. By
  `docs/driver.md` a new optional field needs no new version.
- **A saved run holds one question.** Lists are only for a comment on a task without a run (`docs/driver.md`). A round inside a run needs a new optional field for a list.
- **Dev mode has the Python side and little of the page side.** `ant_farm/dev.py` keeps picks and the queue on disk. The page saves and reads back a pick in one place, outside dev mode: the answer to a research
  (`ui/src/screens/Reports.tsx`, by `dev_pick` and `dev_picks`), one option for each research and no comment. In `ui/src` we found no prototype file, no bar with versions, and nothing that takes the command `show`. `ui/src/lib/AGENTS.md` says that the fields of `ui/src/lib/prototypes.ts` wait for tools to come.
- **Pictures exist, for one version.** `tests/pictures.mjs` takes three views in two modes and two sizes, with invented projects. They are kept 14 days as a file to download
  (`.github/workflows/pictures.yml`), and the card only counts the pictures of a pull request (`docs/data-sources.md`).

### The three ways, in words

**A. A question with options on the card.** The card says "Pergunta 2 de 4: quanto espaço entre as linhas?" with three options. A click changes the window behind the card, and a strip says "Você está vendo: mais espaço. Voltar ao
normal". The next question keeps the look chosen before. After the last one comes a list of the choices, each with "Mudar", and the window wears all of them.

- *Needs:* the names of what may change, from `ui/src/tokens.css`, with the range of each; the strip; the end list; a draft on disk. In a question with samples a click only tries the option and "Próxima" goes on, which changes
  `pick` in `ui/src/lib/interview.ts`; and the mark "recomendada" waits for the first click. Questions in words can stay as they are.
- *Limits:* only this window. Its words are written inside the components ("Responder" in `ui/src/screens/Deeds.tsx`), not in the tokens, so another word cannot be tried in place: the options say both, or a picture shows them. The colors of the drawing are in `ui/src/scene/soils.ts`, not in the tokens, so they need their own entry. A new layout cannot be said in values, unless the page already has both.
- *Way back:* nothing is saved in the settings, so to close the window is enough.

**B. Prototypes in dev mode.** The agent builds the versions in its branch and asks the window to show them. The owner enters dev mode, sees a bar with the versions, goes through the places where they differ, picks and comments.

- *Needs:* the bar, the receiver of `show`, the pick with its comment (the way to keep it is there) and the end view, all on the page; a build of the branch on the laptop, and a window opened from it.
- *Limits:* the code of the branch runs in a window whose page can call every Python method, `act` among them, before a review. The policy does not stop it, because the build makes those files part of the page. The other
  way is to review and merge every version first, the ones that will lose included. One window at a time on the one laptop is why pictures went to GitHub (`docs/decisions.md`). It is only for this repository.
- *Way back:* close that window. The code of the versions that lost has to be taken out of the branch.

**C. Pictures of the page taken on GitHub (#74).** The card shows the first picture as large as the window lets it, and the options under it. A click, or an arrow key, puts another picture in the same place. At the end the chosen ones stand
in a row, with "cada foto mostra uma escolha por vez".

- *Needs:* a way for the agent to say which versions to photograph, so that `tests/pictures.mjs` takes each; the download by Python; a copy on the computer, because they expire; the viewer; the same click that only tries, and the mark that waits, as in A. Also a moment to take them: today only a pull request starts them
  (`.github/workflows/pictures.yml`), so a run that asks before it opens one has no picture to show.
- *Costs:* no money for a public repository (`docs/decisions.md`); a private one spends the minutes of its plan (`docs/research/2026-12-28-standard-project.md`). The code of the versions runs on the machine of GitHub, without a secret, and not here.
- *Limits:* no movement and no use. All choices together would be a picture for each combination: four questions of three options are 81 (our sum). So the whole is only seen in the pictures of the
  finished change, which `docs/workflow.md` already asks for.
- *Way back:* delete the copies. The question stays, in words.

### How tools let people compare

| Kind | What the person does | What we take |
|---|---|---|
| Pages of components: Storybook (maker) | Changes the inputs of a part, held as plain data, and it is drawn again. From an address only letters, digits, spaces, underscores and dashes are taken, against injected code [14] | An alternative is a few named values, checked against a narrow list |
| Look at another version: Flags Explorer of Vercel (maker) | Picks a value; by default only their own session changes, and the toolbar turns blue while something is changed [19] | Try it for oneself, with a sign that never goes away |
| Test of two versions: PostHog (maker) | Nothing: many users decide. Its example needs 3,600 people for each version [20] | Nothing. With one person there is no such test |
| Reviews of pictures: GitHub | Both side by side, a line to drag, or one over the other with a slider [16] | The same place and size for each picture |
| Reviews of pictures: Chromatic (maker) | Sees only what changed, opens discussions; it passes when all are settled and people approved [15] | Ask only about what differs |
| Photographs: darktable (maker) | Puts a chosen number side by side; zoom and movement go to all of them together [18] | A close look must show the same spot in each |
| Design: Figma (maker) | Gets several versions on one canvas, picks a direction, and refines or opens another [17] | A round can end in "closer to this one", and not only in a winner |
| Questions of an agent: Claude Code (maker) | Gets one to four questions of two to four options, each with an optional small drawing in text or HTML, and "Other" to write [21] | The shape is ours already. Its HTML is not for us: see below |

### How many, and in which order

- **Two or three at once.** Nielsen Norman Group, advisers on usability, say to make three to five and to let each person try two or three, because with more they tire and cannot say the differences [1]. It is
  advice from practice, not a figure from a study.
- **There is no magic number.** A joint study of 99 observations ties too much choice to how complex the set is, how hard the task is, how unsure the person is and how little effort they want to spend [2]. A person who
  is not a designer and answers in passing has the last three (our reasoning). For questions in words Pew advises four or five options at most, above all by telephone [3].
- **More than one, always.** People who saw a single design rated it higher and criticised it less than those who saw three. Seeing more did not bring more ideas on how to correct it [4]. So the owner should be asked what is wrong, not what to draw.
- **Together first, then alone.** What people prefer can turn around between judging options together and judging each by itself [5]. One lives with a look alone, so the last step before the choice should be that look in the whole window (our reasoning).
- **Side by side is for small parts.** Three copies of a window 1,366 points wide have 455 points each, and a letter of 14.5 px becomes one of 5 (our sum). Whole screens should take turns in one place.
- **Beware of the middle.** With sets of eight posters, 50 people picked the designs nearest the average more often when the set was more varied: 56% against 34% [6]. A small study with posters. Still, three options made as "little, medium, much"
  half answer themselves (our reasoning): make them differ in kind.
- **Order.** In questions answered alone, people lean to the first ones, so Pew shuffles them [3]. Today the order is the one of the agent. For a look, a program should shuffle once for each round and keep it, so that nothing moves when the owner comes back.

### Whether a recommendation in sight changes the choice

Yes, most likely, but the exact case was not found.

- An option that is already chosen for the person is taken more often: 58 studies, a clear average effect (d = 0.68), with large differences and two that went the other way. It is stronger when people read it as advice [7]. **Ours is a mark and not a
  choice made beforehand**, so that size cannot be carried over.
- With advice from an AI, people followed wrong advice less when they had to decide first, ask for it or wait: 0.48 against 0.64 in one of two measures, no clear difference in the other. 199 people, one task about food. The three ways were
  not told apart, and those that helped more tended to be liked less [8].
- **What we make of it.** In taste no answer is wrong, and the owner wants to spend little time. So keep the recommendation, and show the mark after the first click or when asked for. "Decidir o resto" stays, and the answer goes on saying what
  was not chosen. If that step annoys, the mark can be shown at once again, as the card does today.

### "None of these" that says why

- Alone it teaches nothing about how the options compare. Researchers of choices found a way around: first ask which is best among them, then whether the person would take it at all [9]. That is our "Qual chegou mais perto?".
- People skip questions that ask them to write: a median of 13%, from 4% to 25% [10]. So the reason comes as clicks, with the text optional.
- A closed list misses things: in one poll 43% of those who answered freely said something that was not in it [3]. So the text field stays.
- In words: **Nenhuma destas** → "Qual chegou mais perto?" (the same options, and "nenhuma mesmo") → "O que incomoda?" (cor, tamanho, espaço, palavras, ordem, falta algo, outra coisa) → "Ou escreva". The reasons are ours, to be corrected with use.

### An alternative as data, never as code

The policy lets in only files of the page itself, and pictures written as `data:` (`ui/index.html`). `tests/test_repository.py` also fails when the page draws read text as HTML. Inside that:

| What the option carries | How the page draws it | What a program refuses |
|---|---|---|
| **Values**: `{"space": 1.4, "accent": "#d08020"}`, invented | Sets each on the root of the page, as `ui/src/lib/look.ts` does with the size of the letter. A style set one property at a time by the script of the page passes such a policy; a `style` written in markup does not [23] | A name off the list, a color that is not six hex digits, a number out of its range, too little contrast |
| **A picture** | Python reads the file and hands it over as `data:`, which the policy already allows | Another type, too large, more than three for a question |
| **Words**, of the option itself and not put in the window | As text | Too long |
| **The name of a version that the page already has** | The page picks its own code | A name it does not know |

- **Not HTML.** The small drawings of Claude Code are pieces of HTML with their style inside [21]. Our policy would strip that style [23], and the test above forbids the rest.
- **Not a ready protocol.** A2UI does what we want in the large: the agent may only name parts of a catalog that the page knows, and every message is checked against a schema [22]. We take the idea of the catalog. The whole
  of it would be a dependency for four kinds of data (our reasoning, by "Modules" in `docs/workflow.md`).
- **A drawing in SVG** would run no script and load nothing from outside when it is used as a picture [24]. It is possible later; a photograph is enough to begin.
- **Memory.** A picture of 1,366 by 720 takes some 4 MB when open (our sum: four bytes for each point), so three take 12. The last measured peak was 338 MB of the 400 allowed (`docs/decisions.md`). It should be measured again.
- **Getting the pictures.** GitHub gives them as a zip, by a link that lasts one minute [25], to who may read the repository [26]. That is a read, which hard rule 2 permits.
- **Privacy.** Pictures of another project can show private things. They stay in the folder of the user, never in this repository.

### What the owner asked for in #16

Read in the copy of the issue that this session was given, so it has no number in Sources.

| Asked for | Today | How others do it | Here |
|---|---|---|---|
| Stop, and go on later | Lost when the window closes | Show at each return what is done and what is not [13] | Keep the draft on disk, with the question it belongs to. When the questions changed meanwhile, the card already says so (`isOlder`) |
| Change an answer before sending | "Anterior", one at a time | A link to change beside each answer; after the change, straight back to the list, with the rest kept [11] | The same, in the end list |
| See everything together | No | One page to check before sending; what was skipped is shown as not given [11] | The list, and the window with all the values on. What was not chosen shows the recommendation and says so |
| One question for each screen | Yes | Start with one for each page, and always a way back [12] | As it is |

**One wish is only met in part.** "The whole result with every choice applied" holds for values, not for pictures. The card has to say which of the two it is showing.

## Recommendation

**One card, where an option may carry values or a picture.** The reasons:

1. The base is there: the interview, the way back, the recommendation, the answer that reaches the agent. What a click does has to change for questions with samples, as A says.
2. Both samples are data that the policy already lets through. Dev mode either runs code that nobody reviewed, in a window that can act, or merges versions only to throw them away.
3. Each covers what the other cannot. Values can be walked through with all choices on, but only in this window. Pictures show any drawing and any project that takes them, but stand still.
4. It can stop after any step. The draft on disk and the list at the end serve questions in words too, so they come first.

**Dev mode stays for what neither shows**, which is how a movement feels, and only for a branch that was reviewed. We would not build its page side for this.

**In short:** two or three options; the same place on the screen; the recommendation after the first click; "nenhuma destas" with the nearest and the reason; a list at the end; nothing sent before the last click. The answer is a preference and
never a yes to merge, publish or spend, as in `ant_farm/AGENTS.md`.

What would change the answer: most of the looks to decide turn out to be new drawings, and then pictures come before values; or the owner finds that pictures do not let them decide, and then dev mode is worth its cost.

## What was tried

- Repository first: the interview, the card, dev mode, the pictures, the policy and its tests. Its history was not read, nor what was shown in the earlier rounds.
- Then makers and public guides, and then studies. Most pages were read through a tool that answers questions about a page, not line by line, so a detail can have been missed. Of five studies [2][4][5][7][9] only the page with the summary was read.
- **Did not open:** the help of Adobe on comparing photographs, a page of a shop that lets people vote on versions of a card, and two copies of papers, one on the place of an option on the screen and one on judging together or alone. For the last, the page of a book with the same text was used [5].
- **Opened but could not be read:** two papers on making several prototypes in parallel. The handbook of GitLab on preference tests was cut before its text. None is used.
- A search for a mark such as "recommended" in an experiment on choices found nothing on the case. One for how to ask why somebody rejects every design found nothing direct either.

## Not proven

- How much a mark that is not chosen beforehand moves a person who picks a look, and whether showing it later helps. The studies are on other things.
- That two or three is the best number for this owner. It is advice; the first real round can tell.
- That these samples are enough to decide well. No round was made with them.
- How many of the decisions to come can be said in values. Nobody counted the past ones.
- What the pictures cost in memory and in time from the push to the card, and how long the six tasks take. None was measured.
- Whether the login that the window uses for GitHub may download these files: the page of the API speaks of a scope for the token [25], and nothing was tried.
- That the list of reasons for "nenhuma destas" is the right one.
- How a round looks in the smallest window, where the card already shortens its text.

## Sources

1. [Nielsen Norman Group: parallel and iterative design](https://www.nngroup.com/articles/parallel-and-iterative-design/), 2024-12-03, read 2026-12-28
2. [When product assortment leads to choice overload, a meta-analysis (summary)](https://www.kellogg.northwestern.edu/academics-research/research/detail/2015/when-product-assortment-leads-to-choice-overload-a-conceptual/), 2015, read 2026-12-28
3. [Pew Research Center: writing survey questions](https://www.pewresearch.org/writing-survey-questions/markdown), 2021-05-26, read 2026-12-28
4. [Getting the right design and the design right (summary)](https://www.microsoft.com/en-us/research/?p=151922), 2006-04, read 2026-12-28
5. [Preference reversals between joint and separate evaluations of options (summary)](https://www.cambridge.org/core/books/abs/construction-of-preference/preference-reversals-between-joint-and-separate-evaluations-of-options-a-review-and-theoretical-analysis/8E66EE131F5EA04363947B555BF7E44A), 2012-06-05, read 2026-12-28
6. [Central tendency bias in human selection of AI-generated design variations](https://arxiv.org/html/2607.09018), 2026-07-10, read 2026-12-28
7. [When and why defaults influence decisions, a meta-analysis (summary)](https://ideas.repec.org/a/cup/bpubpo/v3y2019i02p159-186_00.html), 2019-11, read 2026-12-28
8. [To trust or to think: cognitive forcing functions](https://ar5iv.labs.arxiv.org/html/2102.09692), 2021, read 2026-12-28
9. [The no-choice option and dual response choice designs (summary)](https://ideas.repec.org/a/kap/mktlet/v17y2006i4p255-268.html), 2006-12, read 2026-12-28
10. [Pew Research Center: who skips open-ended questions](https://www.pewresearch.org/decoded/2023/03/07/nonresponse-rates-on-open-ended-survey-questions-vary-by-demographic-group-other-factors/), 2023-03-07, read 2026-12-28
11. [GOV.UK Design System: check answers](https://design-system.service.gov.uk/patterns/check-answers), no date, read 2026-12-28
12. [GOV.UK Design System: question pages](https://design-system.service.gov.uk/patterns/question-pages), no date, read 2026-12-28
13. [GOV.UK Design System: complete multiple tasks](https://design-system.service.gov.uk/patterns/complete-multiple-tasks), no date, read 2026-12-28
14. [Storybook: args](https://storybook.js.org/docs/writing-stories/args), no date, read 2026-12-28
15. [Chromatic: in a pull request](https://www.chromatic.com/docs/in-pull-request), no date, read 2026-12-28
16. [GitHub: working with non-code files](https://docs.github.com/en/repositories/working-with-files/using-files/working-with-non-code-files), no date, read 2026-12-28
17. [Figma: variation generator](https://www.figma.com/solutions/variation-generator/), no date, read 2026-12-28
18. [darktable: culling](https://docs.darktable.org/usermanual/4.6/en/lighttable/lighttable-modes/culling/), no date, read 2026-12-28
19. [Vercel: Flags Explorer](https://vercel.com/docs/flags/flags-explorer), 2026-12-16, read 2026-12-28
20. [PostHog: sample size and running time](https://posthog.com/docs/experiments/sample-size-running-time), no date, read 2026-12-28
21. [Claude Code: approvals and user input](https://code.claude.com/docs/en/agent-sdk/user-input), no date, read 2026-12-28
22. [A2UI: specification 1.0](https://a2ui.org/specification/v1.0-a2ui/), 2026-12-15, read 2026-12-28
23. [MDN: style-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/style-src), 2025-12-15, read 2026-12-28
24. [MDN: SVG as an image](https://developer.mozilla.org/en-US/docs/Web/SVG/Guides/SVG_as_an_image), 2025-05-13, read 2026-12-28
25. [GitHub API: artifacts](https://docs.github.com/en/rest/actions/artifacts), no date, read 2026-12-28
26. [GitHub Actions: download artifacts](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts), no date, read 2026-12-28
