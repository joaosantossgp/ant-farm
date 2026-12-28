# A standard project: from what a new one is born

## Em português, para decidir

Hoje cada projeto novo começa vazio, ou com arquivos copiados à mão. Esta pesquisa procurou o que já existe para um projeto nascer pronto para os
agentes, e para receber depois o que os outros ensinaram. Nada foi instalado nem testado: tudo vem da leitura das páginas de quem faz as
ferramentas e dos arquivos deste projeto.

**O que já existe.** O GitHub copia um projeto modelo com um clique, mas a cópia nasce separada: o que o modelo aprende depois não chega nela sozinho.
Um programa livre chamado Copier faz a cópia e também traz as mudanças. Ele guarda o que você respondeu ao criar o projeto, compara o modelo
antigo com o novo e mantém o que você mudou. Quando os dois lados mexeram na mesma linha, ele marca o lugar e alguém escolhe. Há também modelos prontos
de outras pessoas e coleções de habilidades, que ensinam a IA a planejar e revisar, mas não trazem as regras do projeto.

**O que muda para você.** Você descreve o projeto e escolhe um nível: leve, padrão ou crítico. Ele nasce com regras, formulários de tarefa e um comando
que confere tudo. Quando o modelo melhora, cada projeto recebe uma proposta de mudança, que passa pela mesma revisão de sempre. Um projeto que cresceu
pode mudar de nível.

**Os três níveis cabem em um modelo só.** Cada nível acrescenta arquivos ao anterior, e poucas regras mudam com o nível. A
principal é quem deixa o trabalho entrar: no crítico é sempre você, nunca um agente sozinho. O modelo escreve essas regras conforme o nível escolhido.
Três modelos separados seriam três lugares para corrigir a mesma coisa. O que entra em cada nível é proposta nossa, e está em uma tabela mais abaixo.

**O motorista não entra no modelo.** O motorista é o programa que leva uma tarefa até o fim. Ele fica instalado uma vez no computador, e cada projeto
guarda só as suas escolhas. Assim não há cópia para envelhecer. O seu pedido de um projeto padrão (a tarefa 25) diz que hoje ele pertence a um projeto só.
Soltá-lo de lá é um trabalho à parte, de tamanho que não sabemos, porque não vimos o programa.

**Quanto custa.** O Copier é grátis. Montar o modelo leva algumas tarefas, e cada melhoria dele gera uma revisão pequena em cada projeto. Projetos privados
no GitHub grátis têm 12 dólares por mês de uso para as conferências, o que dá perto de 2.000 minutos em máquina Linux ou 1.200 em
máquina Windows. Projetos públicos não pagam.

**O que arrisca.** Um erro no modelo pode chegar a todos os projetos, por isso a mudança chega como proposta e nunca direto. Com um motorista só, uma versão
ruim dele faz todos os projetos pararem de uma vez, por isso voltar à versão anterior tem de ser um comando só, pronto antes de usá-lo em todos. O Copier tem um defeito aberto
no Windows que faz arquivos inteiros parecerem mudados; quem o relatou diz que uma configuração evita isso, e nós não testamos. E, em projeto privado no plano
grátis, o GitHub não impede que alguém pule a conferência: ali quem segura é o motorista. Para o nível crítico isso pode pedir um plano pago. O de equipe custa 4 dólares por pessoa ao mês; o preço do
individual não achamos.

**Como se volta atrás.** O projeto criado é feito de arquivos comuns e não precisa do Copier para funcionar. Para parar, deixa-se de pedir as mudanças.
Uma atualização ruim é uma proposta que se recusa, ou se desfaz como qualquer outra.

### Pergunta

De onde nasce um projeto novo?

- **Modelo nosso, que traz as mudanças depois**: um modelo com três níveis, feito do que já funciona aqui; pede um programa grátis a mais e uma revisão pequena por melhoria
- **Modelo nosso, só a cópia**: o mais simples, com um clique no GitHub; cada projeto envelhece, e cada melhoria é levada à mão
- **Modelo pronto de outra pessoa**: começa logo; traz peças de que uma pessoa só não precisa, e não conhece o seu motorista nem os seus níveis
- **Só uma coleção de habilidades**: a IA planeja e revisa melhor organizada, segundo quem faz; regras, formulários e conferência ficam por fazer
- **Nenhum modelo por agora**: não custa nada; cada projeto novo continua sendo montado do zero

