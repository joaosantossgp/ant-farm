# structure

To look at, not in the app (issue 44): three ways to see how a project is built, in one window, to choose one. `python tests/look_at_structure.py`
opens it. What is chosen goes to `ui/src/screens` and Python; the other two go away, with `ui/structure.html`, this folder and what is said below.

- `tree.ts`: from the list of git to parts, folders and files, with their words. Pure and tested, like `heap.ts`, which lays files as grains.
- `inside.ts`: the way in through the chamber, drawn by the helper of the scene. `map.ts`: the fields from above. `zoom.ts`: how both go closer.
- `views.tsx`: the three ways and the nest beside them. `Reader.tsx`: one file, only to read. `parts.tsx`: the search, the way back, the tip.

## What breaks silently

- **Nothing is dropped:** what does not fit is gathered in one more folder, that opens like any other. `rowsOf` and `foldersOf` keep
  where somebody works out of it.
- **`d3-voronoi-treemap`** (BSD-3-Clause, only a dev dependency while this is a look) fails now and then on a start it does not like: `fieldsOf` tries another.
- **It added to the scene:** `onEnter`, `where` and `ring` in `ui/src/scene/partsNest.ts`, `ready` and `deep` in `ui/src/scene/helper.worker.ts`,
  more sides to a very large chamber in `ui/src/scene/nestGround.ts`, `HEATS` in `ui/src/scene/soils.ts`, and the sign `grew` in
  `ui/src/scene/signs.ts` and `ui/src/components/Icon.tsx`. What is not chosen takes its part of these with it.

## Check

`node tests/structure.test.ts`, then the window: both projects, both modes, and each way with a file open.
