# Decisions

Newest last. A replaced one stays, marked.

## 2026-12-27: a WebView2 window opened by pywebview

React needs a browser engine, and the one Windows already has is shared and light. The
host in Python reads the records directly. No engine is shipped with the app.

## 2026-12-27: three browser flags, and no more

`--disable-gpu`, `--in-process-gpu` and `--renderer-process-limit=1`. They take about 140 MB
off what the window reserves (table below). Turning off SmartScreen and extensions saved
nothing that could be measured, so both stay as Windows has them. Microsoft may change what
a flag does: measure again after an update of the engine.

Measured on an 8 GB laptop with 0.7 to 1.5 GB free, dev mode off, all processes together, in MB.
Two runs each. Windows takes idle memory back when it is short, so the peak is the fair
figure for "in use"; "reserved" does not move with it.

| | Peak in use, first 20 s and one task opened | Peak reserved |
|---|---|---|
| These three flags | 97 and 124 | 173 and 177 |
| No flags | 145 and 148 | 314 and 396 |

## 2026-12-27: the page comes from a private address, not from a file or a server

pywebview 6.2.1 opens the Python methods to any page the window shows, and lets a page
opened from a file read every other file. So:

- WebView2 maps the built folder to an address that exists only inside the window. No port
  opens, and a local file cannot be read from the page.
- Any navigation and any new window is cancelled. A link to GitHub opens in the person's
  browser, through a Python method that takes no other address.
- The policy in `ui/index.html` allows only what the build made: no other host, no inline
  script, no `eval`, no connection. assistant-ui and dev mode need no exception. Starting
  Vite in dev mode one day will: give the exception to that mode only.

## 2026-12-27: ready parts instead of our own

Buttons, fields, banners and the side panel came from another app of the same owner, cut to
what this one uses. The step list is assistant-ui 0.16.0, at an exact version and in one
file (`ui/src/screens/Steps.tsx`): it follows the end of a run while the end is in sight,
and is where a real conversation will go. It is loaded with the first task that is opened.

## 2026-12-27: public code, private records

The code is meant to be public. What is about a followed project (its records, scripts,
names) stays in that project, and the app reads it in place through a config that git
ignores. A test looks for private names in every file that could be published.

## 2026-12-27: records are read in place, and never held

No copy, no database, no watcher: the time and size of each file say whether to read it
again. Files are opened so that the driver can still delete them. The saved state of the
issue that runs is left alone, because a reader makes its replacement fail on Windows.

## 2026-12-27: dev mode lives inside the app

One build, one window. Dev mode is off at every start, is entered by a shortcut or a button,
and its code is loaded only then. The other way, a second build, would drift from the app
in use.

## 2026-12-27: time left is a range from past tasks

The spread is wide, so one number would be a promise nobody can keep. Only past tasks that
took longer than the one that runs count, and waiting for checks is inside them.

## Open

- Which layout stays, A or B. When it is chosen, the tabs, `ui/src/screens/Desk.prototype.ts`
  and the other layout go away.