Recomendada: Modelo nosso, que traz as mudanças depois. É a única opção que junta as suas regras com um jeito já pronto de levar melhorias aos projetos que existem, e dá para provar com um projeto pequeno antes de confiar.

### Próximos passos

- Provar o caminho com um projeto inventado: ele nasce, os dois lados mudam a mesma linha, e se vê no Windows o que a atualização faz
- Separar o que serve a qualquer projeto: regras, formulários e conferência deixam de falar desta janela e podem ser copiados
- Montar o modelo com o nível leve: um projeto pequeno nasce com o mínimo e a conferência passa
- Acrescentar os níveis padrão e crítico: a mesma pergunta escolhe o nível e quem deixa o trabalho entrar, e um projeto pode subir depois
- Instalar o motorista uma vez para todos os projetos: um projeto novo o usa sem cópia, e dá para voltar à versão anterior
- Avisar quando um projeto está atrás do modelo: um programa compara as versões e abre a proposta de mudança
- Criar um projeto pela conversa: a pessoa descreve, vê o que será criado, diz sim, e ele nasce privado com as primeiras tarefas

## Question

From what should a new project of one person be born, so that agents can work on it at once, and so that it also gets what the template learns later?

## Options compared

"Maker" marks what somebody says of their own product. Nothing was run.

| Option | Gives | Costs and limits |
|---|---|---|
| **Our template, with Copier** | Our rules, one question for the level, and updates that keep local changes [1][2] | A program to install (MIT, Python 3.11 or newer, Git 2.27 or newer [4]); conflicts to settle; an open bug on Windows [5] |
| **Our template, as a GitHub template repository** | One click, or one call with nothing installed [9][10] | One copy with a single commit and unrelated history, so no merge from the template [9] |
| **A ready public template** | A start today; the two that we read are MIT [14][15] | Made for others: see "What public templates have in common" |
| **A collection of skills**, such as Superpowers | Planning, tests and review as steps of the agent, kept outside the project (maker) [19] | No forms, no checks on GitHub, no rules of the project |
| **Nothing** | No work | What works here has to be copied by hand, and grows old in each place |

### How later changes arrive, and what happens when both sides changed

| Tool | How a change arrives | Both sides changed the same place |
|---|---|---|
| GitHub template | It does not. The page describes only the creation, and says that branches with unrelated histories cannot be merged [9] | Nothing, because nothing arrives |
| Copier | `copier update`: makes the project again from the old template, takes the difference to yours, applies the new template and puts your difference back [1] | Marks in the file, as git does, or a `.rej` file beside it. A person or an agent settles it [1] |
| Cookiecutter with Cruft | Cookiecutter alone brings none [3]. `cruft update` makes a patch between the two versions of the template and applies it [7] | A three-way merge, with marks or refused pieces to review [7] |
| Yeoman | None, by the table of Copier, a competitor [3] | Nothing |
| Template sync, an action for GitHub by one maintainer | A pull request on a schedule [12] | Its default options hold `-X theirs` [12]. We read that as: the template wins, and the local line is lost unless the reviewer sees it |
| Spec Kit | `specify integration upgrade` renews its own files, and keeps a list of them [17] | It stops when one of its files was changed here, unless forced [17] |
| Plugin of Claude Code | The plugin lives outside the project and is replaced whole [23] | No conflict: there is nothing local |

More on Copier, the one that fits best:

- A file deleted in the project stays deleted, and one listed in `skip_if_exists` is made once and never written over [1][2]. The first suits what a project does not want; the second suits a
  README or a list of decisions, which belong to the project after the birth.
- It wants a clean work folder, a template with tags, and its own `.copier-answers.yml` untouched by hand [1].
- `copier check-update` answers by exit code whether there is something newer [1]. So a program, and not an AI, can look.
- Commands that a template would run are off unless one trusts it with a flag [2]. We would use none: the agent that creates the project runs what is needed, in sight.
- It is alive: 9.19.3 came out on 2026-12-27 [4]. Cruft had two years between 2.16.0 and 2.17.0, of 2026-12-27 [8]. That and the single question for the level are why we prefer Copier.
- Renovate can open the update as a pull request [13]. Its page does not speak of conflicts, and it is one more service. Our own small program is enough at first.

