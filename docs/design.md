# Design rules in use

The look was picked by the owner in rounds, by clicking live alternatives: an ant nest in the
soil, seen from above and from inside, with the words on dark (or light) plates over it. Every
value lives in `ui/src/tokens.css`, but the colors of the drawing, which are in `ui/src/scene/soils.ts`.
What the owner chose and turned down, one line each: `docs/choices.md`.

## The new look

- **The page speaks Portuguese**, in short words. Code and documents are in English.
- **Three colors, each with one meaning:** amber runs or is chosen, red orange waits for the person,
  pale red failed or cannot be read. Each comes with a sign, so color is never alone. The rest is one line
  color, weaker or stronger.
- **Words never lie on the soil.** A part brings its own ground, and the focus ring a gap of it, so
  they read the same on every soil and at every depth. `tests/kit.test.mjs` holds 4.5 for words
  and 3 for signs and edges, in both modes.
- **Sizes follow the letter the person chose** (12.8, 14.5 or 17.6 px), and spaces what they asked for (`--air`: tight, normal
  or wide). A new
  size is in `rem`. Nothing to click is under 24 px.
- **The order is who needs what:** waits for the person, failed, runs, the rest. What cannot be read counts
  as failed: it must not seem calm.
- **A number that is about says so** ("cerca de 8% do limite"), and what was not read has words
  ("não lido", "não medido"), never a zero.
- **What does not fit is cut** with three dots, and is whole under the pointer.
- **What a click does has one lit button**, and the rest are links. What became of it is one line over the buttons, red only when the person has to
  know that it did not happen.
- **Little motion** stops the ants and every transition. Only the choice in the settings asks for it; what
  Windows says about animations is not looked at.

## A nest: the parts of the project, and leaves

- **One looks into it through a glass:** chambers and tunnels go back from the cut, with walls, roots, stones and a garden like a sponge. Day comes
  in by the mouth and is soon gone; a chamber where somebody works has a lamp, and its light says what goes on there. The lines stay fine.
- **From afar and from near.** All of the nest is seen at once. A click on a chamber, or the wheel over it, goes near, beside the sheet at the
  right with what the part has; the same click, Esc or the wheel goes back. In a window without room for both, only what the part has opens.
- **A chamber is a part of the project**, there also when nothing runs, with its name. Its size is how big the part is. The garden in
  it is what was delivered: each task let in is a grain, counted one by one up to 24, and after that the garden grows. A click on the chamber
  shows who is there and what was let in: the figure is of pull requests, the rows are tasks, and a line says when the list is not all of them.
  A click on its name opens "Estrutura" at that part, with its folders and files; "Sem lugar certo" has none, and its name does what the chamber does.
- **A task is a leaf.** It lies outside in its order. Ants cut it and carry it in, it is worked in its chamber, and let in it is a grain.
- **The place says the kind**, as in a real leafcutter nest, so the four are told apart without reading a name:

  | Kind | Its place | What it does there |
  |---|---|---|
  | Scout, researches | The ground, at the leaf | Looks it over, feelers to it |
  | Carrier, builds | The whole way from the leaf to the chamber | Cuts a piece, brings it in, goes for the next one |
  | Gardener, tests | The chamber | Bent over the pieces, which get smaller; slow, long stops |
  | Soldier, reviews | The door of the chamber | Stands and looks out, now and then looks back |

- **Nothing appears or disappears in sight, in a chamber least of all.** The ants of an AI come up the main tunnel from under the
  window and go back there. What leaves the leaf is what comes to the chamber. The pieces of a task that stops are carried out again.
- **From the click on, somebody is there:** the lookout that lives at the mouth goes to the leaf at once, before the driver gives a sign.
  A task that is refused, or waits for its turn or for the limit, stays a leaf, and its card says why.
- **A nest that opens is already at work**, each one in its place. So is one whose window changed its size. What was let in meanwhile is a grain.
- **Two tasks in one part** have a pile and ants each, in the green of their leaf. The green only helps: the name is under the
  chamber, and pointing at a leaf, a pile, an ant or a name lights all four.
