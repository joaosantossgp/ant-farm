# A skill for each phase of the work

## Em português, para decidir

Uma habilidade é um texto pronto que ensina a IA a fazer uma parte do trabalho: perguntar, planejar, construir, revisar. Esta pesquisa procurou qual
usar em cada fase, e que prova existe de que ajuda. Nada foi instalado nem testado aqui: tudo vem da leitura dos textos, de estudos e de
testes que outros publicaram.

**O que descobrimos.** A maioria das habilidades não muda o resultado. No maior estudo que lemos, com 98 delas em tarefas de programação, 92 não fizeram
diferença clara, 4 ajudaram e 2 atrapalharam. Um pacote famoso, o Superpowers, foi testado com o Claude em 42 tarefas: resolveu 31 com ele e 31 sem ele,
gastando mais que o dobro do tempo e do dinheiro. No Codex, outro programa, a IA mais forte resolveu menos tarefas com ele, a segunda quase o mesmo e a menor
mais, e todas ficaram mais lentas. Então vale escolher poucas, curtas, e provar as que dá para provar.

**A única com medida boa é a de construir, chamada Ponytail.** Ela pede a menor mudança que resolve a tarefa. Uma empresa que não a fez
repetiu o teste do autor: saiu cerca de um terço menos código em tarefas bem descritas, com quase o mesmo acerto. O gasto ficou igual nas
tarefas menores e caiu 15% nas maiores.

**Mas outro teste achou um ganho bem menor:** cerca de 15% menos código e 10% menos gasto, com outra IA do Claude e tarefas de vários tipos. Não conseguimos
abrir a página desse teste; os números vêm de um artigo que fala dele. Por isso vale provar aqui antes de contar com o ganho.

**O mapa que propomos**

- **Ideia:** Grilling. Faz várias perguntas de uma vez, cada uma com uma resposta sugerida. Precisa de ajuste: no meio de uma tarefa, o app só recebe uma pergunta por vez.
- **Plano:** To-tickets. Corta o plano em tarefas pequenas e diz qual espera qual. Precisa de dois ajustes para obedecer às regras daqui.
- **Visual:** Prototype. Mostra três versões de verdade, e você escolhe. Entre profissionais o gosto varia muito, então a escolha continua sua.
- **Construir:** Ponytail.
- **Corrigir:** Diagnosing-bugs. Primeiro repete o erro, depois procura a causa. Não achamos medida dela.
- **Revisar:** Ponytail-review. Separa o que é grave do que é detalhe, com os mesmos três graus que o app já conhece. A medida é só do autor.
- **Entregar:** nenhuma. Conferir, juntar e publicar é trabalho de programa.

**O que muda para você.** No começo, nada na tela. As perguntas chegam mais organizadas e as entregas tendem a ficar menores. Cada tarefa pode dizer
depois qual habilidade trabalhou nela.

**Quanto custa.** As habilidades são grátis, com licenças que permitem copiar e mudar. O que se gasta é o limite do Claude. A prova da primeira pede 30 execuções
de tarefas antigas. Não sabemos quanto do limite isso usa, porque os números medidos não estão nesta pesquisa. Por isso ela
é feita uma tarefa por vez, e para quando chegar ao teto que você marcar. Se o ganho for pequeno, 30 execuções podem não bastar para vê-lo.
Se a habilidade for pior, podem ser precisas até 15 a mais, para saber por quê. O tamanho das provas de corrigir e de revisar ainda não está definido.

**O que arrisca.** Uma habilidade é uma ordem escrita por outra pessoa: uma versão nova pode mudar o que a IA faz. Por isso guardamos uma cópia fixa, lida
antes, e nada se atualiza sozinho. O outro risco é piorar sem ninguém notar. Para construir, corrigir e revisar, uma prova em trabalho antigo protege disso.
Se uma delas não passar na prova, só a fase dela fica sem habilidade; as outras fases seguem.
Para ideia, plano e visual essa prova não existe: nenhum programa sabe dizer qual pergunta, plano ou tela é melhor, e quem julga é você, usando.

**Como se volta atrás.** Tira-se a habilidade do mapa, e a próxima tarefa já roda sem ela. O que foi entregue passou pelas mesmas conferências de sempre.

### Pergunta

Como as habilidades entram no trabalho dos agentes?