**The bug on Windows.** With `core.autocrlf` on, Copier writes other line ends and git shows whole files as changed; reported in March 2025 and still open [5]. The user who reported it says that a
`.gitattributes` avoids it [5]. The one here covers only `.githooks`, so the template needs a line for every text file. Another open report: a new file can lose the mark that lets it run, when git ignores that mark [6].

### What public templates have in common

Read: a general template for GitHub [14], a generator of web applications [15], Spec Kit [16], BMAD [18], Superpowers [19], and what OpenAI wrote of its own repository [20]. All of it is what the makers say.

| Practice | Who has it | For one person |
|---|---|---|
| One short file of instructions that points to the rest | [14][15][20]; OpenAI speaks of about 100 lines [20] | Keep. Here it is `AGENTS.md`, 60 lines at most by `tests/test_repository.py` |
| Think, plan, build and review as separate steps | [16][18][19] | Keep as the stages of the driver, not as more files in each project |
| A review as a step of its own | [19][20]; a ready command for it in [14][15] | Keep: `docs/workflow.md`, Merge |
| A way to bring later changes | A three-way merge on a branch in [15], a list of its own files in [17], a folder apart for what one changed in [18]. None in [14] | Keep: Copier does it |
| Checks that run by themselves | [14][15][20]. In [14] they only run by hand until one fills them in | Keep: one command, `tests/check.py` |
| Programs that find old documents | [20] | Keep the small one: paths that no longer exist, in `tests/test_repository.py` |
| More or less process by the size of the work | A short and a full way in [18], presets in [15] | Keep: these are our levels |
| Forms for issues and pull requests | [14] | Keep: the driver and the window read their headings |
| Code of conduct, contribution guide, address for reports of security | [14] | Leave out, unless others will contribute |
| Instructions for many AI programs | [14][19] | Leave out until a second one is in use |
| A folder of specification for each feature | [16] | Leave out: the issue already is that |
| Many roles of agents, presets of a whole product | [15][18] | Leave out |

**Short matters.** A study, in its third version, found that files of context in general did not raise the success of agents and raised the cost by more than 20%. They did help to say practices that are not usual [21]. So a
template should carry the rules that an agent could not guess, and no tour of the code.

### What this repository would give

Read in the files of today. "As it is" means without a change of words.

| Piece | As it is | To change first |
|---|---|---|
| `AGENTS.md` | The shape: what it is, where to go, commands, hard rules | Rules 3, 6 and 7 hold anywhere, but their words speak of a screen or of this window. Rule 1 is for a public project; 2, 4 and 5 are of this window. The lines that point to a file which a level does not have |
| `docs/workflow.md` | Issues, Documents, Modules | In Merge and in "A change": the pictures and the names of the check files. Who merges, which changes with the level. The two named dependencies |
| `docs/AGENTS.md` | One home for each fact | The list of files |
| `.github/ISSUE_TEMPLATE` | The headings of the task: outcome, how we know, files it touches | Phrases on "the window" and "a replay" |
| `.github/PULL_REQUEST_TEMPLATE.md` | All the headings | One comment that names the window |
| `.githooks` | Commit and push both end in one script | It looks for Python in one place, and refuses without it |
| `tests/private_names.py` | The search for private names and personal addresses | Nothing in the search; the name of the private config in one test of whether a list must exist |
| `tests/test_repository.py` | Private names, paths that exist, a short root file | The part on the policy of the page |
| `tests/check.py` | The three ways: all, `--commit`, `--push` | All of the part on the page and its weight. Each project fills in its own |
| `.github/workflows/checks.yml` | Reads only, no secret, a time limit, actions pinned to a commit | Windows and Node only where needed |
| `.github/dependabot.yml` | Once a month | Which kinds of package |
| The form of a research | The form itself, in `docs/driver.md`, "A research" | The sentence that names `ant_farm/reports.py`, a file that only this repository has: `tests/test_repository.py` would fail on it |

