# dev

What exists only in dev mode. Today: `DevBar.tsx`, the mark of the mode and the replay.

- Dev mode is off at every start. Ctrl+Alt+D or the button in the header enters and leaves
  it; `--replay` starts in it.
- Nothing here is loaded before that. `ui/src/screens/Desk.tsx` loads this folder with
  `lazy`; a normal import from anywhere else breaks the promise without a sign. After a
  build, `DevBar` must be a file of its own in `ui/dist/assets`.
- Leaving stops what was started. A replay is always marked on screen as one.

Check: enter, start a replay, leave, and see that nothing of it stays.
