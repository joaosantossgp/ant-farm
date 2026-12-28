# How many tasks at once, and what the limit leaves room for

## Em português, para decidir

Hoje roda uma tarefa por vez no computador. Esta pesquisa procurou quantas cabem juntas e o que segura esse número. Nada foi medido
agora: os números vêm dos fabricantes, de relatos de quem mediu, de um estudo e do que este projeto já tinha anotado.

**A resposta curta.** Em um computador com 8 GB, a primeira tarefa começa como hoje: só o limite do plano a segura. Uma segunda, só quando
houver folga. A folga tem quatro partes, e a menor delas manda:

- **Memória.** É o que aperta primeiro. Este computador, quando foi medido, tinha de 0,7 a 1,5 GB livres. Pela nossa conta, a segunda
  tarefa pede perto de 1,8 GB livres com a primeira já rodando. Com a memória daquele dia, só caberia uma. A segunda começaria quando você
  fechasse outros programas, ou se a medição mostrar que uma tarefa gasta menos do que supomos.
- **Limite do plano.** Todas as tarefas gastam do mesmo limite. Duas juntas gastam quase duas vezes mais rápido, e não dão mais limite.
- **Arquivos.** Duas tarefas que mexem nos mesmos arquivos se atrapalham. Só rodam juntas as que não se tocam.
- **Fila de entrada.** Quando uma tarefa pronta entra, as outras prontas precisam se atualizar e repetir a conferência. Com cinco prontas
  ao mesmo tempo, isso pode dar 15 conferências em vez de 5. Uma fila, em que só a primeira se atualiza e confere, evita a repetição.
  Com três prontas na fila, a segunda tarefa não começa. A primeira pode começar mesmo assim.

**E uma condição: só uma testa ou instala por vez.** É nessa hora que uma tarefa mais pesa. A outra espera a vez dela. A conta da memória
só vale com isso, e hoje isso não existe. Até existir, roda uma só.

**O que muda para você.** Quando houver folga, duas tarefas andam ao mesmo tempo, e o app diz por que são duas ou por que é só uma:
"falta memória", "o limite está perto" ou "as outras mexem nos mesmos arquivos".

**Quando a segunda não ajuda.** Se uma tarefa por vez já gasta todo o limite da semana, a segunda só faz a semana acabar mais cedo. Ela
entrega mais quando sobra limite no fim da semana.

**Quanto custa.** Nenhum dinheiro a mais, se o uso extra pago continuar desligado. Custa trabalho: o programa que faz as tarefas hoje
recusa uma segunda, e precisa ganhar um lugar para cada uma, a vez para testar e a fila de entrada.

**O que arrisca.** Se a memória acabar, o computador trava ou fecha programas, com trabalho seu aberto. Há relatos de o programa do Claude
crescer muito em sessões longas no Windows. Por isso a segunda só começa com folga, e a conta é feita de novo a cada começo.

**Como se volta atrás.** O número volta para uma. A que já começou termina, e nada do que foi feito se perde.

**Sobre as previsões.** Com poucas tarefas prontas, o app deve contar o que já aconteceu, e não prometer: "das 5 últimas, a mais rápida
levou 20 minutos e a mais lenta 80". Com menos de cinco, só mostra os tempos que houve. (Os números deste exemplo são inventados.)

### Pergunta

Quantas tarefas podem rodar ao mesmo tempo no seu computador?

- **Uma, e a segunda quando houver folga**: o app confere memória, limite, arquivos e fila antes de cada começo, e só uma testa por vez; com a memória que foi medida, continuaria sendo só uma
- **Sempre uma**: como hoje, sem risco novo e sem obra; se sobra limite no fim da semana, ele continua sobrando
- **Sempre duas**: mais simples de entender, mas o computador pode travar quando a memória estiver curta
- **Quantas a conta deixar, sem máximo**: aproveita um computador maior no futuro; hoje daria quase sempre o mesmo que a primeira opção, com mais risco se a conta errar

Recomendada: Uma, e a segunda quando houver folga. Usa o limite que sobra sem apostar a memória do computador, e o máximo só sobe depois de medir tarefas de verdade.

### Próximos passos