**What a copy of files does not bring.** Each needs a step of the creation, and a program can do all of them:

- The labels. `gh label clone` copies them from another repository and leaves alone those that exist [11].
- `core.hooksPath`, which is set in each copy on a computer (`README.md`, Set up).
- Privacy. In the API of GitHub a repository made from a template is public unless one says otherwise [10], so "private by default" has to be said by us.
- The entry in the config of the window, and the folder of the records (`docs/driver.md`, "What a project gives").

### Three levels in one template

The three names come from the issue. **The comments that decided them were not among the files of this session, so the content below is our proposal**, to compare with those comments.

| | Light | Standard, adds | Critical, adds |
|---|---|---|---|
| For | A trial, a script | What is used every week | What touches money, data of others, or publishes |
| Files | A short `AGENTS.md`, task form, one check, private names | `docs/workflow.md`, decisions, all the forms, checks on GitHub, hooks | A list of what can go wrong and how to go back |
| Review | The check | A reader that did not write it | That reader, and the person |
| Who lets it in | The driver | The driver, but for look and rules | Always the person |

- **One template is enough, but the levels do not only add files.** Most of the difference is files that a level adds: Copier makes a file or a folder only when an answer asks for it, and a question can have fixed choices [2]. A few common files have to say something else in each level:
  - `AGENTS.md` sends the agent to `docs/workflow.md`, which Light does not have, and `tests/test_repository.py` fails on a path that is gone.
  - The part Merge of `docs/workflow.md` says that an agent merges by itself. Copied as it is into Critical, it would tell the agents to do what only the person may do there.
- **How the template settles it.** Copier fills in the content of a file from the answers, when its name ends in `.jinja` [39]. So the few lines of `AGENTS.md` that point elsewhere come from the level. We would move who merges to a small file of its own, one text for each level, and
  keep the rest of `docs/workflow.md` the same: fewer lines that differ are fewer places where an update collides (our reasoning). A program can then make a project of each level and run its check, and look that the rules written for Critical do not let an agent merge alone.
- **Going up a level** is a new answer to the same question: `copier update` accepts one changed answer and keeps the others [1]. It also changes those few lines, so one that the project wrote again by hand can conflict (our reasoning). Going down was not described, and we would not promise it.
- **More than one template** makes sense for another reason: the kind of project, such as a site or a Python program. Copier lets several templates live in one project, each with its own file of answers [2]. Wait for the second kind to exist.
- **What GitHub holds at the critical level.** The plan pages do not fully agree. Rules for branches come, for private repositories, with Team at $4 per user a month, and on Free only for public ones [27][38]. Another page gives protected branches in private
  repositories to the Pro plan and does not list them for Free [26]. On Free and private, then, "nobody skips the check" is held by the driver and the hooks, and not by GitHub.
- **Minutes.** Free has $12 a month of use and Pro has $18 [26][28]; a minute costs $0.006 on Linux and $0.010 on Windows, and public repositories do not pay [28]. By our sum that is some 2,000 or 1,200 minutes on Free. So the template should use Linux unless the project needs Windows.

### How the driver reaches a new project

Today the window opens the driver by its whole path, in the folder of the project, with the number of the task (`docs/driver.md`). The example config already has the driver in a folder outside the project (`config.example.json`).
**So the agreement already permits one driver for many projects.** What is missing is in the driver. The goal that this research belongs to, issue #25 of this repository, says under "To settle before building" that today the driver belongs to one project. That is the word of the owner, of 2026-12-27.
We read it on 2026-12-28 in the copy that this session was given, and not on the web, so it has no number in Sources. `README.md` says only that the driver comes from elsewhere, and its code was not looked at.

| Way | Grows old? | Against it |
|---|---|---|
| Copy it inside the template | Yes, in each project, and every correction is a merge of code | The worst for a program that changes often |
| A git submodule | Each project keeps its own commit until somebody moves it, and a plain clone leaves the folder empty [36] | One more step in each work folder |
| **Installed once on the computer, with a version** | No: one place | A bad version stops every project at once, so the previous one must be one command away |
| A plugin of Claude Code | No, but see below | It carries skills and hooks to the AI; the driver is what starts the AI |
| Checks as a workflow shared on GitHub | It follows the version that each project names [29]. A private one can be shared with private projects of the same owner [30] | Good for checks on GitHub, not for the driver |