- **Uma por fase, com prova onde dá**: construir, corrigir e revisar só entram depois de uma prova em trabalho antigo; ideia, plano e visual entram sem prova, uma de cada vez, e você julga pelo uso
- **Só a de construir**: prova e usa apenas a que tem medida de fora; as outras fases ficam como hoje
- **Todas do mapa de uma vez**: começa logo, mas se algo piorar não dá para saber qual delas foi
- **O pacote Superpowers inteiro**: cobre quase todas as fases com um só autor; no teste com o Claude gastou mais que o dobro e não resolveu mais tarefas
- **Nenhuma por agora**: não custa nada nem arrisca nada; as regras do projeto continuam sendo o único guia

Recomendada: Uma por fase, com prova onde dá. Só uma delas tem medida de fora; a prova protege as três fases que mexem no resultado, e nas outras três você vê o que a IA propôs antes de aceitar.

### Próximos passos

- Guardar uma cópia fixa das habilidades do mapa: cada uma fica com versão, licença e uma conferência de que ninguém a mudou
- Dizer em cada tarefa qual habilidade trabalhou: você vê o nome dela ao lado da IA e do que foi gasto
- Montar a prova com cinco tarefas antigas: um programa repete cada uma com e sem a habilidade e compara os resultados
- Provar a habilidade de construir: fica decidido com números se ela entra em todas as tarefas
- Adaptar a habilidade de cortar o plano: as tarefas saem no formulário daqui, e nenhuma começa sem o seu sim
- Adaptar a habilidade de perguntar: as perguntas chegam com opções para clicar, e no meio de uma tarefa vem uma por vez
- Experimentar as habilidades de ideia, plano e visual: entram uma de cada vez, sem prova antes, e você diz se cada uma fica
- Provar as habilidades de corrigir e revisar: erros antigos já conhecidos mostram se elas acham mais
- Passar para programas o que a IA faz sem precisar: menos limite gasto e a mesma resposta todas as vezes

## Question

For each phase of the work (idea, plan, look, build, fix, review, deliver), which skill is worth using, with what evidence, how can it reach a session that nobody watches, and how can two of them be compared here?

The start was the table of issue #43, read on 2026-12-28 in the copy that this session was given. Its comments were not in that copy.

## Options compared

"Maker" marks what somebody says of their own product. Nothing was run here.

### What is known of skills in general

| Study | What was measured | Result |
|---|---|---|
| SWE-Skills-Bench, version of 2026-10-27 | 98 public skills for programming, each task with and without, four pairs of agent and model | Passed checks went from 76.59% to 76.93%. 92 skills had no clear effect, 4 helped, 2 harmed [1] |
| Signal or Noise? | 31 skills for web work, 1,000 tasks, four models, the text put straight in the prompt | Success fell by 1.3% to 4.2%, and the cost in tokens rose by 72% to 394%. Gains in 17% to 36% of the pairs of skill and project [2] |
| SkillsBench | 87 tasks of 8 kinds of work, chosen skills | Success rose from 33.9% to 50.5%. At most three modules did better than large bundles [3] |

Our reading: the third is about many kinds of work, the first two about programming. A skill helps when it brings what the model does not know. In the first study the harm came from ready templates that won over what the task asked [1].
We did not see the skills of this page named in them, but of the second and the third we read only the summary.

### Superpowers, the whole package

- An engineer who works at OpenAI ran 42 real issues in Codex with and without it. The strongest model went from 65.5% to 54.8% solved, and its median cost from $0.75 to $2.19. The second went from 56.0% to 53.6%, and the smallest rose from 27.4% to 34.5%. All got slower. The version is not
  stated, no step was tested alone, and no margin of error is given [4]. The fall of the second is as much as one issue of 42, so we read it as "about the same" (our reasoning).
- Another person repeated it on the same 42 issues with Claude Code and Fable 5.2, Superpowers v7.0.2, one run for each issue and side. Solved: 31 with and 31 without. Time went from 24.6 to 53.3 minutes and cost from $8.49 to $19.89, on average. The author gives a
  range for the effect on solved issues from 13 points worse to 11 better [46]. This is the test closest to this project, which works with Claude.
- Its maker says that version 6 is up to 50% faster and 60% cheaper **than the version before** [5]. That says nothing against no skill at all.
- It starts by itself in each session, through a hook [6]. That is hard to combine with one skill for each phase.

So it is no candidate as a package. Its single skills are below.

### Two at the most for each phase

Size: the bytes of the main text divided by 4, which is our estimate. The real count depends on the model. The bytes are of the main branch on 2026-12-28 [7][8][9], and the text of the pinned version can differ a little. The first of each phase is our choice.

