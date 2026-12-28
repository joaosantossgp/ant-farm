# scene

The land with its hills, the nest from the side, and the cut between them. Plain values go in, a few events come
out. Nothing here calls Python, uses React or knows a real project.

- `types.ts`: what goes in and what comes out. `scene.ts`: `Scene`, the only class the page makes.
- Where things go, pure and tested: `places.ts` (projects), `nestPlaces.ts` (chambers and tunnels).
- The land: `land.ts`, with `camera.ts`, `crowd.ts` (trails and ants), `landWords.ts` (names, lines, boxes of
  the cards) and `arrows.ts` (who needs the person and is out of sight).
- The nest: `nest.ts`, with `nestTags.ts` (places of the tags). The way in and out: `cut.ts`.
- For the owner to choose (#68), the land in four ways, by `look.land`: `earth.ts` (the earth of the nest from above, and with
  `look.lights` its light, shadows and grain), `mouths.ts` (what moves there) and `hills.ts` (the land from the side). Without
  `look.land` it is today's. Those not chosen go away, with both settings.
- The map in the corner: `map.ts`. It makes the picture of the whole land, that `land.ts` keeps, small.
- Painted in one helper, a worker: `helper.ts` asks, `helper.worker.ts` answers with `ground.ts`, `nestGround.ts`
  and `contours.ts`.
- Ants: `antSide.ts`, `antAbove.ts`, `walk.ts` (how they walk), `whoIsWho.ts` (the page of the four bodies).
- Colors: `soils.ts` has every one of them, soils and ants included. `plates.ts` and `signs.ts` keep names and signs as small pictures.
- `loop.ts`: the only clock. `math.ts`: small sums. `demo.ts`: the page with invented projects.

## For the page

`new Scene(box, { land, nest })`, then `show(plots, look, inside)` on every change. `scene.nest.show` digs a nest
ahead, so call it when the pointer stays on a project; call it with the same project before `enter`. `box.dataset.at`
says `land`, `cut`, `opening` or `nest`. `land.onNear` and `nest.onTags` give one empty box for each card and tag; put
the component in it. `scene.map(canvas)` draws all of the land on a canvas of the page, and `scene.map(null)` stops it:
the map sets the size of the canvas, a click on it calls `land.onEnter`, and the arrows and Enter are for it while it
is there. A button of the page keeps Enter, and an open list keeps the arrows, when the key
starts there. `land.pick` lights a project from a list and `land.zoom` is for the buttons. The scene moves the boxes and never writes in them. Esc and the letters belong to the page.

- **Six leaves at most:** the queue at the entrance of a nest shows the first six tasks. The page says how many there are.
- While a clicked nest is being dug, `land.onPick` tells of no other project, and the page must not call `nest.show` for
  another either: a new order takes the place of the one before.
- `onFail` also tells of a canvas that was lost and did not come back.

## What breaks silently

- **Few projects are another land:** up to six sit in two rows, and seen whole their cards are open. With the seventh,
  all but the first three stars walk once to the seats of a land that can grow. `Camera.whole` is the one answer to
  "all of it": the start, `land.whole()`, the way out of a nest and the map use it. It reckons with room for the
  card of the page, not its tallest (`Camera.card`, set in `land.ts`): change it when `ui/src/components/ProjectCard.tsx` grows.
- **The ground ends where the camera can no longer stop:** `Camera.reach` says how far that is, and `widen` in `ground.ts` takes
  the ground there. Let the camera go farther and `reach` must know, or the window shows a bare band with a straight edge.
- **Places are kept:** one more project or chamber moves none of the others. A change in the sums of
  `places.ts` or in the order of the random numbers moves every project of the owner.
- **Random numbers have an order.** The drawing was compared point by point with the one the owner approved. A call
  of `chance` added in the middle changes every blade of grass, stone and chamber after it.
- **A canvas made to be read back smooths its edges in another way.** `sheet(…, true)` only where it was.
- **The clock stops by itself** (`Pace` 0). Who changes something outside a frame must call `loop.wake()`.
- **Little motion** is `look.motion`. The scene does not ask Windows about it; the page decides.
- **Pictures of the helper are closed by hand.** One that is not holds some 8 MB until the page closes.
- **No style in the HTML:** the policy of the page allows only `el.style` from code, and the worker as a file of its own.
- **The signs** in `signs.ts` repeat a few of the icons of the page, because a canvas cannot show those.

## Check

`node tests/places.test.ts` for the places, `node tests/scene.test.ts` for the camera, the ground and the helper. To look: `npm --prefix ui run dev`, then `/scene.html`, with
`?projects=40&tasks=6&mode=light&motion=little&letter=16&spacing=normal&land=hills&lights=relief,cast`; `demo` in its console holds the scene.
Look from afar, near, inside, in both modes. After a change in what is painted or kept, run `tests/measure_scene.py`:
it measures memory and time in the window of the app, which it keeps hidden.
