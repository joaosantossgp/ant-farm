# components

Parts that know nothing of the screen: buttons, fields, banners, the side panel, a row of
a task. They take values and give events; none calls Python.

- **Two families until the new screen is in.** The new look, in Portuguese: `OutlineButton`, `Tag`, `Segments`,
  `ProjectCard`, `ProjectList` (with `Hill`), `SmallMap`, `Settings`, `Search`, `WhoIsWho`. The others are of the
  screen of today, in English, and go away with it. Do not mix them.
- The root of a part of the new look has the class `part` (`ui/src/index.css`): color, letter, focus ring.
- `ProjectList` and `Settings` place themselves in the holder around them, which must be `relative`. `SmallMap`
  is a frame: the drawing in it, and the ants of `WhoIsWho`, come from outside.
- `Modal.tsx` covers the window and keeps its keys to itself. `useFocusBack.ts` does it for a panel that covers a
  part of it. What a project says, and its order, is in `ui/src/lib/projects.ts`, never here.
- Most of the others came ready from another app of the same owner. Change them here freely.
- A value of the look comes from `ui/src/tokens.css` by its variable, never written here.
- `SidePanel.tsx` closes with Esc and gives the focus back to the row. Its `BESIDE` is the
  class of the row that holds the list and the panel.
- `Failure.tsx` catches a part that breaks while drawing. Without it the window goes blank.
- `Icon.tsx` holds only the icons in use.

Check: `npm --prefix ui run build`, then dev mode, "Parts of the new look": every part in every state, with 0 to 40
projects. Look in both modes, with the largest letter at 1366 x 720, and walk it with the keys alone.