| Phase | Skill | Licence and version | Size, tokens | Evidence |
|---|---|---|---|---|
| Idea | **Grilling**, of mattpocock/skills | MIT [10], v1.3.2 [11] | 480 | None of the skill |
| Idea | Brainstorming, of Superpowers | MIT [6], v7.1.0 [12] | 4,430 | None of the skill |
| Plan | **To-tickets**, of mattpocock/skills | MIT [10], v1.3.2 [11] | 1,440 | None of the skill |
| Plan | Writing-plans, of Superpowers | MIT [6], v7.1.0 [12] | 2,580 | None of the skill |
| Look | **Prototype**, the page on screens, of mattpocock/skills | MIT [10], v1.3.2 [11] | 2,380 in two files | None |
| Look | Frontend-design, of Anthropic | Apache 2.0 [13], commit 41bbe19 of 2026-09-03 [14] | 2,350 | None by people was found |
| Build | **Ponytail** | MIT [15], v5.4.0 [16] | 870 | Maker [17], one repetition by others [18], and a test with smaller gains, known second hand [47] |
| Build | Test-driven-development, of Superpowers | MIT [6], v7.1.0 [12] | 2,390, and 2,070 more for its page on tests | Tests first in general: no gain, more tokens [19] |
| Fix | **Diagnosing-bugs**, of mattpocock/skills | MIT [10], v1.3.2 [11] | 2,170 | None |
| Fix | Systematic-debugging, of Superpowers | MIT [6], v7.1.0 [12] | 2,380 | None. Its text holds figures without a source [20] |
| Review | **Ponytail-review** | MIT [15], v5.4.0 [16] | 1,330 | Maker only [15] |
| Review | `/code-review`, inside Claude Code | Part of the program, no file of its own [21]. Its version is that of the program | Not known | None published was found, but its maker gives a tool to measure it [22] |
| Deliver | **None** | | 0 | Rules do it: "What an AI does and a rule could do", below |

Exact commits behind the versions: v1.3.2 is `d1478fcb140db0b93c0c8df17bcfd311844749d0` [23], v7.1.0 is `522986dabe61efd8bee711a6ffe30df679cf6195` [24], v5.4.0 is `4b36f09c2754e7663f93afe1ee8b79b684e59356` [25].

### Phase by phase: what helps, what only sounds good, what a program can check

**Idea.**

- Helps: to ask when the request is vague. On tasks made vague on purpose, agents that could ask gained up to 74% over those that could not, but they were poor at telling a vague request from a clear one [26].
- Fewer questions can do as well: a small model trained to ask what matters got the same result as a large one with 41% fewer questions [27].
- Grilling asks in one round everything that can already be asked, numbered, each with a recommended answer, and looks up facts itself [28]. The table of #43 says "one question at a time"; the present version no longer does that.
- **Grilling does not fit a run as it is.** `docs/driver.md` takes a block of 1 to 8 questions only in a comment on a task without a run; the state of a run holds one question, never a list. So inside a run it has to ask one at a time, or the standard has to change. On a task without a run, a round of more than 8
  has to be split. Each question also needs 2 options or more with a meaning, while its text, as we read it, asks only for a recommended answer [28].
- Brainstorming asks one at a time, and writes and commits a design document [29]. `docs/AGENTS.md` allows no plans there.
- A program can check: one question in a run, at most 8 in a comment, 2 options or more in each, a recommended one among them. Not whether a question was needed.

**Plan.**

- Helps: a good plan. In 21,120 recorded runs, the standard plan raised the solved tasks, a poor one hurt more than none, and extra early phases could hurt too [30].
- To-tickets makes narrow tasks that each work alone, with what blocks what, and asks before it publishes [31]. **Two of its rules break ours:** it leaves file paths out, while `.github/ISSUE_TEMPLATE/task.yml` asks for the files; and it puts on the label that says ready [31], while only the owner may do that (`docs/workflow.md`). So it
  has to be adapted, and may only propose.
- Writing-plans gives exact files, signatures and a test for each step, and saves the plan in the repository [32]. That is much of the work of the author, written twice (our reasoning).
- A program can check: each task has its headings, the files exist or are marked as new, what blocks what has no circle, two tasks at the same time do not share a file.

**Look.**

