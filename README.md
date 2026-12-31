# Ant Farm

Ant Farm lets one person deliver much more with autonomous agents. It makes it easy to manage projects, to
create agents, and to hand them the making and the running of the work, and it shows what is happening and
what was delivered.

Every new feature must pass one question: does it let more be delivered with less of the person's time, and
can the person see it in the app, in the management of the project?

What there is today: a light Windows window. The land shows every project, the nest of one shows its tasks, and
the card of a task says where it stands, with buttons that start, stop or answer it, put it first or let it in.
All the tasks of a project open from its nest; the plan limit, a search and the settings open from the land or a
nest. The work is done by a driver, which the window opens at your click. It comes from elsewhere, and
[docs/driver.md](docs/driver.md) says what it and a project must give. Creating agents or projects from the
window is not built yet.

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
personal addresses before each push, in every worktree whose branch has the folder `.githooks`. In the last
line put your own ID and LOGIN: it is the address GitHub gives you to hide yours (github.com/settings/emails). Every check runs on GitHub, for each pull request.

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
.\.venv\Scripts\python.exe -m ant_farm --check-projects
```

The second one replays the past run of issue 12, marked as a replay on screen. Inside
the window, Ctrl+Alt+D enters and leaves dev mode, where a replay can be started too.
The last one opens no window: it says what each project of the config lacks.
`.\.venv\Scripts\python.exe -m ant_farm --make-icon` puts an icon on the desktop that opens the window with no terminal.

Rules for changing the code: [AGENTS.md](AGENTS.md).

## Use by others

The code is here to be read. It has no licence for now, so all rights are reserved: ask before you do more
than GitHub's terms let anyone do, which is to view it and fork it there. The letter and the icons are of others,
with their own licences in `ui/public/fonts/LICENSES.md`.
