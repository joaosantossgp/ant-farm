# components

Parts that know nothing of the screen: buttons, tags, cards, the list, the settings, the search. They take values
and give events; none calls Python. Their words are in Portuguese.

- The root of a part has the class `part` (`ui/src/index.css`): color, letter, focus ring.
- `Sheet.tsx` is the one frame of what a click opens. Where it is, what is under it and where the keyboard goes back to are told by `useSheets`, in the same file. `SmallMap`
  is a frame: the drawing in it, and the ants of `WhoIsWho`, come from outside.
- `Modal.tsx` covers the window and keeps its keys to itself: only the search. `useFocusBack.ts` keeps the keyboard in a part whose
  button went away. What a project says, and its order, is in `ui/src/lib/projects.ts`, never here.
- A value of the look comes from `ui/src/tokens.css` by its name, never written here.
- `Failure.tsx` catches a part that breaks while drawing. Without it the window goes blank.
- `Icon.tsx` holds only the icons in use.

Check: `npm --prefix ui run build`, then the window with 0, 1, 12 and 40 projects, in both modes, with the largest
letter at 1366 x 720, and walk it with the keys alone.