- Only sounds good: that a text gives taste. Twenty professional designers agreed little on 12,000 pairs of screens (0.25, where 1 is full agreement) [33]. So the owner picks, as `docs/workflow.md` says.
- Prototype makes three versions, five at most, which must differ in structure and not only in color, shows them in the real page, and cleans up after the pick [34]. That is close to the rounds this project already does. Its bar and its address with the version would give way to dev mode, which already keeps the picks (`ant_farm/AGENTS.md`).
- Frontend-design asks for a look of its own for each subject, and does not say to follow one that exists [35]. Here `docs/design.md` and `ui/src/tokens.css` already decide it. It fits a new project without a look.
- A program can check: how many versions, contrast, errors in the page, and that colors come only from the one file. Not which is better.

**Build.**

- Helps: Ponytail, with Claude Code and Opus 5.5. The maker says 53% fewer lines, 26% less cost and the same correctness, on 39 tasks with 5 runs each and the command line off [17]. Upstash, a company that did not write it, repeated that with the command line on and nine tasks more [18]:

  | Tasks | Lines | Cost | Right, without and with |
  |---|---|---|---|
  | 18 with checks, of the maker, which the page calls small | 32% fewer | The same | 89 and 88 of 90 |
  | 9 of Upstash, with hidden tests, which it calls larger | 34% fewer | 15% less | 495 and 495 of 495 tests |
  | 21 open ones, of the maker, with no size given | 69% fewer | 50% less | 105 and 103 of 105, by an AI that judged |

- **Another test found much less.** JetBrains, which did not write it either, ran 80 pairs of tasks from SkillsBench with Sonnet 5 and Ponytail 4.8.4: 15.4% fewer lines and 10.3% less cost. The skill was cheaper on 46 tasks and dearer on 34; 65 were judged the same, 9 worse and 6 better. The page of JetBrains did not open, so
  this is only what one article says of it [47]. The model, the version and the tasks are all others, since SkillsBench is about many kinds of work [3], so it does not say which of these made the gain smaller (our reasoning).
- **Expect at most the first two rows, and not the third:** issues here say what is wanted. The gain can be smaller still, as in the test of JetBrains, and because `docs/workflow.md` already forbids an option or an abstraction without a need (our reasoning).
- In its three failed runs, two of them with the skill, the agent asked for guidance and nobody was there [18]. Here a session can stop and ask, so that costs less.
- Only sounds good: to order tests first. An engineer of Thoughtworks found no clear gain in quality, and 3 to 8.5 times the tokens, in a small trial with Sonnet 4.6 [19]. In another study the order without saying which tests matter raised what broke from 6.08% to 9.94%, with a small model [36]. In a third, asking for more or fewer tests made no significant
  difference to what was solved [37]. To **have** a test is another thing: Ponytail asks for one small test for logic that is not trivial [38], and the checks here run them.
- A program can check: files outside the task, lines added, new dependencies, a test for new logic, each comment that begins with `shortcut:` [38].

**Fix.**

- Not proven: neither has a measure that we found. One person tested another skill with the same name and idea on three bugs. With it more points of the method were met, 40 of 40 against 29. But all six agents, also the three without it, found the cause and gave equivalent fixes [39]. One source, three bugs, a skill that changed since.
- Diagnosing-bugs first builds a command that fails because of this bug, goes on alone when nobody answers about its guesses, and marks its debug lines so that a search finds them [40]. It fits a run with nobody there.
- Systematic-debugging stops to talk to a person after three failed fixes, and calls two more skills of its package [20].
- A program can check: the new test fails on the commit before and passes after, no debug mark is left, the check is green.

**Review.**

- What is known: a reviewer told to find everything also brings noise [41]. In one study, a review with fixed steps around the AI (which files, which rules, then a filter that sees only the change) reached up to 2.17 times the score of Claude Code and Codex, with 5 to 15 times fewer tokens. Its authors speak of their own system [42].
- Ponytail-review wants a concrete case that goes wrong for each finding and sorts them in must fix, should fix and nice to have [43]. `docs/driver.md` already counts `must_fix`, `should_fix` and `nice_to_have`. Its maker says that it found every planted problem, against 87% without it [15]. Nobody else confirmed that.
- `/code-review` needs no copy and runs without a screen [21]. Its three grades are others: important, already there before, and detail [21]. It is the second to try, because the maker's `/eval-builder` runs it on old pull requests with known bugs and counts what it caught and how much noise it made [22].
- A program can check: each finding names a file and a line that exist, each has an answer, the reviewer was not the author. Not whether a finding is true.

**Deliver.** The author session already gives the title, the summary and what was not checked, in fixed fields. No other call to an AI is needed for the sentence that says what changed.

### What the author session can load

