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
- **From afar and from near.** All of the nest is seen at once. A click on a chamber or its name, or the wheel over it, goes near, with what the part has at the
  left; the same click, Esc or the wheel goes back. In a window without room for both, only what the part has opens.
- **A chamber is a part of the project**, there also when nothing runs, with its name. Its size is how big the part is. The garden in
  it is what was delivered: each task let in is a grain, counted one by one up to 24, and after that the garden grows. A click on the name
  shows who is there and what was let in: the figure is of pull requests, the rows are tasks, and a line says when the list is not all of them.
- **A task is a leaf.** It lies outside in its order. Ants cut it and carry it in, it is worked in its chamber, and let in it is a grain.
- **The place says the kind**, as in a real leafcutter nest, so the four are told apart without reading a name:

  | Kind | Its place | What it does there |
  |---|---|---|
  | Scout, researches | The ground, at the leaf | Looks it over, feelers to it |
  | Carrier, builds | The whole way from the leaf to the chamber | Cuts a piece, brings it in, goes for the next one |
  | Gardener, tests | The chamber | Bent over the pieces, slow, long stops |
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
- **What is not known is said:** "?" beside the grain when nobody counted what was let in, and "Sem lugar certo" for a task whose part nobody
  knows, in a chamber with a broken line. Its place is kept from the start, so that nobody moves when it is needed, and it is as large as the largest
  part: what waits for the person is often there. A task that nobody knows how much is built keeps its leaf whole, and its carriers go there and
  back with nothing.
- **Who carries keeps its wall, and who comes the other way steps over to the opposite one**, as they do in nature.
- **They walk as leafcutters do:** a foot on the ground stays there while the body goes on, three are always down, and more under a leaf. Who
  carries is slower. Those who meet stop and touch feelers, and one alone sometimes stops to clean its own.
- **The smallest ant lives in a chamber** whose deliveries are counted: it tends the garden, and now and then carries waste to the deep. It is nobody's task,
  has the color of no AI, and says nothing of what runs.
- **With little motion** each one stands in its place, a carrier in the tunnel with its piece.

## Everywhere

- **Order is priority.** Waits for the person, failed, running, next, delivered.
- **The day is one list, always at the left** (`ui/src/screens/Day.tsx`): what waits for the person, what failed or runs and what is next, what came in today, and the field
  for an idea. It is there on the land, for all projects, and in a nest, for that one, with one line for what waits in the others. A line opens what there is of it. Each section
  has its words for nothing, for what nobody could read, for what is still being read and for what is from before.
- **Something new goes in a place that exists, or takes the place of something.** The places are the land, the nest, the list of the day, the sheet at the right, the
  header, the search, the map and the "Mesa". Before a new panel or button: which of them is its home, and what leaves.
- **What a click opens comes in one sheet at the right** (`ui/src/components/Sheet.tsx`): a task and its request, the queue, the limit, a part of the nest, all the tasks, the
  researches, "Gestão", the projects, who is who and the settings. One at a time, always 30 letters wide, and as tall as what it holds, up to the window. Its head is one line:
  what it is, a few quiet words, and how to close it. What was opened from inside it keeps the one before under it, and Esc or the arrow goes back there; × closes all.
  Only the search and the dialog of Windows open outside it.
- **What is seldom opened is under one button, "Mais"**, and nowhere else in the header but there: all the tasks, the researches, "Gestão", the projects, who is who and the
  settings. The header has where the person is, the limit, the search, "Mais" and the map. No place is more than two clicks away.
- **In a nest, what waits for the person opens the sheet by itself** once, without taking the keyboard. After the person opens or closes something there, only a click does.
- **Color is for state**, with a sign and a word beside it. Weight and a weaker line do the rest.
- **Say it plainly:** short words, sentence case, no icon that needs a guess. When a value
  is worked out, the line under it says how.
- **No promise:** time left is a range with its basis, never one hour.
- **What is not known is said**, with the age of what is shown in its place.
- **What the agent says comes before what it does.** The newest sentence is the largest, a thought is lighter, in italics and with its sign, and
  the commands between two of them are one folded line that still shows a refusal.
- **Nothing that does nothing:** no disabled button for a feature to come.
- **A request to the person has the same parts in the same places:** the kind, the title, the picture, what it is, why it came, what changes, what
  happens with no choice, and the choices. One click answers. Only the title asks: an example is stated, and a picture says "Só uma foto".
  A part that nobody wrote is said by its name in one box, with "Pedir para explicar melhor", never an empty field.
- **A request does not scroll at 1366x720**, in the three sizes of letter: first the picture gets smaller, then the lines are cut, whole under the pointer.
- **From 900 px up**, the page never scrolls; the list, the sheet and the steps scroll by
  themselves.
- **Keyboard:** every row is a button, the focus shows, Esc goes back one step and gives it to what opened it. D goes to the first line of the list of the day, and the arrows walk it. L opens "Projetos".
- **Where a nest and its sheet leave under 28 letters (440 px at least) beside the list**, only its counts show, at the foot, and a click or D opens it over the nest. It depends on the window and on the letter,
  never on what is open, or the chambers would jump. At 1366 px that is so only with the largest letter.
- **A replay is never taken for a live run:** a full-width strip says what it is.
