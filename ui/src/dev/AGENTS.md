# dev

What exists only in dev mode. Today: `DevBar.tsx`, the mark of the mode and the replay of a past run.

- Dev mode is off at every start. Ctrl+Alt+D enters and leaves it; `--replay` starts in it.
- Nothing here is loaded before that. `ui/src/screens/Home.tsx` loads this folder with
  `lazy`; a normal import from anywhere else breaks the promise without a sign. After a
  build, `DevBar` must be a file of its own in `ui/dist/assets`.
- Leaving stops what was started. A replay is always marked on screen as one, and so must be
  any state that is simulated. Simulated answers enter at `callBridge` in `ui/src/lib/bridge.ts`.
- A button that calls Python shows the error it gets: `act` in `DevBar.tsx` is the example.

Check: enter, start a replay in the nest of a project with past runs, leave, and see that nothing of it stays.
