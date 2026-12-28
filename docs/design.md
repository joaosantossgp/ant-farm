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

## Everywhere

- **Order is priority.** Waits for the person, failed, running, next, delivered.
- **Color is for state**, with a sign and a word beside it. Weight and a weaker line do the rest.
- **Say it plainly:** short words, sentence case, no icon that needs a guess. When a value
  is worked out, the line under it says how.
- **No promise:** time left is a range with its basis, never one hour.
- **What is not known is said**, with the age of what is shown in its place. One exception: an AI that the driver never names is left
  out, because the same words on every card say nothing.
- **What the agent says comes before what it does.** The newest sentence is the largest, a thought is lighter, in italics and with its sign, and
  the commands between two of them are one folded line that still shows a refusal.
- **Nothing that does nothing:** no disabled button for a feature to come.
- **From 900 px up**, the page never scrolls; the list, the panels and the steps scroll by
  themselves.
- **Keyboard:** every row is a button, the focus shows, Esc closes and gives it back.
- **A replay is never taken for a live run:** a full-width strip says what it is.
