# screens

The one screen, `Desk.tsx`, in two layouts that the person is choosing between.

- `Desk.tsx`: reads the board again and again, the header, the two layouts, the keys.
- `sections.tsx`: the sections of the list, in order of priority, shared by both layouts.
- `Detail.tsx`: what a chosen task shows; `Steps.tsx`: its run, stage by stage.
- `Desk.prototype.ts`: the question, the layouts and the recommendation. The tabs in the
  header read it and go away with the choice.

## What breaks silently

- **Order of answers:** a slow answer for the task chosen before must not land on the new
  one. `useBoard` numbers its reads.
- **Weight:** `Steps.tsx` and the dev bar are loaded on demand. A normal `import` of either
  puts it back in every start.
- **`Steps.tsx` is the only file that uses assistant-ui.** Its read-only thread fails
  without the `tools` and `dataRenderers` scopes around it, even when they are empty.
- **Unknown values:** each field that can be null has its own words here. A new one needs
  them too.

## Check

Look at both layouts with a run (replay one), with nothing running, and with GitHub
failing: `--config failing.local.json`, a copy of the config with a repository that does not
exist, is enough. The name must end in `.local.json`, or git would publish it. Wording and
look: `docs/design.md`.