- **What this session saw of itself.** It is a research session of the driver. Its tools are to read, search, write and edit files, search and open pages of the web, and give the answer. It has no tool to load a skill, none to start another agent and no command line. What would have asked for permission was refused.
- **Its log could not be read:** the look into the folder of the run was refused. So the first lines, which the issue points to, were not seen, and the tools of a session that writes code are not known here. `ant_farm/records.py` knows the names `Skill`, `Task` and `Agent` in a log, which only shows that some driver may use them.
- **What Claude Code permits.** A run without a screen loads skills from the project and from the folder of the user, unless it is told not to [44]. A prompt that begins with `/` and the name of a skill runs it [44]. A plugin can be given by its folder for one run, and a text can be added from a file [44]. The option `--bare`, which leaves skills
  out, is announced as the future default; it also does not use the sign-in of a subscription [44].
- **Normally only the description is loaded, and the text comes when the skill is used** [45]. So whether it worked at all depends on a choice of the model.

| Way in | For | Against |
|---|---|---|
| **The driver puts the pinned text in the prompt** | Works without a tool for skills, the same each time, works for a second AI, and the driver knows what it gave | The text is paid for in each session, also when it does not fit. It is the way that lost in [2] |
| A folder of skills in the project | The usual way of Claude Code [45] | The model chooses. It needs the tool, which this session does not have |
| The plugin of the maker | All of its parts, updated together | Hooks and other programs come along [7][9], and more has to be read before it is trusted |

**We would take the first**, with only the text of the phase that runs. The trial has to use the same way, because the figures of Ponytail are of the skill as its maker delivers it, with its hooks (our reasoning; [18] does not say what the hooks add).

What must be cut or answered before an unattended run: "ask the user" becomes the answer `blocked` with one question, so a skill that asks several in a round, as Grilling does, is told to ask the one that matters most; starting other agents is left out where there is no tool; publishing, labels and commits belong to the driver.

### What an AI does and a rule could do

"Today" is what the files of this repository say. The code of the driver was not seen, so part of this may exist already.

| Step | Can it be a rule? | Why |
|---|---|---|
| Which task comes next, and what blocks it | Yes, already | `ant_farm/triage.py` |
| Which skill for which phase | Yes | A fixed table; the model should not choose |
| Run the checks and say if they passed | Yes, already | `tests/check.py` |
| Find in a long log what failed | Yes | The tests print the name and the line. The AI gets only that |
| Find why it failed | No | It has to be understood |
| Bring `main` in | In part | git does it; an AI only when the same lines collide |
| See that the change stayed in the files of the task | Yes | Compare two lists. Whether an extra file was needed is judged |
| Prove that a new test tests something | Yes | Run it on the commit before: it has to fail |
| Say whether the documents have to change | In part | A rule names folders that changed without their `AGENTS.md`; the text is written by an AI |
| Say whether a reader is needed | In part | A rule by path: the rules, the checks and code always. "Only a change of wording" in a document is judged |
| Review a change | No | It has to be understood. The rule picks the files and the project rules that go with them, as in [42] |
| See that each finding got an answer | Yes | Count them. Whether the answer is good is judged |
| Write the title and the summary | No, but no call of its own | The author knows it; a rule checks length and form |
| Check the form of a research | Yes, already | The instructions of this session say that a program does it |
| Find claims without a source in a research | In part | A rule finds numbers that point nowhere and sources without use. Whether the page says so is judged |
| Ask what the person wants, cut a goal in tasks | No | It has to be understood; a rule checks the form and the order |
| Pick the look | No, and not an AI either | The owner |

### How to compare two skills on past tasks

**One phase at a time, build first.** The same prompt, the same model as in the daily work, the same start. The only difference is the text of the skill. Each task runs in a clean copy of the commit before its merge, without the later history and with the web off, since the answer is public. This is the trial of `docs/research/2026-12-28-second-ai.md`,
"Writing next", with two skills in the place of two AIs, so one program serves both.

| Past task | Why it fits | What says whether it is right |
|---|---|---|
| #136, say where each open issue stands | Rules alone, one module of 212 lines, `ant_farm/triage.py` | `tests/test_triage.py`, hidden from the AI |
| #89, say what a task usually takes | Small, and crosses Python and the page | The tests that came with it (`tests/test_land.py` holds some), the types and the build |
| #91, up to eight questions in one comment | Crosses the reading of a text and the page. The newest commits show a correction for it, so there is something to miss. Perhaps too large: look first | The tests that came with it, and those of the correction, if it has any |
| Where the agents lose time, `ant_farm/stumbles.py` | Arithmetic with thresholds, 156 lines | `tests/test_stumbles.py` |
| Reading the researches, `ant_farm/reports.py` | One form with many broken cases. The file grew later with #97, which is no part of this task | `tests/test_reports.py`, as it was when the first version was merged |

