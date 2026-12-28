# Design rules in use

The look was picked by the owner in rounds, by clicking live alternatives: an ant nest in the
soil, seen from above and from inside, with the words on dark (or light) plates over it. Every
value lives in `ui/src/tokens.css`, but the colors of the drawing, which are in `ui/src/scene/soils.ts`.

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

## Who works where, inside a nest

- **The place says the kind**, as in a real leafcutter nest, so the four are told apart without reading a name:

  | Kind | Its place | What it does there |
  |---|---|---|
  | Carrier, builds | The whole way from the ground to the chamber | Brings a leaf in, cuts it up, goes for the next one |
  | Gardener, tests | The chamber | Bent over the garden, slow, long stops |
  | Soldier, reviews | The side tunnel, at the door of the chamber | Stands and looks out, now and then looks back |
  | Scout, researches | The ground beside the mouth | Stops often, feelers to the ground |

- **A change of stage is walked.** The old one goes out, the new one comes in, both by the tunnel, and where they meet they
  stop, feelers together. They come from behind the brow of the hill and go back there: nobody appears or disappears in
  sight, and the next leaf is taken there too. The words change at once; the ants take 10 to 40 seconds, by the length of the way.
- **One comes and one goes at most.** What changes meanwhile waits, and only the last of it is played.
- **A nest that opens is already at work**, each one in its place. So is one whose window changed its size.
- **The worker is never taken for one who passes:** it is larger as far as the tunnel is wide, and out of its chamber
  it has an amber light of its own. Pointing at it, or at the chamber, rings the chamber and shows the same task.
- **Who carries keeps its wall, and who comes the other way steps over to the opposite one**, as they do in nature.
- **The call for the person** is lit at once; the soldier that calls comes to it by the tunnel like the others.
- **With little motion** each one stands in its place, the carrier in the tunnel with its leaf.

## Proposed: the chambers are the parts of the project

Not in the app. `python tests/look_at_parts.py` shows it with an invented project, and issue 65 waits for the choice of the person.

- **A chamber is a part of the project**, there also when nothing runs. Its size is how big the part is. The garden in
  it is what was delivered: each task let in is a grain, counted one by one up to 24, and after that the garden grows.
- **A task is a leaf.** It lies outside in its order. Ants cut it and carry it in, it is worked in its chamber, and let in it is a grain.
- **Nothing appears or disappears in sight, in a chamber least of all.** The ants of an AI come up the main tunnel from under the
  window and go back there. What leaves the leaf is what comes to the chamber. A task that is refused stays a leaf, and the
  pieces of one that stops are carried out again.
- **From the click on, somebody is there:** the lookout that lives at the mouth goes to the leaf at once, before the driver gives a sign.
- **Two tasks in one part** have a pile and ants each, in the green of their leaf. The green only helps: the name is under the
  chamber, and pointing at a leaf, a pile, an ant or a name lights all four.
- **Waits and failed** are a mark over the pile of that task, and the chamber has the light.
- **A part nobody knows** is "Sem lugar certo", never a guess. It is dug when it is needed, in a place kept for it.

## Proposed: a nest with depth

Not in the app. `python tests/look_at_depth.py` shows one chamber as today, with depth that is painted, and in 3D; issue 65 waits for the choice.

- **It is an ant farm cut at the glass:** the soil in front, and behind it a floor, a back wall and a ceiling, all of which can be walked on.
- **The light comes from the upper left**, as over the land, and is soon gone underground. Then the chamber that works is the lamp, and it falls on what is near.
- **Ants have one set of rules.** Who carries takes the floor and keeps its way; who comes back empty takes the wall and gives way; those
  who meet stop and touch feelers. The smallest live on the garden, and few carry the waste out. They stop, hesitate and clean themselves.
- **The task still comes first:** the edge of the chamber, its light, the name and the sign over the pile are brighter than any ant.
- **With little movement** all of it stands still.
- **What 3D costs, measured on 2026-12-28 in a window of 1366 by 768.** The app opens without the graphics card, to save memory. Like that
  3D is drawn by the processor: 12 to 15 frames a second and six or seven cores. With the card it is smooth, but the window alone goes from
  270 to 460 MB, over the limit of the app before anything is drawn. Painted depth takes 270 to 300 MB, 60 frames a second with 8 ants and 36 to 56 with 30.

## Everywhere

- **Order is priority.** Waits for the person, failed, running, next, delivered.
- **Color is for state**, with a sign and a word beside it. Weight and a weaker line do the rest.
- **Say it plainly:** short words, sentence case, no icon that needs a guess. When a value
  is worked out, the line under it says how.
- **No promise:** time left is a range with its basis, never one hour.
- **What is not known is said**, with the age of what is shown in its place.
- **Nothing that does nothing:** no disabled button for a feature to come.
- **From 900 px up**, the page never scrolls; the list, the panels and the steps scroll by
  themselves.
- **Keyboard:** every row is a button, the focus shows, Esc closes and gives it back.
- **A replay is never taken for a live run:** a full-width strip says what it is.