- **Who waits and what failed** are a mark over the pile of that task, and the chamber has the light. The soldier that calls comes by the tunnel.
  However many wait in one chamber, one mark and one soldier on each side of it are enough: the names under it say how many.
- **A name covers nothing.** Where the names of the tasks have no room there is the first one and "mais 4", and then only their signs. Where one
  of them waits for the person, they have their place before the names of the parts; these are cut short before one is left out.
- **What is not known is said:** "?" beside the grain when nobody counted what was let in, and "Sem lugar certo" for a task that was read and has no part anybody
  knows, in a chamber with a broken line. Its place is kept from the start, so that nobody moves when it is needed, and it is as large as the largest
  part: what waits for the person is often there. A task that nobody knows how much is built keeps its leaf whole, and its carriers go there and
  back with nothing.
- **What is still being read is not drawn as anything:** a chamber has no number and no "?", a task without a known place is not there, and "Lendo as partes" is said once,
  at the top.
- **Who carries keeps its wall, and who comes the other way steps over to the opposite one**, as they do in nature.
- **They walk as leafcutters do:** a foot on the ground stays there while the body goes on, three are always down, and more under a leaf. Who
  carries is slower. Those who meet stop and touch feelers, and one alone sometimes stops to clean its own.
- **The smallest ant lives in a chamber** whose deliveries are counted: it tends the garden, and now and then carries waste to the deep. It is nobody's task,
  has the color of no AI, and says nothing of what runs.
- **With little motion** each one stands in its place, a carrier in the tunnel with its piece.

## As in nature

A rule of the owner, 2026-12-28 (hard rule 8 of the root `AGENTS.md`): the ants always behave as ants really do, and live in the place where they
really live, the way it really is. Some things may be stylised, as the sizes are, so that they can be seen, but in general the scene follows what
is real. The ant is the leafcutter, *Atta*. All the sources were read on 2026-12-28, those marked (a) only in the abstract.