**The third is our choice.** `pip` installs from a git address at a tag [35], and `uv` keeps each tool in an environment of its own and upgrades it by command [34]. A project that must stay behind can name another path in its entry of the config.

**Somebody already splits it so.** In Symphony, by OpenAI, the service is one program, and each repository owns a file with its settings and the text for the agent, kept with its code [32]. We would copy that idea and not the program: its maker calls it a prototype for evaluation only [33],
its demonstration works from a board of Linear [31], and its ready files are for macOS and Linux [33].

What the project then holds is small: its level, its check, its labels, and what may be merged without the person. `docs/driver.md` does not yet say where a driver reads this. It is a new optional thing, so by the rule there it needs no new version.
The window already says what a project lacks, with `python -m ant_farm --check-projects`.

### Skills and shared rules, instead of a copy

- A plugin can carry skills, agents and hooks, but a file of project instructions inside it is not read [22]. So it cannot replace `AGENTS.md`.
- For a collection of our own, updates by themselves are off until turned on [24]. They also run only in a session with a person [23]. A driver that works alone would have to ask for the update itself.
- Rules in the folder of the user reach every project on the computer [25]. But they are of one AI and one computer, and a person who reads the repository does not see them (our reasoning).
- Default forms for all projects of an account can live in one public repository, and a project with forms of its own ignores them [37]. That saves a copy. It also puts what the driver depends on outside the project, so we would keep them in the template.

## Recommendation

One template of our own, made with Copier, with one question for the level, and the driver installed once outside it. The reasons:

1. No ready template that we read knows the agreement of `docs/driver.md`, and most of what we need already works here.
2. Copier already does the hard part, which is to bring a change to a project that also changed [1]. Nothing of our own has to be written for it.
3. The way out is cheap. The result is plain files, and without the file of answers it is a project like any other (our reasoning).

**Keep the copied part small.** What changes often goes where there is one copy, the driver. What a project owns after the birth is made once. Only what is left, rules, forms, hooks and the search for private names, is updated by merge.

**An update is a pull request like any other**, with the check and the review of the level. It is never applied to all projects in one go: first to an invented project, then to one real one.

What would change the answer: the trial on Windows shows whole files as changed even with `.gitattributes`; or there will only ever be one or two more projects, and then the copy by GitHub is enough.

## What was tried

- The pages of the makers first: Copier, Cruft, GitHub, Claude Code, Spec Kit, BMAD, Superpowers, Symphony. Then the open reports about Windows, one study and two public templates.
- One search for ready templates with instructions, hooks and checks together. It gave mostly lists and articles with figures that have no source; none is used.
- A search for conflicts of Copier over line ends found nothing on Copier; the reports came from its own list of issues.
- The page of GitHub on protected branches did not say in which plans private repositories have them, so the pages on plans and prices were used.
- The page on the options of Dependabot was read only in part, and is not used as a source.
- Most pages were read through a tool that answers questions about a page, not line by line, so a detail of one can have been missed.
- The files of this repository were read, and not its history. No other project was looked at, so what worked there is not here.

## Not proven

- That Copier works well on this computer, and that `.gitattributes` really avoids the bug: one user says so [5].
- How often an update would conflict here. No figure was found, and it depends on how much each project changes the common files.
- What the owner decided for each level, beyond the three names.
- What happens to the files of a level when a project goes down to a smaller one.
- That the driver still belongs to one project, beyond the text of issue #25, and how much of it is tied to that project: its code is not here. The size of that work is unknown.
- The price of the Pro plan: the page of prices that we read does not list it.
- That any of these templates makes agents deliver more. The makers say so of their own; the one study that we read is on files of context alone [21].
- That the hooks work in a project without Python: the ones here refuse.

## Sources

