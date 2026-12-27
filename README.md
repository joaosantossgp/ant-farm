# Ant Farm

A light Windows window to follow autonomous coding agents: what waits for you, what
runs now and in which stage, what comes next, what was delivered, and how much of the
plan limit is used. It reads the records a driver leaves on disk and the project's
GitHub. It changes nothing in either.

## Set up

Windows with the WebView2 runtime, Python 3.11, Node 20.11 or newer, and `gh` logged in.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm --prefix ui ci
npm --prefix ui run build
Copy-Item config.example.json config.local.json
```

Then fill in `config.local.json`, which git ignores: [docs/data-sources.md](docs/data-sources.md)
says what each key is.

## Run

```powershell
.\.venv\Scripts\python.exe -m ant_farm
.\.venv\Scripts\python.exe -m ant_farm --replay 12 --speed 20
```

The second one replays the past run of issue 12, marked as a replay on screen. Inside
the window, Ctrl+Alt+D enters and leaves dev mode, where a replay can be started too.

Rules for changing the code: [AGENTS.md](AGENTS.md).
