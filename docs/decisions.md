# Decisions

Newest last. A replaced one stays, marked.

## 2026-12-27: a WebView2 window opened by pywebview

React needs a browser engine, and the one Windows already has is shared and light. The
host in Python reads the records directly. No engine is shipped with the app.

## 2026-12-27: three browser flags, and no more

`--disable-gpu`, `--in-process-gpu` and `--renderer-process-limit=1`. They take about 140 MB
off what the window reserves (table below). Turning off SmartScreen and extensions saved
nothing that could be measured, so both stay as Windows has them. Microsoft may change what
a flag does: measure again after an update of the engine. (Later the same day `--js-flags` came too: see "one screen, the
land, in place of the lists".)

Measured on an 8 GB laptop with 0.7 to 1.5 GB free, dev mode off, all processes together, in MB.
Two runs each. Windows takes idle memory back when it is short, so the peak is the fair
figure for "in use"; "reserved" does not move with it.

| | Peak in use, first 20 s and one task opened | Peak reserved |
|---|---|---|
| These three flags | 97 and 124 | 173 and 177 |
| No flags | 145 and 148 | 314 and 396 |

## 2026-12-27: the page comes from a private address, not from a file or a server

pywebview 6.2.1 opens the Python methods to any page the window shows, and lets a page
opened from a file read every other file. So:

- WebView2 maps the built folder to an address that exists only inside the window. No port
  opens, and a local file cannot be read from the page.
- Any navigation and any new window is cancelled. A link to GitHub opens in the person's
  browser, through a Python method that takes no other address.
- The policy in `ui/index.html` allows only what the build made: no other host, no inline
  script, no `eval`, no connection. assistant-ui and dev mode need no exception. Starting
  Vite in dev mode one day will: give the exception to that mode only.

## 2026-12-27: ready parts instead of our own

Buttons, fields, banners and the side panel were adapted from earlier work of ours, cut to
what this one uses. The step list is assistant-ui 0.16.0, at an exact version and in one
file (`ui/src/screens/Steps.tsx`): it follows the end of a run while the end is in sight,
and is where a real conversation will go. It is loaded with the first task that is opened.

## 2026-12-27: public code, private records

The code is public. What is about a followed project (its records, scripts,
names) stays in that project, and the app reads it in place through a config that git
ignores. A test looks for private names in every file that could be published.

## 2026-12-27: records are read in place, and never held

No copy, no database, no watcher: the time and size of each file say whether to read it
again. Files are opened so that the driver can still delete them. The saved state of the
issue that runs is left alone, because a reader makes its replacement fail on Windows.

## 2026-12-27: dev mode lives inside the app

One build, one window. Dev mode is off at every start, is entered by a shortcut or a button,
and its code is loaded only then. The other way, a second build, would drift from the app
in use.

## 2026-12-27: time left is a range from past tasks

The spread is wide, so one number would be a promise nobody can keep. Only past tasks that
took longer than the one that runs count, and waiting for checks is inside them.

## 2026-12-27: picks and queue live in the folder of the user, not in a repository

The window runs in private mode, so what the page stores is gone when it closes, and a comment
may hold a private name. Everything is in `%USERPROFILE%\.ant-farm`. Not `%LOCALAPPDATA%`: an
app that runs agents may see a private copy of new folders there. A pick says who recorded it,
the owner's click or an agent, but every program of the user can write the file. So it is a
preference and never an approval.

## 2026-12-27: agents reach the window through files, not a port

A port would open the window to every page and program that can reach it, and needs a key. A
command is a file that the window takes within half a second. With dev mode off that costs a
thread that wakes twice a second and lists one folder, 0.11 ms each time; the code comes with the
first command. It goes to the page as encoded data through `run_js`, not `evaluate_js`, which
wraps the script in an `eval` of its own.

Only the window writes the picks. `dev_pick` of the page always says `owner`, and a pick that
came by command always says `agent`, so neither side states who it is.

## 2026-12-27: the checks run on GitHub, and the look for private names here

Replaces the decision of the same day to run everything on this computer: several agents work at the same time
on a laptop of 8 GB, and each push waited for its turn there. One workflow runs `tests/check.py` on GitHub's
Windows machine, for each pull request and for `main`, never on a computer of ours: a pull request from anyone
would run its code there. It only reads, has no secret, and each action is fixed to a commit.

The server does not have the list of private names, so that test is skipped there. The hooks of the commit and of
the push stay its only guard.

## 2026-12-27: public, and without a licence for now

Public, because the checks are then free on GitHub and rules can hold `main`. Without a licence, by the owner's
choice: anyone may read the code, or fork it on GitHub, whose terms allow that; for more, they ask. A licence can be added on any day; one
that was given cannot be taken back from what was already published.

- `main` changes only by pull request, with `checks` passed; no forced push, no deletion.
- The workflows of anyone from outside run only after approval. Never a runner of ours in this repository: a fork
  could ask for it by name.
- The history began again on that day, without a personal address in who wrote each commit. The push now refuses one.
  Issues kept their numbers; the pull requests of before are issues, closed, with what was said in them.

## 2026-12-27: a limit on what the page loads at start

810 kB of all that is built, fonts included, but what is loaded on demand; it took 785 kB when the
limit was set, 538 of them fonts. The room is less than
assistant-ui weighs (176 kB), so bringing that back into the start fails.

## 2026-12-27: 400 MB with the window open

The rule was 150 MB in use at the peak. The nest and the projects seen from above, as chosen in the visual rounds
(issue #3), pass it, and only a much simpler drawing would not. Measured in a trial window with 40
projects, the window and every process it started added up, in MB, reserved / in use:

| | At rest | Peak |
|---|---|---|
| An empty window | 141 / 95 | |
| The trial, drawn without the graphics card | 238 / 185 | 362 / 288 |
| The trial, with it | 499 / 205 | 948 / 314 |

The drawing stays without the card. The limit is now on what is reserved, the higher of the two and the one that
does not move when Windows takes idle memory back. Reserved is `PrivatePageCount` of `Win32_Process`; in use
is `WorkingSetPrivate` of `Win32_PerfRawData_PerfProc_Process`. Those numbers are of a trial, not of this app:
measure the real window when that drawing is in it.

## 2026-12-27: the look of the rounds becomes the parts of the page

The values of the last trial of the rounds are in `ui/src/tokens.css` and its pieces in `ui/src/components`.

- **Letter:** Atkinson Hyperlegible Next, made for people with low vision, in place of Inter. One file, Latin
  letters, 33 kB. JetBrains Mono went away: the few numbers in columns use the letter of Windows.
- **Icons:** the shapes in use of Nodo (MIT, `ui/public/fonts/LICENSES.md`), copied into
  `ui/src/components/Icon.tsx`. Nothing is asked of the network.
- **Weight at start:** 784,817 bytes before, 310,465 after. The parts themselves are not in the second figure:
  until the new screen uses them they come only with dev mode.
- **Left out**, because nothing does them yet: marking a star, choosing the soil, who starts the tasks and what
  happens when the limit ends.
- **What the person chose is kept by Python**, because the window runs in private mode and forgets what the page
  stores. It is beside the config and not in `%USERPROFILE%\.ant-farm`, because stars and soils are of the projects of
  that config.

## 2026-12-27: how the drawing works, and what it takes

The land and the nest are drawn on two canvases by plain TypeScript, with no library and no React inside
(`ui/src/scene/AGENTS.md`). One worker does what takes long, so the page never waits for it.

- **Seats grow from the middle.** The trial had 40 places set by hand. Here they come from a sum with a fixed
  start, so any number fits and one more project moves none of the others.
- **Few projects fill the window.** Up to six are seen from so near that every card is open: up to three in one row,
  whatever stars they have, and more in two rows, which need a window about 770 points high. When the cards do not fit
  (a smaller window, larger letters), all of the names are shown instead, from farther away. The price: going from six to
  seven moves everybody once, but the first three stars, and going from three to four moves who has no star.
- **An unknown AI has a color of its own, neutral.** The trial gave it the color of Claude, which said something false.
- **Tests in TypeScript run in Node itself**, which reads the types away (22.18 or newer). No new tool.

Measured with `tests/measure_scene.py`: the window of the app with the scene alone, 1538 by 812 points at 125%, 40
invented projects, dark and light, without the graphics card. The builder and the reader of the change measured, on the
same laptop, and the ranges hold what both saw:

| | Dark | Light | Limit |
|---|---|---|---|
| Reserved at rest, MB | 250 to 253 | 247 to 252 | |
| Reserved at the peak, MB | 330 to 351 | 356 to 376 | 400 |
| Between two frames at rest, ms (95% under) | 10.1 | 10.4 to 11.6 | 16 |
| Same, while the wheel turns | 29.9 | 30.1 | |
| Click to the nest of 12, dug ahead, with the cut, ms | 382 to 468 | 379 to 426 | 600 |
| Same, clicked at once, before the change below, ms | 543 to 700 | 557 to 732 | 600 |
| Same, after it, ms | | 517 to 543 | 600 |

When the click comes before the nest is dug, the ground opens faster by what the person already waited: from 0.4 down to
0.24 of a second. With the digging held back on purpose, up to some 260 ms of waiting stayed under 560 ms in all; the
very first nest after the page opens took 700 once. When the window tells its page that
nobody sees it, the scene draws no frame; that was measured by telling it so, and not with a minimized window. The
rest of the page is not in these numbers: measure again when it is.

## 2026-12-27: one screen, the land, in place of the lists

The two layouts of the first screen went away with their question: the land chosen in the rounds is the screen, and a
project is a nest in it.

- **A task opens beside its nest.** Its question is there as text, and it was answered on GitHub until the window could do it ("the window acts", below).
- **The look goes with the address of the page**, after the `#`, so that the first paint is already in the chosen mode
  and the content policy stays as it was.
- **A project without a driver** takes its deliveries from the merged pull requests of GitHub, the last 100.
- **After the week of the plan turned**, and until a new reading, no screen says what share a project used.
- **Windows' own setting of motion is not asked.** Only the choice in the settings stops the ants.
- **Weight at start:** 447,913 bytes of the 810,000.

Measured with `tests/measure_window.py`, invented projects, 1538 by 812 points at 125%, three windows for each case, the
**highest** of the three (lowest to highest at the peak):

| Reserved, MB | At rest, with the land | A nest with a task open | Peak | Limit |
|---|---|---|---|---|
| 3 projects, dark | 226 | 329 | 342 (328 to 342) | 400 |
| 3 projects, light | 224 | 330 | 339 (336 to 339) | 400 |
| 40 projects, dark | 253 | 383 | **409** (375 to 409) | 400 |
| 40 projects, light | 250 | 378 | 392 (378 to 392) | 400 |

One of the three windows with 40 projects in the dark passed the limit by 9 MB, for a moment. Light and dark take the
same: the difference seen before was between one window and the next. Before the cuts below the peak was 461 MB.

- **It does not keep a picture of each nest visited.** What went up from nest to nest was memory already let go and not
  collected: each `save` of a canvas leaves more than a kilobyte, there were 6,690 a second in a nest, and the browser
  waits for about 60 MB before it collects. The ants are now drawn with some 1,000 `save` a second, and the page asks for a
  collection every 3 s (`ui/src/main.tsx`), which takes about 10 ms. Still pictures before and after are the same.
- **The canvas of the land has no size while the person is in a nest**, and the sheets of the worker go as soon as their
  picture is taken.
- **The newest 60 steps of a stage come first**, the others by a click, and V8 has little room for new objects
  (`--js-flags` in `BROWSER`, `ant_farm/__main__.py`, which also gives the page its `gc`).
- **The helper asks for a collection too, after each picture** (2026-12-28, #76): only the page did, and what it paints left the most
  behind. 40 projects, dark, three windows for each, in turns, the same day: peak of 309 to 317 MB with it, 365 to 396 without. On
  another build of that day the land without it had passed the limit, with 413 and 420.
- **Tried and left out:** a collection every 1.5 s, five windows, whose range overlaps with the one above (372 to 400), and a
  smaller first heap for V8, one window for each of two sizes, with no clear gain.

Between two frames, 95% are under 10 to 30 ms, with other work going on in the laptop. From the click to the nest it took
389 to 515 ms, and 606 once.
A minimized window makes its page invisible, which stops the drawing and the questions to Python. That was not measured:
a hidden window does not say that it was minimized.

## 2026-12-27: every task in the nest, and the limit always in sight

- **The list of tasks is read only when it is opened.** The land stays as light with 300 tasks as with none.
- **The limit is asked of the AI's own program, by the app itself while the window is seen.** The owner compares it with the Claude app: a reading
  of a run, 25 minutes old, said 37% where Claude said 39% of the week and 54% of the 5 hours, and the header did not name which one it was. It
  now names both. Every 10 minutes keeps them close without a program that is always there. The other documented way, the status line, would need a
  change in the person's own settings, and only speaks while a session is open. The pages behind the program are not
  documented and need its token: not used. The price: 257 to 263 MB reserved (some 180 in use) for
  about 5 seconds every 10 minutes, outside the window and not in its 400 MB. The drawing keeps its pace meanwhile: 95% of the frames under
  10 to 20 ms, with that program started again and again. It starts in a folder without git, or it would start `git` too.
  Asked on 2026-12-28 whether the app may pass 400 MB for it, the owner answered that tasks may run side by side because
  there is plenty of memory. It was taken as a yes, told to them as such, and written in hard rule 5.
- **While a driver writes how much is used, that program is not opened** (2026-12-28, #147): the memory is needed then, to start tasks.
  The price: a run does not say when the limit renews, so after a renewal that hour can be missing for a while. "Ler agora" brings it.
- **"Fora destes projetos", and not "by you":** the app cannot know who used the rest of the limit.
- **A project where no agent works alone says nothing about the limit.** It is not a missing figure: there is none.
- **Inside a nest too**, in the header. In a narrow window only the number stays, with a clock when it is old.
- **Memory with the list open:** `tests/measure_window.py`, 300 tasks beside a task and its nest, one window for each case. The
  list takes 3 to 17 MB more than the same nest without it. Peak: 346 MB with 3 projects, and **411** with 40, against 342 and
  409 in the table above: with 40 projects the limit of 400 is still passed for a moment.

## 2026-12-27: the window acts, at a click, through the driver

It replaces "read-only over the followed projects". The owner: staying on GitHub to approve and to start will not do. What it may do is
hard rule 2 of `AGENTS.md`. How, and why so:

- **The driver does the work and the merge.** The window opens it with the command of the config, without a shell, and puts in only
  the number of the task. So a page, a title or a comment can choose no program, repository, label or path.
- **The yes is asked by Windows, not by the page.** A page that was fooled can ask for the dialog, but not answer it. It has OK and
  Cancel, and Enter is Cancel. Not Yes and No: a letter alone presses those, and the person may be typing when it opens. The yes is for the commit it names: the head on GitHub is looked at again right before the driver opens.
  **A limit:** between that and the merge the driver goes by its own checks. It may bring the main branch in, and a commit
  pushed in those minutes can go in with it.
- **One run at a time on the computer**, because of its memory. Replaced on 2026-12-28 (#117): as many as `at_once` in the config says, and 1 without it. The others stand in a line that lives in the shared folder, so two windows
  have one. No program of ours stays behind to move it: the line stops while the window is closed.
- **An act is written down before it is sent**, under one lock for all the windows. What nobody can say yet is "not known", is looked for,
  and is never sent again by itself. A comment has a mark in it for that.
- **The driver goes on without the window.** It gets a hidden console, so that what it starts shows none either, and leaves the job of
  Windows the window may be in. Where that job lets nothing leave, it ends with who opened the window.
- **An answer is no approval**, and says so in the comment.
- **A click on a leaf puts its task first, and opens it.** Nothing starts by that: the button is on the card.
- **No button asks twice.** A stop keeps the work, and what waits in the line can be taken out. Only the merge asks, in the dialog of Windows.

## 2026-12-27: one standard between the window and what does the work

`docs/driver.md`, with a version. The window has no case of its own for any project or AI: what one lacks is said by `--check-projects`. A driver
that says no version counts as version 1, because the first one was written before there was a number.

## 2026-12-28: what was delivered in each part comes from the local git

The nest by parts needs, for each merged pull request, its files. GitHub has them, but hundreds of pull requests are many pages, again at each opening.
The clone of the project has all of its history here, answers in a second and needs no network. The price is that it knows a merge only
after somebody fetched it, and the window never does: that would write in the project. What the board already knows was delivered fills that gap.

- **Read again at each opening, and in no file of ours.** It takes a second or two, in the background, and the paths are of the followed projects.
- **The person says the parts, in the config; without that, a rule and never an AI.** A rule gives folders, which is what the project is made of and not
  how the person calls it, but it gives the same ones every day.
- **Only commits count for the part of a task that runs**, not the files being written: to look at those would be in the way of the agent.

## 2026-12-28: pictures of the page on GitHub, by the Edge that is already there

Work on the look waited for the one laptop, one window at a time. `tests/pictures.mjs` opens the built page in the Edge of GitHub's Windows
machine, the same family of engine as WebView2, and takes the pictures beside `checks`, with invented projects in the place of Python.

- **No library.** Playwright and Puppeteer can drive that same Edge, but the script needs some ten questions of the browser's own protocol,
  and Node has the socket for them. Take one of the two when it has to do much more than open, click and take a picture.
- **Nothing is compared.** The owner picks the look, so a picture that changed is no fault, and a set to compare with would have to be
  kept and approved again at each change. What fails is an error in the page or in its worker; the script first makes one of each on purpose, to know that it sees them.
- **With little motion**, so that a picture is of a drawing that stands still.

## 2026-12-28: a nest is the parts of its project, and a task is a leaf

In place of one chamber for each task: with one, the nest was empty when nothing ran, and never said what the project is made of. The
owner saw the other one with invented data first, and said yes to it (#65).

- **The other view is gone.** Two ways to draw the same nest would have to be kept right, and nobody asked for the choice.
- **The names are elements of the page over the canvas**, as before, so that the keys and a screen reader find each part and task. They are
  measured after they are written, and then placed: a sign of a task and the bars come first, a name of a part is cut short before it is left out.
- **What a click asked for is drawn before Python answers.** Up to some 20 seconds pass until the driver gives a sign, and a page that
  stood still looked broken. The page says only who was called. That a task runs is still said by the driver alone.
- **How much is cut goes with what is told, and never ahead of it but for crumbs.** Null draws a whole leaf: nobody knows, so nothing is shown as done.
  The crumbs stop at 0.015 of the leaf: with no limit on the sum of them, a leaf nobody knew about was gone in 16 minutes.
- **"Sem lugar certo" has one size, the largest.** Sized by what is in it, it would be dug again, and its ants put in their places, each time the person
  answers one. As the smallest one it hid five tasks that waited.
- **A nest waits up to 1.5 s for its parts**, and then opens with what the land knows. Without that wait the first one was dug twice. *Changed by #208, below.*

Measured in the whole app, 40 invented projects with seven parts each, one window for each mode, with other work going on in the laptop: peak of 331 MB
in the dark and 338 in the light, 57 to 60 frames a second, 430 and 548 ms from the click to the first nest. With 14 parts and 9 tasks a
frame takes the page 1.8 to 2.1 ms (95% under 4), and none is drawn when the page is told that nobody sees it. That is not a minimized
window: the note above still holds.

## 2026-12-28: a nest shows only what was read

Every time the owner opened a project, all of its tasks stood in one chamber for some seconds, and then went to their own (#208).

- **The parts of every project are read while the person is on the land**, not at the click. It costs what one nest cost before, once for each project: up to 0.9 MB
  kept and some seconds of `git`, one at a time. Measured in the whole window with the real `git` of three real projects: a peak of 320 MB with the three, and 409 with 40
  copies of them, over the 400 allowed. Two things bounded it: `git` reserves only what it uses, and each path is kept once. With both, and a `gh` for each of the 40 in
  the same minute: 351 MB. That is one try of each, for histories of up to some 900 changes.
- **What was found last is kept on this computer**, only the numbers of the tasks and the names of the parts. The size of a part is not in it, so a chamber
  can still grow or shrink once, when git is read.
- **A task whose place is not known yet is not shown**, and the nest says so once, at the top. Any chamber would be a wrong one. When the place is known the task
  is found there, already at work: the way in is played only for what happens while the person looks.
- **Only a nest whose parts nobody knows waits the 1.5 s.** With their names it opens at once.

## 2026-12-28: the lock of a further run stays in version 1 of the standard

`run-<number>.lock` is one exception to the rule that a change an older side would misread takes a new number. It replaces what
`docs/research/2026-12-28-how-many-at-once.md` says of the version.

- **A new number would stop more than it protects.** The window asks nothing of a driver with another number, so a driver that said 2 would lose
  every button, also with one run. And a driver writes the second lock already (#81).
- **The price:** a window from before this change gives no warning. It shows the second run as left behind, and opens its saved state while it runs, which can
  make the driver's own replace fail. The window has no installer and runs from this repository, so the way out is to update it.
- **The next such change takes a new number**, as `docs/driver.md` says.

## 2026-12-28: a next step of a research becomes an issue with a click

The owner chose that next steps are suggested as tasks to accept (#39). It adds one write to "the window acts, at a click", above, and to hard rule 2
of `AGENTS.md`: one issue, in the `repo` of the config.

- **The page sends no words, only the name of the research and a mark of the step.** Python reads the step again from the main branch, and files what is
  there. So a page that was fooled can file only what a research of the project already says. One letter changed, and it is refused.
- **Filed once.** The act is written down before it is sent, as the others. The issue has the mark in a comment that GitHub does not show, and before
  each try all the issues are read for it, the closed ones too: the search of GitHub learns of a new one only later. A mark counts only in an issue by
  somebody who may write there, or a stranger could keep a step from being filed. It costs a call for each 100 issues, only at a click.
- **It does not start.** It gets the label `new` of the config, if there is one, and never `ready`, also when the config calls both the same.
- **What the window still may not:** write words of its own or of an AI in an issue, file more than one with a click, change or close one, or file
  without a click.
- **The last 100 steps that were filed are remembered on this computer.** An older one shows its button again, and a click finds its task and files nothing.

## 2026-12-28: an icon on the desktop, and one window for each config opened from it

`--make-icon` writes a shortcut to `pythonw.exe` of the environment that runs it (#198). No installer, and nothing to keep running.

- **PowerShell writes the shortcut**, with an object that Windows has. The price: it knows only the letters of the language of the computer, and refuses a folder with others.
- **With no terminal, an error at the start is a message box** in Portuguese, and is kept with the other failures of the app. By a command it is
  printed. A config that is missing or broken stops only the window of the icon: by a command it opens as before, and the page says it too.
- **WebView2 is looked for before the window is made**, in the registry, where Microsoft says to. Without it pywebview would take the old engine of Internet
  Explorer, which knows neither the private address nor the lock on the page.
- **A second double click rings the first window**, through an event of Windows named after the config, and ends. It exists from before the window is
  on screen, so an impatient second click finds it too, and Windows takes it away with the process. A command still opens another window, because an
  agent may need its own, and a replay is not the window that a double click brings.
- **The picture is the carrier of the nest without its leaf**, on a tile of the ground of the dark mode, so that it is read over any taskbar.
  `tests/draw_icon.mjs` draws it with the code of the page, each size at that size.

## 2026-12-28: the nest is painted once, by the helper

The owner chose the painted nest with depth (#65, #151) over the flat cut.

- **Ground, walls, roots and gardens are pictures.** The helper paints them when a nest is dug, and the page only lays them. What moves is drawn over
  them, and only where it moved. Painting them again at each frame is out of reach without a graphics card.
- **Twice, the first time with half the points in each direction.** The drawer opens on the first one, and the sharp one takes its place. Painted once
  and sharp, a click waited more than a second for anything to be seen.
- **One chamber from near is a second pair of pictures**, painted when somebody goes there and let go when they come back. Until it is there the page
  draws the first pair larger.
- **No picture has more than 2.1 million points**, whatever the window: a large one would pass the limit of memory.
- **Fewer carriers for each task as more tasks run**, from four to one, and all ants larger. So a tunnel is never a crowd, and a walk can be followed.
- **Real 3D (WebGL) stays out.** The same chamber took 385 to 405 MB and gave 15 to 17 frames a second without a graphics card, with 8 ants (#146).

## 2026-12-28: the nest as a tree is a version to look at, and not in the app

The owner chose the look from pictures (#248), and it goes into the app after they saw it move. `NestView.tree` turns it on, and only `ui/scene.html` does.

- **No picture from elsewhere and no library.** Forest, layers, stones and roots are drawn by the helper, into the two pictures it already makes. So there
  is no licence to keep and no file added; the crumbs of the soil are one tile of 256 points, made once.
- **The doors come from the window alone, and the chambers get smaller in steps.** There are 5, 9 or 22 places, one of them kept for what belongs nowhere, on three
  branches at the glass; those farther back come with the last step. A chamber that gets smaller stays at its own door, which `tests/places.test.ts` holds for
  1 to 20 parts. From 22 parts on all get smaller until they fit, and nobody holds that the later ones stay.
- **Three windows were worked out ahead, and any other is the nearest of them drawn out.** Their seeds were looked for, for the largest chambers that fit: to look
  while somebody waits would take too long. The price: a change in those sums asks for new seeds.
- **Not kept between two openings:** parts take their places in the order they come, so a new one in the middle of that order moves the ones after it the next time.
- **Layers only darken the soil.** A paler one brought the plate of a name from 4.52 down to 3.90 over the soil. Now, worked out from the colors
  and not from a picture, the least contrast of a plate with what is under it, on the seven soils: 4.52 in the dark and 3.72 in the light, both as before; over
  the forest 6.92 and 8.12. The words on their plate keep 13.61 and 13.83.
- **The forest is as light as two limits let it be:** on the mean of its colors darker than a chamber with its lamp in the darkest soil, and its floor at least 3 to 1
  with the color of every AI, the red of a local one being the darkest (3.13 in the dark, 3.03 in the light). At 0.65 and 0.8 times the light of its
  colors it read as black on screen; 1.25 and 1.35 were asked for, and the first limit stops at 1.07 in the dark and 1.33 in the light.
- **It costs what the nest of today costs.** `tests/measure_scene.py` on 2026-12-28, with two agents working beside it, the tree and then the nest of today.
  Peak in the dark 414 and 411 MB, in the light 398 and 427 MB. Frames a second with some 30 ants 31 and 37 in the dark, 38 and 33 in the light; with some 8 ants
  63 and 84, 72 and 73. The two are within what one measurement differs from the next. Three of the four peaks are over the 400 MB of hard rule 5, in the second
  nest that is opened, and both looks have it: issue 265.

## 2026-12-31: the fronts take the place of the list of the day inside a project

The owner chose it among three live drawings (#230): beside the nest, and the open one lights the chambers it touches. On the land the list of the day stays.

- **It costs no more memory than the list it replaces.** `tests/measure_window.py`, 40 projects with six fronts each, three windows for each case, taken one
  after the other. Peak before: 331, 368 and 391 MB. Peak now: 329, 331 and 377 MB. Back on the land, reserved: 269 to 291 MB before, 265 to 269 MB now.
- **The first measurement found a fault that the tests had not:** 422 to 426 MB, for the fronts of each nest stayed on the page after it was left. The picture
  `fronts-gone-with-their-nest` fails if that comes back.
