# depth

One chamber with depth, a stretch of tunnel and the mouth with a leaf, **to look at and not in the app** (issue 65):
`python tests/look_at_depth.py`, page `ui/depth.html`. As today, (A) painted, and (B) in 3D. When one is chosen the other goes.

- `cave.ts`: the place as one sheet to walk on, the eye and the light. `body.ts`: an ant as balls and rods. `swarm.ts`: how ants
  behave, tested by `tests/depth.test.ts`. The two versions share all of it. No drawing, no page.
- `paint.ts`, in a worker of its own, `paint.worker.ts`: what is painted once. The worker ends when it has painted, and its memory goes with it.
- `painted.ts` with `draw.ts`: version A, the pen. `solid.ts`: version B, WebGL 2 without a package. `stage.ts`: what both show
  beside the ants. `demo.ts`: the page.

## What breaks silently

- **The light is written twice:** `light` in `cave.ts` and `LIGHT` in `solid.ts` are one sum, and so are `seen` and `EYE`.
- **The light comes from the upper left**, `SUN`, the side of `LIGHT` in `ui/src/scene/ground.ts` of the land.
- **A foot on the ground stays where it is**, in the world. A body that is moved without `walk` leaves its feet behind.
- **In A all that is behind the glass moves together** when the view moves. Move the ants by their own depth and they slide on the painted floor.