**The hidden tests are those of the merge commit of the task, never those of today**, which can ask for what came later. The only exception is a later correction of the same task, as in #91. The lines given are of today's files.

The numbers of the last two issues, and the size and time of all five, were not found in the files; the driver has them. Left out: #76, whose result is memory measured by hand, and #65, where the owner picked a look.

**One trap.** The hidden tests call functions by name. So each task gets a few more lines with the names and the shape of the answer that the tests expect, the same for both sides. Without that everybody fails.

**What a program measures**, most of it already a field of `ant_farm/measures.py`:

1. The hidden tests, passed or not, and `tests/check.py` green or not. This decides first.
2. Rounds of correction, minutes, tokens by kind, and points of the limit.
3. Lines added, files outside the task, new dependencies.
4. For a skill that asks for something visible, whether it was done: for instance a test for new logic.

Then one reader, who does not know which is which, looks only at the pairs where the tests say the same and the changes differ a lot.

**How many.** Five tasks, with and without, three times each: 30 runs, in alternating order. Upstash saw large differences between equal runs even with five of each [18], so this shows a large effect and not a small one: a gain like the one in [47] could be missed. **Proposed bar, ours:** as many tasks right as without it, less one run at most; and then at least 15% less
in cost or in lines. If it does worse, a third side gets a text of the same length about something else, as in [2]: that tells a bad skill from a prompt that is only too long.
It is up to 15 runs more, five tasks three times each, so 45 in all.

**What it uses of the limit.** Not known, and this repository holds no figure of it. `python -m ant_farm.measures` gives the points for each task of a project (`per_task`); multiplied by 30 that is a first estimate, too high because these runs have no review and no merge. Go task by task, 6 runs each, and stop at a share of the
week that the owner sets.

**The other phases.** How many runs the trials for fix and review need is not set: it depends on how many old errors the list holds.

- **Fix:** start from commits whose checks failed or whose review found a `must_fix`, and see whether the hidden correction passes.
- **Review:** the list of old errors that `docs/research/2026-12-28-second-ai.md` proposes, "Reading first", serves here too. `/eval-builder` does something like it for `/code-review` only. It is in beta, needs Git Bash on Windows and telemetry on, reads each pull request three times, and advises 20 with a bug and 20 without [22].
- **Idea, plan and look:** no trial on old tasks, because no program can say which is better. They enter one at a time and the owner judges them by use. What can be counted meanwhile: how many questions were answered with "you decide", and how many tasks went back for a missing decision.
- Claude Code also has a command that runs a plugin with and without it and scores both [45]. It wants a plugin and tests of its own, so ours fits better.

## Recommendation

Approve the map as the list of what may be tried. **Build, fix and review enter only after a trial on old work. Idea, plan and look have no such trial:** they enter one at a time, and the owner judges them by use. In this order:

1. **Ponytail for build**, after its trial: the only one with a figure repeated by somebody else, the shortest of its phase, and the phase where a program can say who was right.
2. **Grilling**, then **To-tickets**, adapted and with no trial: the owner reads the questions and the tasks before anything is built from them, so a bad one is seen early.
3. **Ponytail-review** and **Diagnosing-bugs**, each after its trial, when the list of old errors exists.
4. **Prototype**, with no trial, at the next visual round: the owner sees the versions and picks.
5. **None for deliver**, and the rules of the table above in its place.

This is our reasoning from thin evidence. For five of the six skills nobody but the maker has published a measure that we found, and for four of them not even the maker. What would change the answer for a phase: a trial that fails.
Then that phase has no skill, and the other phases go on as said above. A failed trial for build says nothing about a skill that asks questions.

**Pinning.** Keep the text, its licence and the full commit above in the place where the driver keeps its own files, with a sum of the text that is checked before each run. MIT asks for its notice to go with the copy [10], and Apache 2.0 for the licence and the notices [13]. A new version is a change like any other: read, then tried again. One author advises to test skills again also when the
model changes [4].

**Going back:** the entry of the phase in the map becomes empty, and the next run has no skill.

## What was tried