| Drawn | What *Atta* does | Source | Stylised on purpose |
|---|---|---|---|
| Main tunnel with side tunnels; chambers on a short neck, round above and flat below | The same in *A. capiguara*: a main tunnel, others from its sides, most chambers on a small neck, oval with a flat base | [Forti 2017](https://www.mdpi.com/2075-4450/8/2/39) | Cut open; one mouth and a dozen chambers near the surface. Three nests of *A. laevigata* had 1,149 to 7,864 chambers, down to 7 m ([Moreira 2004](https://repositorio.unesp.br/items/2669331c-516e-45a0-961b-163c7e5cdc58/full) (a)). The mound of loose soil with its 15 to 74 holes ([*A. sexdens*](https://www.scielo.br/j/bjb/a/sBLs3xPWVxtYj5vwJZD6Kxj/)) is only on the land, as a hill |
| Light in a chamber | None: it is dark in there | | All of it: the light says what goes on |
| Trails on the land, none into the ground of a neighbor | Cleared trails, which also mark a ground that is defended against other colonies | [Kost 2005](https://repub.eur.nl/pub/10808/CK-TAK-Acr-JTropEcol-051019.pdf) | Short, and with a few ants |
| Leaves on the ground by the mouth | Leaves are cut on the plant. Cut pieces do lie in heaps, outside and in the nest | [Garrett 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4736916/) | The whole leaf by the mouth: it is the queue |
| Carrier: cuts a piece, brings it in upright over its back | Ants of middle size (head some 2.2 mm) cut and carry. The piece is held upright and leans back | [Valadares 2016](https://scielo.br/j/rbent/a/Xp8XFTt765kNhWrhtDYyPtz/?lang=en), [Moll 2013](https://pmc.ncbi.nlm.nih.gov/articles/PMC3534694) | The size of ant and piece |
| Three feet always down, more under a leaf, and slower | Two tripods in turn, never under three feet down, and more of them the longer the piece; long pieces make them slower | Moll 2013 | |
| Who comes empty gives way to who carries | *A. colombica*: who goes out gives way to who carries, and who comes back empty does not overtake it | [Strömbom 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6198993) | A wall for each way. On a wide trail who carries keeps to the middle |
| Who meet stop and touch feelers | Each meeting costs a short delay, and seems to tell something of the food | [*A. laevigata*, 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4685442) | How long, and how seldom |
| One cleans its feelers | Pulled through a comb on the foreleg. Seen in *Camponotus*; not looked up for *Atta* | [Cambridge 2015](https://www.cam.ac.uk/research/news/close-up-film-shows-for-the-first-time-how-ants-use-combs-and-brushes-to-keep-their-antennae-clean) | |
| Gardener: cuts the pieces smaller and puts them on the garden | They lick, cut and pierce the pieces, down to 0.04 cm² and less, and fit them into the garden. Pieces, not a pulp | Garrett 2016 | One ant for all of it, and it takes the whole heap at once |
| The garden, like a sponge, pale | A wall of small pieces of leaf that small ants plant with tufts of fungus | Garrett 2016 | Each task is one round grain |
| The smallest on the garden; waste goes to the deep | The smallest (head some 1 mm) work inside, on the pieces and the fungus. Waste goes to chambers of its own; in *Acromyrmex* gardeners take it there too | Valadares 2016, [Arenas 2017](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0171388) | Larger than it is beside the others, or nobody would see it. The chamber of waste is under the window |
| Soldier: the largest | Head over 3 mm; mostly defends the nest, and also cuts fallen fruit | Valadares 2016, [Evison 2007](https://doi.org/10.1111/j.1365-2311.2007.00877.x) (a) | In the nest a little smaller than it is, to pass in the tunnel |
| Scout at the leaf, a lookout at the mouth | Some go ahead, find food and bring others | [*A. sexdens*, scouts](https://repositorio.unesp.br/items/a8ed5e7d-7ca3-47d0-b36b-94e928e49d1e/full) (a) | A slimmer body: no source gives them one of their own |

**Only in the nest as a tree** (#248), a version to look at that the app does not show yet:

| Drawn | What *Atta* does | Source | Stylised on purpose |
|---|---|---|---|
| One main tunnel, long branches at both sides and depths, several chambers along each, on a short neck that comes in near the floor | The same in *A. capiguara*, full grown: lateral branches with several chambers each, on a short neck near its base, spread to the sides | [Forti 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5492053) | Sizes, how few chambers there are, the same dome in each, and that a branch may stand for a group of parts. Whether chambers lie over a branch too was not looked up |
| The mouth as a small mound of loose soil | They bring the soil up and leave it round the holes | The row of the main tunnel, above | One small mound for all of it |

**No source supports these**, and they stay only because they say something of the work, until the owner decides:

- A soldier that stands at the door of a chamber, and one that calls beside a heap. Soldiers were described at the defence of the nest, not at a chamber.
- The pieces of a stopped task go back out and the leaf is whole again. What does not suit the fungus is carried off, but to the waste (Arenas 2017).
- The color of an ant says the AI: in one nest they would be alike.
- Only in the tree, and no source was looked for yet: the smallest ant goes up the wall and under the dome. How often is stylised.
- Only in the tree, and no source was looked for yet: forest over the nest, a strip always at dusk, which the owner chose from pictures. *A. capiguara*, whose
  tunnels these are, is known as a grass cutter of open land; other *Atta* live in forest.

## Everywhere

- **Order is priority.** Waits for the person, failed, running, next, delivered.
- **The day is one list, always at the left** (`ui/src/screens/Day.tsx`): what waits for the person, what failed or runs and what is next, what came in today, and the field
  for an idea. It is there on the land, for all projects, and in a nest, for that one, with one line for what waits in the others. A line opens what there is of it. Each section
  has its words for nothing, for what nobody could read, for what is still being read and for what is from before.
- **In a nest whose project has fronts, they take the place of that list** (`ui/src/screens/Fronts.tsx`), and the land keeps it. Each says with no click its name, what the person
  gets, how many tasks came in, a bar with one block for each task (whole: came in; colored: runs, waits or failed; empty: to come), what waits for the person, what runs, and whether
  it is stuck and why. They stay in the order of GitHub, so none jumps. What waits, failed or runs in no front, how much waits in the other projects, what came in
  today, the queue and the field for an idea are at the foot, where "Sem frente" counts what waits for the person, for only two lines show. Where the fronts scroll, a line under them counts the ones out of sight that wait for the person. While GitHub
  was not read the list of the day stays, and says over it that the fronts were not read.
- **The front that is open lights the nest:** the names of the chambers its open tasks touch have a lit edge and the others go pale, also while a task of it is open over it. When nobody
  knows its places none goes pale, and the sheet says so. A chamber where two fronts or more have somebody who runs, waits or stopped says "2 frentes".
- **A front is never called ready:** with nothing open it says "Nada aberto. Falta alguma coisa?", for work that nobody wrote down may be missing.
- **Something new goes in a place that exists, or takes the place of something.** The places are the land, the nest, the list of the day, the sheet at the right, the
  header, the search, the map and the "Mesa". Before a new panel or button: which of them is its home, and what leaves.
- **What a click opens comes in one sheet at the right** (`ui/src/components/Sheet.tsx`): a task and its request, a front, the queue, the limit, a part of the nest, all the tasks, the
  researches, "Gestão", the projects, who is who and the settings. One at a time, always 30 letters wide, and as tall as what it holds, up to the window. Its head is one line:
  what it is, a few quiet words, and how to close it. What was opened from inside it keeps the one before under it, and Esc or the arrow goes back there; × closes all.
  Only the search, "Estrutura" and the dialog of Windows open outside it. "Estrutura" (`ui/src/screens/Structure.tsx`) covers the window, as a file is read
  there beside the list, and closing it goes back to the same place.
- **What is seldom opened is under one button, "Mais"**, and nowhere else in the header but there: all the tasks, the researches, "Gestão", the projects, who is who and the
  settings. The header has where the person is, the limit, the search, "Mais" and the map. No place is more than two clicks away.
- **In a nest, what waits for the person opens the sheet by itself** once, without taking the keyboard. After the person opens or closes something there, only a click does.
- **Color is for state**, with a sign and a word beside it. Weight and a weaker line do the rest.
- **Say it plainly:** short words, sentence case, no icon that needs a guess. When a value
  is worked out, the line under it says how.
- **No promise:** time left is a range with its basis, never one hour.
- **What is not known is said**, with the age of what is shown in its place.
- **What the agent says comes before what it does.** The newest sentence is the largest, a thought is lighter, in italics and with its sign, and
  the commands between two of them are one folded line that still shows a refusal. One that failed has a line of its own, "Falhou", which opens to
  what it answered and to the command that came next.
- **Nothing that does nothing:** no disabled button for a feature to come.
- **A request to the person has the same parts in the same places:** the kind, the title, the picture, what it is, why it came, what changes, what
  happens with no choice, and the choices. One click answers. Only the title asks: an example is stated, and a picture says "Só uma foto".
  A part that nobody wrote is said by its name in one box, with "Pedir para explicar melhor", never an empty field.
- **Before the yes, the proof:** under the picture, each part that changed with a thin bar for how much, one line for the checks and one for the review.
  The button comes last. The files, each check and each point of the review are under "Detalhes". Failed, still running and noted by nobody never look the same.
- **A request does not scroll at 1366x720**, in the three sizes of letter: first the picture gets smaller, then the lines are cut, whole under the pointer.
- **From 900 px up**, the page never scrolls; the list, the sheet and the steps scroll by
  themselves.
- **Keyboard:** every row is a button, the focus shows, Esc goes back one step and gives it to what opened it. D goes to the first line of the list of the day, and the arrows walk it. L opens "Projetos".
- **Where a nest and its sheet leave under 28 letters (440 px at least) beside the list**, only its counts show, at the foot, and a click or D opens it over the nest. It depends on the window and on the letter,
  never on what is open, or the chambers would jump. At 1366 px that is so only with the largest letter.
- **A replay is never taken for a live run:** a full-width strip says what it is.
