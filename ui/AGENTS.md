# ui

The page of the window: React, Tailwind and Vite, built into `ui/dist`, which git ignores.

- `index.html` holds the content policy. A new kind of resource fails there first, and
  the window shows nothing of it: its developer tools are off.
- `public/look.js` puts the look the person chose on the page before the first paint.
- `src/main.tsx` starts the page; `src/tokens.css` holds every color, font, size and
  radius; `src/index.css` holds the few rules a class cannot say.
- Then by job: `ui/src/screens/AGENTS.md`, `ui/src/components/AGENTS.md`,
  `ui/src/lib/AGENTS.md`, `ui/src/dev/AGENTS.md` and `ui/src/scene/AGENTS.md`, the drawing.
- `scene.html` shows that drawing alone, with invented projects; the build leaves it out.

## What breaks silently

- **Address:** Python maps the built folder to a private address and opens only its
  `index.html`. Paths stay relative, and a link or a redirect goes nowhere.
- **`ui/src/tokens.css` is read by Python** for the first color of the window
  (`--color-ground`, as a hex value).
- **A new dependency** costs memory in every window. Say why in `docs/decisions.md`.

## Check

The pictures that GitHub takes of each pull request, at 1366 x 720 and in the smallest window, in both modes; the states of
`tests/stand_in.mjs`, such as no project or a failed reading, only in the smallest, but for the sheet of the limit. What they do not show, and how to see it: `docs/workflow.md`, A change.
What the parts say, how they sort and their contrast: `tests/kit.test.mjs`. What goes from Python to the drawing:
`tests/window.test.mjs`.