- Fazer a conta com a memória medida aqui: a que cada tarefa usou já é guardada; falta guardar quanta estava livre no começo, e com cinco tarefas os números deste computador entram no lugar dos relatos
- Criar a fila única de entrada: cada tarefa pronta se atualiza e confere uma vez, na sua vez
- Escolher só tarefas que não mexem nos mesmos arquivos: duas juntas não se atrapalham
- Testar e instalar uma tarefa por vez: duas nunca pesam juntas na memória, e a segunda só é permitida depois disso
- Dar um lugar para cada tarefa no programa que faz o trabalho: a segunda pode começar sem esperar a primeira
- Acertar a conta do limite quando duas rodam juntas: o gasto de uma não é contado também na outra
- Mostrar o número recomendado e o que o segura: você vê se falta memória, limite ou tarefa livre
- Dizer previsões com poucas tarefas sem prometer: o app mostra o que já aconteceu e quantas tarefas estão por trás

## Question

On a laptop with 8 GB of memory and Windows 11, how many tasks should agents work on at once, what holds that number back, and how much work still fits in the limit of the plan?

## Options compared

| Option | Gives | Costs and risks |
|---|---|---|
| Always one | What runs today: a driver refuses a start while any other run lives on the computer (`docs/driver.md`) | What is left of the week is lost when one at a time does not use it up |
| One, and a second with room | Uses that rest when memory, limit, files and the line allow it | A change of the driver, of the standard and of the window; the figures for memory in the rule are not from tasks of this computer yet |
| Always two | Simple | At the 0.7 to 1.5 GB free that were measured (`docs/decisions.md`), our sum says that two do not fit |
| As many as the rule allows | Grows with a larger computer | On 8 GB almost the same as the second option; a wrong figure has no ceiling to stop it |

## The rule

**In words.** The first task starts as today: only the stop of the driver at the plan limit holds it back, never the memory, the files or the line. Another one starts only when all four are true at that
moment: the memory free now holds it with a reserve; the limit still has room for it and for all that already run, each counted as a dear task; it shares no file with one that runs or waits to get in; and
fewer than three finished tasks wait in the line. Never more than two until real tasks were measured here.

**The condition for all of it: only one task on the computer tests or installs at a time**, and the other waits for its turn. Nothing does that today, because there is never a second task (`docs/driver.md`). Until it exists, `N` is 1.

**In one formula**, for the number of tasks at once, `N`:

```text
N = max(1, min(2, M, L, D, W))   only with one task at a time testing or installing; without that, N = 1

M = floor((free - R - B) / S)    memory, with nothing running yet
L = floor((cap - used) / dear)   the limit: worked out for the 5 hours and for the week, the smaller counts
D = the most ready tasks that share no file with each other or with a finished one that waits
W = 1 while 3 finished tasks wait in the line, else 2
```

With tasks already running, the same two sums become a question before each start: is `free - grow >= S + B + R`, and is `used + (running + 1) * dear <= cap`? `grow` is what the running ones may still take: for each, `S` less what
it holds now, never under zero. Without it, a second task that starts right after the first would count the same free memory twice. The sum of the limit is on the careful side, because part of what a running task spends is
already in `used`. The `max(1, ...)` keeps the first task free of the memory, the files, the line and the guess of what it will spend. It does not lift the stop of the driver: when `used` is above `cap`, the driver refuses the first one too, as today (`docs/driver.md`).

**For a laptop with 8 GB:** `N` is 1 with the 0.7 to 1.5 GB free that were measured. It is 2 from 2.6 GB free on before the first task, which is 1.8 GB free with the first one running at its full size. So with these figures the second place would
not have opened on the day of that measure.

| Part | Figure for 8 GB | What it rests on |
|---|---|---|
| `free` | 0.7 to 1.5 GB | Measured on the laptop of this project on 2026-12-27; what else was open is not written there (`docs/decisions.md`) |
| `S`, one task that reads and writes | 0.8 GB, until it is measured here | The top of 600 to 800 MB of private memory for each idle session, in one report on Windows 11 [6]. Another user measured less, 270 to 445 MB for each of seven sessions, on a newer version [1]. We took the higher one because the driver comes on top, and nobody measured its size |
| `B`, the burst of tests | 0.5 GB, **our guess** | No measure on Windows was found. On Linux the bursts come from tests and installs, and the peak went from 197 MB to 4 GB by task [2]. It counts once only because of the condition above. Without turns each task needs its own, `M = floor((free - R) / (S + B))`, and two fit only from 3.1 GB free on |
| `R`, the reserve | 0.5 GB, **our choice** | The reading of the limit takes 257 to 263 MB for 5 seconds, and each `git` 36 MB (`docs/data-sources.md`). The rest is for the person |
| `cap` | What the driver stops at, 80% in the example of `docs/driver.md` | A choice of the person, not a fact |
| `dear`, a share of the limit as `cap` and `used` are | The cost of a dear past task times the share that each unit of cost takes, for each window | The 75th percentile of `usual_cost` times `share_per_cost` of that window, as `fits` does, all in `ant_farm/records.py`. It is not known under 5 merged tasks with a cost, or when `share_per_cost` has no answer because the limit rose too little: then `N` is 1 |
| 2 at the most, 3 in the line | **Our choices** | They limit the damage while the figures above are not of this computer |