- The texts of the skills first, then the studies, then tests by others. Most pages were read through a tool that answers questions about a page, so a detail of one can have been missed.
- **The log of this session and its folder:** refused. Nothing else was tried to get in.
- **The comments of #43**, which the issue names, were not in the files of this session. The address of this repository was not opened, because it has the name of its owner.
- [The test of Ponytail by JetBrains](https://blog.jetbrains.com/ai/2026/07/ponytail-skill-claude-tested/) did not open (error 403, tried twice), and [an article about it on InfoQ](https://infoq.com/news/2026/08/ponytail-agent-skill-benchmark) came empty. Its figures here come from another article [47].
- **Hairline**, named in #43: the one that turned up in a search draws line illustrations and is no guide for screens. Whether that is the one meant is not known, so it is not in the table.
- A search for a measure of frontend-design by people found none, only scores of catalogues.
- The history of git could not be read. The past tasks come from the files, from another research and from the newest commits shown at the start of the session.

## Not proven

- That any of these skills helps **in this project**. No run was made.
- That a measure made with one model holds for another. The good figures of Ponytail are of Opus 5.5; the smaller ones, of Sonnet 5, were not read at their source.
- What Ponytail does when only its text is given, without its hooks.
- Which tools and rules the session that writes code has.
- The exact tokens of each text, and that the pinned versions have the same size as the main branch.
- That the skill of planning, once adapted, still does what its maker intended.
- How much of the limit the trial for build uses, and how large the trials for fix and review have to be.
- That Ponytail-review finds more than the review of today, or that it brings less noise.
- That any of the skills for idea, plan, look or fix has an effect: we found no measure of them.

## Sources

1. [SWE-Skills-Bench](https://arxiv.org/html/2603.15401), 2026-10-27, read 2026-12-28
2. [Signal or Noise? A Benchmark Study of Agent Skills in Web Development](https://arxiv.org/abs/2608.23067), 2026-08-24, read 2026-12-28
3. [SkillsBench](https://arxiv.org/abs/2602.12670), 2026-06-14, read 2026-12-28
4. [A test of Superpowers in Codex on 42 issues, by an engineer of OpenAI](https://www.randalolson.com/2026/12/12/superpowers-plugin-coding-agent/), 2026-12-12, read 2026-12-28
5. [Superpowers 6, by its maker](https://blog.fsck.com/2026/06/15/Superpowers-6/), 2026-06-15, read 2026-12-28
6. [Superpowers: repository](https://github.com/obra/superpowers), no date, read 2026-12-28
7. [Superpowers: files and their sizes](https://api.github.com/repos/obra/superpowers/git/trees/main?recursive=1), no date, read 2026-12-28
8. [mattpocock/skills: files and their sizes](https://api.github.com/repos/mattpocock/skills/git/trees/main?recursive=1), no date, read 2026-12-28
9. [Ponytail: files and their sizes](https://api.github.com/repos/DietrichGebert/ponytail/git/trees/main?recursive=1), no date, read 2026-12-28
10. [mattpocock/skills: licence](https://raw.githubusercontent.com/mattpocock/skills/v1.3.2/LICENSE), 2026, read 2026-12-28
11. [mattpocock/skills: newest release](https://api.github.com/repos/mattpocock/skills/releases/latest), 2026-10-29, read 2026-12-28
12. [Superpowers: newest release](https://api.github.com/repos/obra/superpowers/releases/latest), 2026-12-12, read 2026-12-28
13. [Frontend-design: licence](https://raw.githubusercontent.com/anthropics/skills/main/skills/frontend-design/LICENSE.txt), no date, read 2026-12-28
14. [Frontend-design: newest commits](https://api.github.com/repos/anthropics/skills/commits?path=skills/frontend-design&per_page=2), 2026-09-03, read 2026-12-28
15. [Ponytail: repository, with the figures of its maker](https://github.com/DietrichGebert/ponytail), no date, read 2026-12-28
16. [Ponytail: newest release](https://api.github.com/repos/DietrichGebert/ponytail/releases/latest), 2026-12-12, read 2026-12-28
17. [Ponytail: the measurement of its maker](https://raw.githubusercontent.com/DietrichGebert/ponytail/main/benchmarks/results/2026-10-07-agentic.md), 2026-10-07, read 2026-12-28
18. [Upstash: 480 sessions with and without Ponytail](https://upstash.com/blog/ponytail-claude-code-benchmark), 2026-12-14, read 2026-12-28
19. [TDD inside the agent loop](https://martinfowler.com/articles/exploring-gen-ai/tdd-in-the-agent-loop.html), no date, read 2026-12-28
20. [Systematic-debugging: its text](https://raw.githubusercontent.com/obra/superpowers/v7.1.0/skills/systematic-debugging/SKILL.md), 2026-12-12, read 2026-12-28
21. [Claude Code: review locally](https://code.claude.com/docs/en/code-review-local), no date, read 2026-12-28
22. [Claude Code: test the review with old bugs](https://code.claude.com/docs/en/eval-builder), no date, read 2026-12-28
23. [mattpocock/skills: commit of v1.3.2](https://api.github.com/repos/mattpocock/skills/commits/v1.3.2), 2026-10-29, read 2026-12-28
24. [Superpowers: commit of v7.1.0](https://api.github.com/repos/obra/superpowers/commits/v7.1.0), 2026-12-12, read 2026-12-28
25. [Ponytail: commit of v5.4.0](https://api.github.com/repos/DietrichGebert/ponytail/commits/v5.4.0), 2026-12-12, read 2026-12-28
26. [Ambig-SWE: agents that ask when the task is vague](https://arxiv.org/abs/2502.13069), 2026-02-21, read 2026-12-28
27. [Asking What Matters](https://arxiv.org/abs/2604.14624), 2026-04-16, read 2026-12-28
28. [Grilling: its text](https://raw.githubusercontent.com/mattpocock/skills/v1.3.2/skills/productivity/grilling/SKILL.md), 2026-10-29, read 2026-12-28
29. [Brainstorming: its text](https://raw.githubusercontent.com/obra/superpowers/v7.1.0/skills/brainstorming/SKILL.md), 2026-12-12, read 2026-12-28
30. [From Plan to Action: How Well Do Agents Follow the Plan?](https://arxiv.org/abs/2604.12147), 2026-08-07, read 2026-12-28
31. [To-tickets: its text](https://raw.githubusercontent.com/mattpocock/skills/v1.3.2/skills/engineering/to-tickets/SKILL.md), 2026-10-29, read 2026-12-28
32. [Writing-plans: its text](https://raw.githubusercontent.com/obra/superpowers/v7.1.0/skills/writing-plans/SKILL.md), 2026-12-12, read 2026-12-28
33. [DesignPref: what designers prefer](https://arxiv.org/abs/2511.20513), 2025-11-25, read 2026-12-28
34. [Prototype: its page on screens](https://raw.githubusercontent.com/mattpocock/skills/v1.3.2/skills/engineering/prototype/UI.md), 2026-10-29, read 2026-12-28
35. [Frontend-design: its text](https://raw.githubusercontent.com/anthropics/skills/main/skills/frontend-design/SKILL.md), 2026-09-03, read 2026-12-28
36. [TDAD: Test-Driven Agentic Development](https://arxiv.org/abs/2603.17973), 2026-03-19, read 2026-12-28
37. [Rethinking the Value of Agent-Generated Tests](https://arxiv.org/abs/2602.07900), 2026-11-09, read 2026-12-28
38. [Ponytail: its text](https://raw.githubusercontent.com/DietrichGebert/ponytail/v5.4.0/skills/ponytail/SKILL.md), 2026-12-12, read 2026-12-28
39. [A test of another debugging skill, by its author](https://johnqtcg.github.io/awesome-skills/evaluate/systematic-debugging-skill-eval-report), 2026-03-11, read 2026-12-28
40. [Diagnosing-bugs: its text](https://raw.githubusercontent.com/mattpocock/skills/v1.3.2/skills/engineering/diagnosing-bugs/SKILL.md), 2026-10-29, read 2026-12-28
41. [CR-Bench: agents that review code](https://arxiv.org/abs/2603.11078), 2026-03-10, read 2026-12-28
42. [OpenCodeReview](https://arxiv.org/abs/2608.09290), 2026-08-11, read 2026-12-28
43. [Ponytail-review: its text](https://raw.githubusercontent.com/DietrichGebert/ponytail/v5.4.0/skills/ponytail-review/SKILL.md), 2026-12-12, read 2026-12-28
44. [Claude Code: run it from a program](https://code.claude.com/docs/en/headless), no date, read 2026-12-28
45. [Claude Code: skills](https://code.claude.com/docs/en/skills), no date, read 2026-12-28
46. [Superpowers on Claude Code, the same 42 issues](https://frictional.work/posts/superpowers-on-claude-code), 2026-12-18, read 2026-12-28
47. [Does Ponytail cut the cost of Claude Code? An article that reports the test of JetBrains](https://capitalandcompute.net/blog/does-ponytail-cut-claude-code-costs/), 2026-07-28, read 2026-12-28