1. [Copier: updating a project](https://copier.readthedocs.io/en/stable/updating/), no date, read 2026-12-28
2. [Copier: configuring a template](https://copier.readthedocs.io/en/stable/configuring/), no date, read 2026-12-28
3. [Copier: comparison with other tools, by its maker](https://copier.readthedocs.io/en/stable/comparisons/), no date, read 2026-12-28
4. [Copier: package and versions](https://pypi.org/project/copier/), 2026-12-27, read 2026-12-28
5. [Copier issue 2041, by a user: line ends on Windows](https://github.com/copier-org/copier/issues/2041), 2025-03-17, read 2026-12-28
6. [Copier issue 2630, by a user: the mark that lets a file run](https://github.com/copier-org/copier/issues/2630), 2026-04-21, read 2026-12-28
7. [Cruft: documentation](https://cruft.github.io/cruft/), no date, read 2026-12-28
8. [Cruft: package and versions](https://pypi.org/project/cruft/), 2026-12-27, read 2026-12-28
9. [GitHub: creating a repository from a template](https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-repository-from-a-template), no date, read 2026-12-28
10. [GitHub API: create a repository using a template](https://docs.github.com/en/rest/repos/repos?apiVersion=2022-11-28#create-a-repository-using-a-template), no date, read 2026-12-28
11. [GitHub command line: label clone](https://cli.github.com/manual/gh_label_clone), no date, read 2026-12-28
12. [Template sync, an action for GitHub](https://github.com/AndreasAugustin/actions-template-sync), no date, read 2026-12-28
13. [Renovate: Copier](https://docs.renovatebot.com/modules/manager/copier/), no date, read 2026-12-28
14. [A general template with instructions for agents](https://github.com/0xferit/template), no date, read 2026-12-28
15. [A generator of web applications with instructions for agents](https://github.com/vstorm-co/full-stack-ai-agent-template), no date, read 2026-12-28
16. [Spec Kit](https://github.com/github/spec-kit), no date, read 2026-12-28
17. [Spec Kit: upgrade](https://github.github.io/spec-kit/upgrade.html), no date, read 2026-12-28
18. [BMAD Method](https://github.com/bmad-code-org/BMAD-METHOD), no date, read 2026-12-28
19. [Superpowers](https://github.com/obra/superpowers), no date, read 2026-12-28
20. [OpenAI: harness engineering](https://openai.com/index/harness-engineering/), 2026-02-11, read 2026-12-28
21. [Evaluating AGENTS.md: Are Repository-Level Context Files Helpful for Coding Agents?](https://arxiv.org/abs/2602.11988), 2026-09-29, read 2026-12-28
22. [Claude Code: plugin manifest](https://code.claude.com/docs/en/plugins-reference), no date, read 2026-12-28
23. [Claude Code: how plugins are loaded and updated](https://code.claude.com/docs/en/plugins/loading.md), no date, read 2026-12-28
24. [Claude Code: host a marketplace](https://code.claude.com/docs/en/plugins/host-marketplace.md), no date, read 2026-12-28
25. [Claude Code: instructions and memory](https://code.claude.com/docs/en/memory), no date, read 2026-12-28
26. [GitHub: plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans), no date, read 2026-12-28
27. [GitHub: pricing](https://github.com/pricing), no date, read 2026-12-28
28. [GitHub Actions: billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions), no date, read 2026-12-28
29. [GitHub Actions: reuse workflows](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows), no date, read 2026-12-28
30. [GitHub Actions: settings of a repository](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository), no date, read 2026-12-28
31. [Symphony](https://github.com/openai/symphony), no date, read 2026-12-28
32. [Symphony: specification](https://raw.githubusercontent.com/openai/symphony/main/SPEC.md), no date, read 2026-12-28
33. [Symphony: the example in Elixir](https://raw.githubusercontent.com/openai/symphony/main/elixir/README.md), no date, read 2026-12-28
34. [uv: tools](https://docs.astral.sh/uv/concepts/tools/), no date, read 2026-12-28
35. [pip: install from version control](https://pip.pypa.io/en/stable/topics/vcs-support/), no date, read 2026-12-28
36. [Pro Git: submodules](https://git-scm.com/book/en/v2/Git-Tools-Submodules), no date, read 2026-12-28
37. [GitHub: default community health files](https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/creating-a-default-community-health-file), no date, read 2026-12-28
38. [GitHub: about rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets), no date, read 2026-12-28
39. [Copier: creating a template](https://copier.readthedocs.io/en/stable/creating/), no date, read 2026-12-28
