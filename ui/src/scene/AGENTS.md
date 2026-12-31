# scene

The land with its hills, the nest from the side, and the cut between them. Plain values go in, a few events come
out. Nothing here calls Python, uses React or knows a real project.

- `types.ts`: what goes in and what comes out. `scene.ts`: `Scene`, the only class the page makes.
- Where things go, pure and tested: `places.ts` (projects), `nestPlaces.ts` (chambers and tunnels), `nestTags.ts` (names of parts and tasks).
- The land: `land.ts`, with `camera.ts`, `crowd.ts` (trails and ants), `landWords.ts` (names, lines, boxes of
  the cards) and `arrows.ts` (who needs the person and is out of sight).
- The nest: a chamber is a part of the project, and a task is a leaf. `cave.ts` is its inside in depth: one sheet to walk on along each way,
  the eye and the light. `road.ts` makes those sheets, and the picture and the ants use the same ones, so a foot stands on what is painted.
  `colony.ts` is the life of the leaves (who takes one, brings it in, works it and lays its grain) and `walk.ts` how an ant walks and minds
  the others; both without a page. `nest.ts` draws what lives over the pictures of the helper, only where something changes, and `garden.ts`
  has the leaves, pieces, gardens and grains. The way in and out: `cut.ts`.
- The nest as a tree (#248), a version to look at that the app leaves off (`nest.tree`): `nestTree.ts` has its places, and `matter.ts` the forest over it, the
  layers, stones and roots of its soil, and the haze over what is far. All else is shared with the other nest, so a change there is looked at in both.
- The map in the corner: `map.ts`. It makes the picture of the whole land, that `land.ts` keeps, small.
- Painted in one helper, a worker: `helper.ts` asks, `helper.worker.ts` answers with `ground.ts` and
  `nestPicture.ts`, which is the soil at the glass (`nestGround.ts`) and what one sees behind it (`nestCave.ts`). `contours.ts` has the lines.
- Ants: `body.ts` (balls and rods in space, with its pose) drawn by `draw.ts`; `antAbove.ts` on the land; `whoIsWho.ts` is the page of the four
  bodies.
- Colors: `soils.ts` has every one of them, soils and ants included. `plates.ts` and `signs.ts` keep names and signs as small pictures.
- `loop.ts`: the only clock. `math.ts`: small sums. `demo.ts`: the page with invented projects.

## For the page

`new Scene(box, { land, nest })`, then `show(plots, look, nest)` on every change. `scene.nest.show` digs a nest
ahead, so call it when the pointer stays on a project; call it with the same project before `enter`. `box.dataset.at`
says `land`, `cut`, `opening` or `nest`. `land.onNear` and `nest.onTags` give one empty box for each card, name of a part, group of
tasks and leaf outside; put the component in it, and then call `nest.fit()`, which gives each its place from the size it has. It measures the tasks
of a chamber in three forms, by a class of their box: all of them, `few` (the first one and an element `more` of the page, which counts the others) and
`alone` (their signs). `scene.map(canvas)` draws all of the land on a canvas of the page, and `scene.map(null)` stops it:
the map sets the size of the canvas, a click on it calls `land.onEnter`, and the arrows and Enter are for it while it
is there. A button of the page keeps Enter, and an open list keeps the arrows, when the key
starts there. `land.pick` lights a project from a list and `land.zoom` is for the buttons. The scene moves the boxes and never writes in them. Esc and the letters belong to the page.

- **From near:** `nest.near(part, right)` goes to the chamber of a part, between the bars that `nest.margin` tells and what covers `right` points at the
  right meanwhile, and `nest.near()` back to all of it. Nothing is dug again for it. The wheel only says `onPart` and `onLeave`; the page decides.
- **A new behaviour or place** is one that real leafcutters have, with its source in "As in nature" of `docs/design.md` (hard rule 8).
- **Eight leaves of the queue at most** lie outside a nest, and fewer in a small window. The page says how many there are.
- **What changes is played only for who looks:** the same project, open, in the same window. Otherwise all of it stands as it is now, and a task
  that is let in is only one more grain. So call `nest.show` at each change, the first sign of a click too.
- While a clicked nest is being dug, `land.onPick` tells of no other project, and the page must not call `nest.show` for
  another either: a new order takes the place of the one before.
- `onFail` also tells of a canvas that was lost and did not come back.
- Each time the helper breaks, also when it is tried again, the window gets an `error` event, as for an error that nobody caught.

## What breaks silently

- **Few projects are another land:** up to six sit in two rows, and seen whole their cards are open. With the seventh,
  all but the first three stars walk once to the seats of a land that can grow. `Camera.whole` is the one answer to
  "all of it": the start, `land.whole()`, the way out of a nest and the map use it. It reckons with room for the
  card of the page, not its tallest (`Camera.card`, set in `land.ts`): change it when `ui/src/components/ProjectCard.tsx` grows.
- **The ground ends where the camera can no longer stop:** `Camera.reach` says how far that is, and `widen` in `ground.ts` takes
  the ground there. Let the camera go farther and `reach` must know, or the window shows a bare band with a straight edge.
- **Nobody comes or goes in sight, and no piece is made or lost.** Who has no more to do goes home by the tunnel, and what was brought in goes
  back out before a leaf is whole again. A new state of a task needs its way there and back in `colony.ts`, and a case in its tests. The one exception
  is what was only being read (`reading` of `Inside`): it was there all the time, so it is found at work.
- **Places are kept:** one more project or chamber moves none of the others. A change in the sums of
  `places.ts` or in the order of the random numbers moves every project of the owner.
- **Random numbers have an order.** The drawing was compared point by point with the one the owner approved. A call
  of `chance` added in the middle changes every blade of grass, stone and chamber after it.
- **A canvas made to be read back smooths its edges in another way.** `sheet(…, true)` only where it was.
- **A foot on the ground stays where it is,** and the body goes on over it. Move an ant only by `d` and `v` of its way, and let `walk.ts` move the
  feet; on another way, find the same place (`Sheet.find`) and leave the feet alone.
- **The clock stops by itself** (`Pace` 0). Who changes something outside a frame must call `loop.wake()`.
- **Little motion** is `look.motion`. The scene does not ask Windows about it; the page decides.
- **A nest is painted twice:** first with half of the points, to be there soon, then with all. `Nest` draws the one it has, larger or smaller, until the
  other comes, so whatever is drawn over them goes by `#eye`, never by the size of a picture.
- **Pictures of the helper are closed by hand.** One that is not holds some 8 MB until the page closes.
- **No style in the HTML:** the policy of the page allows only `el.style` from code, and the worker as a file of its own.
- **The signs** in `signs.ts` repeat a few of the icons of the page, because a canvas cannot show those.

## Check

`node tests/places.test.ts` for the places, `node tests/scene.test.ts` for the camera, the ground, the helper and the life of the leaves. To look: `npm --prefix ui run dev`, then `/scene.html`, with
`?projects=40&parts=7&tasks=6&mode=light&motion=little&letter=16&spacing=normal`; `demo` in its console holds the scene. The tree: `&nest=tree`, with `parts` up to 20,
and `&kin=1` to see parts that belong together on one branch. A click on a chamber goes near it, and back.
Look from afar, near, inside, in both modes. After a change in what is painted or kept, run `tests/measure_scene.py`:
it measures memory and time in the window of the app, which it keeps hidden.
