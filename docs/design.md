# Design rules in use

For the prototype the look follows another app of the same owner: dark, dense, quiet. The
app will get its own colors, fonts and logo later. Until then every value lives in
`ui/src/tokens.css`, so that change is one file.

- **Order is priority:** needs you, running, next, delivered, plan limit.
- **Color is for state.** Orange marks what is active or chosen, green, yellow and red a
  state. A state always has a sign and a word beside its color.
- **Four sizes of text.** Weight and grey do the rest.
- **Say it plainly:** short words, sentence case, no icon that needs a guess. When a value
  is worked out, the line under it says how.
- **No promise:** time left is a range with its basis, never one hour.
- **What is not known is said**, with the age of what is shown in its place.
- **Nothing that does nothing:** no disabled button for a feature to come.
- **From 560 px up**, the page never scrolls sideways; the list and the steps scroll by
  themselves.
- **Keyboard:** every row is a button, the focus shows, Esc closes and gives it back.
- **A replay is never taken for a live run:** a full-width strip says what it is.
