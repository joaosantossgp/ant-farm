# Ant Farm

A light Windows window to follow autonomous coding agents: what waits for you, what
runs now and in which stage, what comes next, what was delivered, and how much of the
plan limit is used. It reads the records a driver leaves on disk and the project's
GitHub. It changes nothing in either.

## Set up

Windows with the WebView2 runtime, Python 3.11, Node 22.18 or newer, and `gh` logged in.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm --prefix ui ci
npm --prefix ui run build
Copy-Item config.example.json config.local.json
git config core.hooksPath .githooks
git config user.email ID+LOGIN@users.noreply.github.com
```

`core.hooksPath` turns on the rules of the repository before each commit, and the look for private names and
personal addresses before each push, in every worktree whose branch has the folder `.githooks`. The address of
the last line is the one GitHub gives you to hide yours (github.com/settings/emails). Every check runs on GitHub, for each pull request.

Fill in two files that git ignores:

- `config.local.json`: [docs/data-sources.md](docs/data-sources.md) says what each key is. `--config FILE`
  opens the window with another one; end its name in `.local.json`, so git ignores it too.
- `denylist.local.txt`: one private name or path per line, only in the main checkout: every worktree reads
  that one. The tests look for them in everything git could publish, and fail when there is a config and
  no such list.

## Run

```powershell
.\.venv\Scripts\python.exe -m ant_farm
.\.venv\Scripts\python.exe -m ant_farm --replay 12 --speed 20
```

The second one replays the past run of issue 12, marked as a replay on screen. Inside
the window, Ctrl+Alt+D enters and leaves dev mode, where a replay can be started too.

Rules for changing the code: [AGENTS.md](AGENTS.md).

## Use by others

The code is here to be read. It has no licence for now, so all rights are reserved: ask before you do more
than GitHub's terms let anyone do, which is to view it and fork it there. The letter and the icons are of others, with their own licences in `ui/public/fonts/LICENSES.md`.
