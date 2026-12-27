# components

Parts that know nothing of the screen: buttons, fields, banners, the side panel, a row of
a task. They take values and give events; none calls Python.

- Most came ready from another app of the same owner. Change them here freely.
- A value of the look comes from `ui/src/tokens.css` by its variable, never written here.
- `SidePanel.tsx` closes with Esc and gives the focus back to the row. Its `BESIDE` is the
  class of the row that holds the list and the panel.
- `Failure.tsx` catches a part that breaks while drawing. Without it the window goes blank.
- `Icon.tsx` holds only the icons in use.

Check: `npm --prefix ui run build`, then walk the window with Tab, Enter and Esc.
