# dev

What exists only in dev mode. Today: `DevBar.tsx`, the mark of the mode and the replay, and `Parts.tsx`, every
part of the new look over the seven soils, with the invented projects of `ui/src/lib/land.example.json`.

- Dev mode is off at every start. Ctrl+Alt+D or the button in the header enters and leaves
  it; `--replay` starts in it.
- Nothing here is loaded before that. `ui/src/screens/Desk.tsx` loads this folder with
  `lazy`; a normal import from anywhere else breaks the promise without a sign. After a
  build, `DevBar` must be a file of its own in `ui/dist/assets`.
- `DevBar.tsx` imports `Parts.tsx` in the normal way: a `lazy` one would be a file the check of the weight counts.
- Leaving stops what was started. A replay is always marked on screen as one, and so must be
  any state that is simulated. Simulated answers enter at `callBridge` in `ui/src/lib/bridge.ts`.
- A button that calls Python shows the error it gets: `act` in `DevBar.tsx` is the example.

Check: enter, start a replay, leave, and see that nothing of it stays.