Example with invented figures: a dear task costs 16, and each unit of cost takes half a point of the week, so `dear` is 8 points. With 50% used and a stop at 80% there is room for `floor(30 / 8) = 3`. If 1.2 GB are free, `M` is 0, so one runs, and
the window says that memory holds it back.

**How the turn can work.** One lock for the whole computer, taken by the command that tests or installs and let go when it ends. It is an old idea: on Linux, `sem` makes a command wait until a place is free, with one place by default [23]. Here the
command of the check in each project would take it (`docs/driver.md`, "One check"), so a program keeps the turn and no AI has to remember it. What an agent starts in another way escapes, unless the driver lets it test and install
only through that command. This is our proposal, and nothing of it was tried.

**When a second one delivers more.** This is our own arithmetic. Of the tasks that the limit pays until the week renews, `F`, each taking `t` hours, and the `H` hours that the computer will be on until then, `ceil(F * t / H)` at
once is enough to use it all. With 20 tasks of 1.5 hours and 40 hours, one is enough, and a second only brings the end forward. With 40 tasks it takes two. The window should say it beside `N`.

## What one task takes

**The maker** asks for a computer with 4 GB or more [3], says that its program may take much with a large code base, and warns in the program when one session passes 2.5 GB of heap [4]. We found no
figure of the maker for one session. The makers of Bun, the engine under it, give 239 MiB in use on Windows for version 2.1.339, 40% less than before, over interactive sessions younger than 19 hours [5].

**Users on Windows.** These are reports, each of one person:

| Report | What was seen |
|---|---|
| One user, 16 GB, version 2.1.358 [1] | 161 MB committed for a new session, 270 to 445 after a day or more, 2.8 GB for seven |
| One thread with several users, versions 2.1.275 to 2.1.330 [6] | A median of 212 MB for each of 41 sessions in one report, 400 to 470 in another, 600 to 800 in a third. On a computer of 7.8 GB, 42 processes, 27 of them left over from ended sessions, came with 98.7% of the memory in use |
| One thread, older versions [7] | One process went from 5 to 13 GB in about four hours. It was closed for being inactive, not as solved |
| One blog, on a Mac with 16 GB [8] | It calls two sessions the practical ceiling with all else open, after a crash. A single blog, and another system |

**By stage.** The best study we found looked at 144 runs of tasks with Claude Code on Linux, with 24 cores and 128 GB. The program took some 185 MB at rest, and the rest came in short bursts, mostly from tests and
installs. The processor stood at 7.6% to 13.2% of one core on average, and the authors name memory, not the processor, as what limits how many fit [2]. We read it so: reading and writing are light and
steady, and testing is what weighs. That it holds on Windows is our assumption: we found no measure there that tells the stages apart.

**Why the reserve matters.** Windows can promise programs only as much as the memory and the page file together. At that limit, programs may get no more, and Microsoft names freezes and crashes [9]. The page file delays that and, by our
reasoning, makes all slower long before.

**What it means for the word of the owner.** `docs/decisions.md` has the answer that tasks may run side by side because there is plenty of memory. The free memory measured there does not show that, so the rule asks the computer at each start.

### How others limit work

- **By the processor.** The workflows of Claude Code run up to 16 agents at once by default, and fewer with fewer processors [10].
- **By memory.** GNU parallel can be told to start no other job when less than a given amount is free, and even to suspend some that run [11]. The background sessions of Claude Code stop idle ones when memory stays low [12].
- **By a small number.** For teams of agents that talk to each other, the maker says to start with three to five, and that three focused ones often do better than five scattered [13]. That is about coordination and not about a small laptop.

We take the second: free memory at the start. It is one reading by a program, and needs no AI.

## How the limit is counted

What Anthropic says of its own plans:

- **Two windows.** The one of 5 hours starts with the first message and renews in full 5 hours later. The one of the week renews at a fixed time of the account. A verified Ultra account has no window of 5 hours [14].
- **By model.** The week counts all models together, and some plans have one more weekly limit for Fable alone. What a message takes depends on the model and the effort [14]. The program also has messages for a limit of
  Opus or of Sonnet alone, and there another model still works [15].
- **One pot.** The chat, Claude Code and the desktop app count in the same limit [14]. So a chat of the person takes from the tasks.
- **Several sessions.** Its page on background sessions says that "running ten agents in parallel uses quota roughly ten times as fast as running one" [12]. The page on the limits says nothing of sessions at once [14].
- **After the limit.** Work stops until the renewal, unless paid usage credits are on [16]. They should stay off.

Neither help page we read says how many tokens a plan has [14][16]. A share of 100 is all there is, so how much fits has to be learned from past tasks, as `fits` in `ant_farm/records.py` does.

**Three things in today's sum to correct before two run together:**

- It counts up to 100% of the limit and not up to where a driver stops (`docs/data-sources.md`). The rule above needs the second.
- `share_per_cost` in `ant_farm/records.py` divides the rise of the limit during a run by the cost of that run, and does not look whether another ran too. With two side by side each has the spending of both in its rise, so a
  task would look up to twice as dear, and the room half as large. Take only runs with `other_runs` at 0, or add up the cost of all that ran in that time.
- `KINDS` in `ant_farm/usage.py` takes only the 5 hours and the week of all models. A weekly limit of one model is not read, so a start could be refused with no warning.

## What it costs to wait in line

A change gets in only with `main` merged in and the checks green on its last commit (`docs/workflow.md`). When `k` tasks are ready together and each brings itself up to date as soon as another gets in, the checks add up
to `k + (k - 1) + ... + 1`. This is arithmetic, for the worst case:

| Ready together | Each one repeats | One line, in turn |
|---|---|---|
| 2 | 3 | 2 |
| 3 | 6 | 3 |
| 5 | 15 | 5 |

**How lines of merges solve it:**

- **GitHub** tests each change with the newest base and the ones ahead of it, so nobody has to bring theirs up to date, and takes out one that fails [17]. It offers this to public repositories of organizations and to its Enterprise
  Cloud [18]. That a repository of a personal account has none is our reading of it.
- **GitLab** tests each one with those ahead of it too, up to 20 at the same time by default. When one fails it leaves, and the ones behind it start again [19]. That is faster, and spends more checks.
- **Uber**, by a summary of its paper, found one plain line too slow at 1,000 changes a day of 30 minutes each: the last would wait over 20 days. It lets changes that touch different parts go in side by side.
  With 16 changes at once that could touch the same things, some 40% met a real conflict [20].

**For one person, the plain line is enough**, kept by the driver: the first brings `main` in, checks once and gets in, and only then the next one moves. Guessing ahead, as GitLab does, pays with many changes an hour. Two rules come with it:

- A finished task that waits for the yes of the person uses no memory, but holds its files. It must not hold the line, nor count among the three of the rule: others
  pass, and it brings itself up to date once, after the yes.
- A task whose files are not known counts as touching all, so it runs alone.

## How to say an estimate with few tasks

- **What five tasks tell.** The middle of all tasks lies between the smallest and the largest of five picked at random with a chance of 93.75% [21]. That is about the middle, and not about the next task.
- **What they tell of the next one.** It falls between the smallest and the largest of `n` past ones in `(n - 1) / (n + 1)` of the cases, if nothing important changed between them [22]. That is 67% with 5, 80% with 9 and 90% with 19.
- **What the window has.** It shows the range from the 25th to the 75th percentile, and says nothing under 5 tasks (`docs/data-sources.md`). That range leaves about half of the past tasks out, so it must not read as "it will take".

| Past tasks | What to say, with invented figures |
|---|---|
| 0 | "Ainda não dá para dizer" |
| 1 to 4 | "3 prontas até agora: 20, 35 e 80 minutos". No range |
| 5 to 18 | "Das 5 últimas, a mais rápida levou 20 minutos e a mais lenta 80. A próxima pode ficar fora disso" |
| 19 or more | "Metade levou de 30 a 55 minutos; quase todas, menos de 80" |

The same holds for what fits: "cabem de 2 a 6, contando com 11 tarefas prontas". The rule uses the low end. The past tasks stop being a guide when the AI, the effort or the kind of work changes, so the text should say what they are of. The wording is our proposal.

## What can be measured here

A driver already may leave these in the ledger (`docs/driver.md`):

| Figure of the rule | Field | What it lacks |
|---|---|---|
| Memory of a task | `peak_private_mb` of the run and of each stage | It looks every few seconds, so a short burst can be missed. The kept table has the largest of the runs of a task, as `memory_mb` (`docs/data-sources.md`), and `ant_farm/measures.py` prints its percentiles from 5 tasks on. It does not keep the peak of each stage, which goes when the records are cleaned. `memory_mb` is null when a run of the task does not say its peak |
| Free memory | `free_start_mb` | Only at the start, and not while the person works. The kept table does not have it, so it goes with the records |
| Tasks side by side | `other_runs` | It also counts a run that only waits |
| Limit of a task | `quota_start`, `quota_end`, `usage.cost_usd` | Clean only with `other_runs` at 0, and a chat can still be in it |
| Wait for checks and for the review | `checks_s`, `review_s` | Not why they ran: a repeat because `main` moved looks like any other |

**Still missing:**

- `S` apart from `B`. Writing and testing happen in the same session, so the peak of that stage has both. Until they are apart, use the 75th percentile of the kept `memory_mb` as `S + B` for each task, with no shared burst: `M = floor((free - R) / peak)`. That is the sum without turns, so it is on the careful side with them.
- `free_start_mb` in the kept table, beside `memory_mb`. A driver refuses to start while another run lives (`docs/driver.md`), so by our reading it is the free memory with no other task at work, which is what `M` asks for.
- The processor: no field has it.
- The size of the driver itself, how long a finished task stood in the line, and how often two tasks met in the same file.

With five or more merged tasks that have `memory_mb`, `S` and `B` in the table of the rule can give way to that peak. The kept table may have them already: this session did not read it. Before the ceiling goes from 2 to 3, we would ask for ten pairs run side by side without the free memory falling under the reserve; that number is ours.

## Recommendation

One, and a second when there is room, with the rule above. Memory is what holds it back on this laptop: 0.7 to 1.5 GB free (`docs/decisions.md`) against some 1.8 GB that our sum asks for with one already running. So approving the rule changes nothing
on the first day: the second place opens when more memory is free, or when a measure shows that a task takes less than we assume.

The order matters: first read the `memory_mb` that is already kept, keep `free_start_mb` beside it, and put both in the sum once five tasks have them. It changes nothing in how tasks run, and it says whether the rest is worth building. Then the line and the choice by files, which help also with one at a time when finished work waits. Then the turn for
tests and installs, and only after it the second place. That last one changes the standard: `run.lock` names one run, and an older window would misread two, so it takes a new version (`docs/driver.md`).

**What would change the answer:** the peak of a usual task, tests included, against the 1.5 GB that was free at best. If no task ran when that was measured, two fit only with a peak of 0.5 GB or less, `(1.5 - 0.5) / 2`. If one
already ran at its full size, a second fits with 1 GB or less, `1.5 - 0.5`. `docs/decisions.md` does not say which it was, so count on 0.5 GB until `free_start_mb` tells: a peak between the two is no reason yet to build the second place. Also, more memory in the laptop moves `M` alone; and a week that one at a time already uses up makes the second place not worth building.

**Going back:** set the number to 1. A task that runs ends by itself, and the line and the measures stay useful.

## What was tried

- Pages of the maker first, then of GitHub, GitLab, Microsoft and Bun, then a study, then reports of users. Nothing was run or measured in this session, and no private record was read.
- A page that promised a benchmark of the memory of each session had no figure in it. It is not used.
- The post that gave the rule "not rocket science" its name, on testing each change before it gets in, answered with an error. So did the manuals of GNU make and of GNU parallel on their own site; for the second, the copy of Debian was read.
- A search for how many samples a forecast needs gave advice without a calculation, so the two plain results above are used.
- The paper of Uber was not read, only a summary of it. Long pages were read through a tool that sums them up, so a detail can be missing.

## Not proven

- What one task takes on this laptop, in any stage. The records and the kept table may say it, and this session did not read them. `S` is the top of one report [6], on a computer with 32 GB and an older version, of sessions that stood idle. One comment there names up to 860 MB without saying which kind of memory. `B` is a guess.
- That private memory is the right thing to set against the free one. Part of it can lie in the page file: the report behind `S` saw only 0.1 to 0.3 GB of each session in memory [6]. So `S` may be too careful.
- That the reserve holds. It is a margin and no wall: nothing stops a task that grows past `S`, or a test that passes `B`, once it started.
- That every test and install can be made to wait for its turn, also those that an agent starts by itself.
- That the bursts of tests on Windows are like the ones on Linux. A project with a browser or a heavy build in its tests can pass 0.5 GB by far.
- What the processor does with two tasks here. The study had 24 cores [2], and a laptop has far fewer.
- That newer versions of Claude Code no longer grow without end on Windows. The reports are of older ones [6][7], and no page we read says that it was solved.
- Whether one at a time leaves part of the week unused here. The records can say it, and this session did not read them.
- That two sessions spend exactly twice as much: the maker says "roughly" and gives no measure [12].
- How often two tasks that name different files still break each other. Only the checks after `main` is brought in show it.

## Sources

1. [One user: memory of seven open sessions on Windows 11](https://dev.to/desk-anvil/claude-code-memory-usage-on-windows-11-7-open-sessions-measured-1j7b), 2026-12-26, read 2026-12-28
2. [AgentCgroup: Understanding and Controlling OS Resources of AI Agents](https://arxiv.org/html/2602.09345v2), 2026-02-21, read 2026-12-28
3. [Claude Code: setup and system requirements](https://code.claude.com/docs/en/setup), no date, read 2026-12-28
4. [Claude Code: troubleshooting](https://code.claude.com/docs/en/troubleshooting), no date, read 2026-12-28
5. [Bun 1.5](https://bun.com/blog/bun-v1.5), 2026-12-18, read 2026-12-28
6. [Claude Code issue 96299, by users](https://github.com/anthropics/claude-code/issues/96299), 2026-09-23, read 2026-12-28
7. [Claude Code issue 42169, by users](https://github.com/anthropics/claude-code/issues/42169), 2026-04-01, read 2026-12-28
8. [One blog: how many sessions at once](https://dev.to/amitrix/how-many-claude-code-sessions-can-and-should-you-run-simultaneously-72k), 2026-06-06, read 2026-12-28
9. [Microsoft: introduction to the page file](https://learn.microsoft.com/en-us/troubleshoot/windows-client/performance/introduction-to-the-page-file), 2026-02-19, read 2026-12-28
10. [Claude Code: dynamic workflows](https://code.claude.com/docs/en/workflows), no date, read 2026-12-28
11. [GNU parallel: manual, copy of Debian](https://manpages.debian.org/testing/parallel/parallel.1.en.html), no date, read 2026-12-28
12. [Claude Code: agent view](https://code.claude.com/docs/en/agent-view), no date, read 2026-12-28
13. [Claude Code: agent teams](https://code.claude.com/docs/en/agent-teams), no date, read 2026-12-28
14. [Claude help: usage and length limits](https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work), no date, read 2026-12-28
15. [Claude Code: costs](https://code.claude.com/docs/en/costs), no date, read 2026-12-28
16. [Claude help: Claude Code with a Pro or Max plan](https://support.claude.com/en/articles/11145838-using-claude-code-with-your-pro-or-max-plan), no date, read 2026-12-28
17. [GitHub: managing a merge queue](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue), no date, read 2026-12-28
18. [GitHub: merge queue is generally available](https://blog.github.com/news-insights/product-news/github-merge-queue-is-generally-available/), 2023-07-12, read 2026-12-28
19. [GitLab: merge trains](https://docs.gitlab.com/ci/pipelines/merge_trains/), no date, read 2026-12-28
20. [A summary of the paper of Uber, Keeping master green at scale](https://blog.acolyer.org/2019/04/18/keeping-master-green-at-scale/), 2019-04-18, read 2026-12-28
21. [Hubbard's Rule of Five](https://rww.quarto.pub/dadm-faq/posts/rule-of-five/index.html), 2023-02-05, read 2026-12-28
22. [Wikipedia: prediction interval](https://en.wikipedia.org/wiki/Prediction_interval), 2026-12-11, read 2026-12-28
23. [GNU sem: manual, copy of Debian](https://manpages.debian.org/testing/parallel/sem.1.en.html), 2026-07-01, read 2026-12-28
