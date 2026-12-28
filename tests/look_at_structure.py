"""Opens a window with three ways to see how a project is built, to choose one (issue 44): python tests/look_at_structure.py [--answer FILE]

Not one of the checks, and nothing of the app. The folders and files are the ones of this repository, read from git once and kept
beside the built page (`--again` reads them again); the second project, of 5,000 files, and every running task are invented.
What is chosen goes to `structure-answer.local.json`, in the root. No network is used."""
from __future__ import annotations

import argparse
import json
import os
import random
import re
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

HOME = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(HOME), str(HOME / "tests")]
from ant_farm import __main__ as app  # noqa: E402
from look_at_parts import build  # noqa: E402

BUILT = HOME / "ui/node_modules/.structure"
BRANCH = "main"
WEEK, DAY = 7 * 86400, 86400
MACHINE = re.compile(r"(package-lock\.json|\.woff2|\.png|\.ico)$")  # no person writes these: they do not count as size
CODE = re.compile(r"\.(py|m?js|tsx?|css|html)$")
GREW = 400  # lines
# The parts of this project, as an agent would propose them: names of what is seen, and the longest path wins.
PARTS = [
    ("Desenho", "O terreno, os morros e o formigueiro por dentro", ["ui/src/scene"]),
    ("Telas", "O que a pessoa lê e onde ela clica", ["ui/src/screens", "ui/src/components", "ui/src/lib", "ui/src/dev", "ui/src", "ui/public", "ui/index.html"]),
    ("Leitura", "Lê os registros e o GitHub, e entrega tudo à tela", ["ant_farm"]),
    ("Testes", "Confere se cada parte faz o que promete", ["tests"]),
    ("Documentos", "O que foi decidido, e como se trabalha aqui", ["docs", "README.md", "AGENTS.md"]),
    ("Ajustes", "O que liga e confere o projeto", [".github", ".githooks", "ui", ".gitignore", ".gitattributes", "config.example.json", "requirements.txt"]),
]
TASKS = [
    {"id": 1, "title": "Nomes que não se cobrem", "work": "carrier", "ai": "Claude", "paths": ["ui/src/scene/nestTags.ts", "ui/src/scene/nest.ts"]},
    {"id": 2, "title": "Somar o limite da semana", "work": "gardener", "ai": "Codex", "paths": ["ant_farm/usage.py"]},
]


def git(*words: str, asked: bytes | None = None) -> bytes:
    return subprocess.run(["git", *words], cwd=HOME, input=asked, capture_output=True, check=True, creationflags=subprocess.CREATE_NO_WINDOW).stdout


def about(name: str, text: str) -> str | None:
    """The first sentence a person wrote for people in this file; None when nobody did."""
    if name.endswith(".md"):
        found = re.search(r"^(?![#\s|<>-]).+(?:\n(?![\s#|-]).+)*", text, re.M)
    elif name.endswith(".py"):
        found = re.match(r'(?:#!.*\n)?\s*"""([^"]+)', text)
    else:
        found = re.search(r"^/\*\*?\s*((?:.|\n)+?)\*/", text, re.M) or re.match(r"(?:#!.*\n|<!doctype.*\n)?\s*(?:<!--|//|#)\s*((?:.|\n)+?)(?:-->|\n(?!\s*(?://|#)))", text)
    if not found:
        return None
    words = re.sub(r"\s+(?:\*|//|#)?\s*", " ", found[found.lastindex or 0]).replace("`", "").replace("**", "").strip("* ")
    return re.split(r"(?<=[.])\s", words)[0].rstrip(".:")[:200] or None


def real() -> dict:
    """What git holds on the main branch: what it ignores is never here."""
    now, last, week = time.time(), {}, {}
    for block in git("log", BRANCH, "--format=%x01%ct", "--name-only").decode("utf-8").split("\x01")[1:]:
        when, *paths = [line for line in block.splitlines() if line]
        for path in paths:
            last.setdefault(path, int(when))
            week[path] = week.get(path, 0) + (now - int(when) < WEEK)
    rows = [line.split(None, 3)[2:] for line in git("ls-tree", "-r", "-l", BRANCH).decode("utf-8").splitlines()]
    files, lines, every, at = [], {}, git("cat-file", "--batch", asked="".join(f"{blob}\n" for blob, _ in rows).encode()), 0
    for _, rest in rows:
        size, path = rest.split("\t", 1)
        start = every.index(b"\n", at) + 1
        at = start + int(size) + 1
        text = None if MACHINE.search(path) else every[start:at - 1].decode("utf-8", "replace")
        told = None if text is None else about(path, text)
        files.append([path, int(size), None if text is None else text.count("\n"), int((now - last.get(path, now)) / DAY), week.get(path, 0), told])
        folder, _, name = path.rpartition("/")
        if name == "AGENTS.md" or (name == "README.md" and folder not in lines):
            lines[folder] = told
    return {"name": "Ant Farm", "invented": False, "parts": [dict(zip(("name", "about", "paths"), part)) for part in PARTS], "lines": lines, "files": files, "tasks": TASKS, "grew": GREW, "read": datetime.now().isoformat(timespec="minutes")}


def invented(count: int = 5000) -> dict:
    """A shop that does not exist, large enough to show whether each way holds."""
    chance = random.Random(7)
    names = [("Loja", "As páginas que o cliente vê", 9), ("Pagamentos", "Cobra, devolve e confere", 6), ("Estoque", "O que há em cada depósito", 7), ("Entregas", "Rotas, prazos e avisos", 5), ("Cadastro", "Clientes, lojas e contas", 4),
             ("Relatórios", "Números do mês para a direção", 5), ("Avisos", None, 2), ("Busca", "Acha produtos pelo nome", 2), ("Testes", "Confere se cada parte faz o que promete", 8), ("Ajuda", None, 1)]
    nouns = "pedido cliente preco lista filtro resumo botao aviso data grafico tabela mapa nota conta loja frete estoque busca menu foto cupom prazo rota caixa troca".split()
    says = ["Mostra o que foi pedido", "Guarda o que mudou", "Soma os valores do dia", "Desenha a tabela", "Confere o que chegou", "Junta os dados das lojas"]
    files, lines, parts, whole = [], {}, [], sum(weight for *_, weight in names)
    for name, line, weight in names:
        root = name.lower().replace("ó", "o")
        parts.append({"name": name, "about": line, "paths": [root]})
        folders = [root]
        for _ in range(int(weight * 9)):
            up = chance.choice(folders[-24:])
            if up.count("/") > 3:
                continue
            new = f"{up}/{chance.choice(nouns)}s"
            if new not in folders:
                folders.append(new)
                if chance.random() < 0.6:
                    lines[new] = f"{chance.choice(says)} de {new.rsplit('/')[-1]}"
        ages = {folder: chance.choice([0, 2, 9, 30, 80, 200, 400]) for folder in folders}
        for i in range(round(count * weight / whole)):
            folder = folders[-1] if name == "Testes" and i < 620 else chance.choice(folders)  # one folder with far too many files
            age, size = max(0, int(ages[folder] * chance.uniform(0.6, 1.6)) + chance.choice([0, 0, 1])), max(4, int(chance.lognormvariate(4.2, 0.9)))
            files.append([f"{folder}/{chance.choice(nouns)}-{chance.choice(nouns)}-{i}.{chance.choice(['ts', 'ts', 'tsx', 'py', 'md', 'css'])}", size * 34, size, age, 0 if age > 6 else chance.choice([1, 1, 2, 4, 9]), chance.choice([None, *says])])
    at = lambda part, i: [f[0] for f in files if f[0].startswith(part)][i]  # noqa: E731
    tasks = [("Cupom no carrinho", "carrier", "Claude", [at("loja", 40), at("loja", 41)]), ("Frete por distância", "scout", "Gemini", [at("entregas", 12)]), ("Conferir devoluções", "soldier", "Codex", [at("pagamentos", 77)])]
    return {"name": "Loja de bairro", "invented": True, "parts": parts, "lines": lines, "files": files, "grew": GREW, "read": datetime.now().isoformat(timespec="minutes"),
            "tasks": [{"id": i + 1, "title": title, "work": work, "ai": ai, "paths": paths} for i, (title, work, ai, paths) in enumerate(tasks)]}


class Api:
    def __init__(self, answer: Path) -> None:
        self._answer, self._kept = answer, BUILT / "trees.json"
        if "--again" in sys.argv or not self._kept.is_file():
            self._kept.write_text(json.dumps({"real": real(), "invented": invented()}, ensure_ascii=False), encoding="utf-8")
        self._trees = json.loads(self._kept.read_text(encoding="utf-8"))
        self._paths = {file[0] for file in self._trees["real"]["files"]}

    def tree(self, which: str) -> dict:
        return self._trees[which]

    def text(self, path: str) -> str | None:
        """The text of a file as git holds it. None: it is not one of this project, or it is not text."""
        if path not in self._paths or MACHINE.search(path):
            return None
        return git("show", f"{BRANCH}:{path}").decode("utf-8", "replace")

    def save(self, answer: dict) -> None:
        self._answer.write_text(json.dumps(answer | {"at": datetime.now().isoformat(timespec="seconds")}, ensure_ascii=False, indent=1), encoding="utf-8")


def main(**more) -> None:
    """`more`: of the window, for who looks at it with a script."""
    # Read before anything opens: a wrong option, or --help, must not put a window on the screen.
    parser = argparse.ArgumentParser(description="Open the three ways to see how a project is built, to choose one.")
    parser.add_argument("--answer", type=Path, default=HOME / "structure-answer.local.json", help="where the choice is written")
    parser.add_argument("--again", action="store_true", help="read the project from git again")
    answer = parser.parse_args().answer
    import webview

    app.PAGE = build("structure.html", BUILT)
    os.environ["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = app.BROWSER
    app.ADDRESS = f"https://{app.HOST}/structure.html"
    then = more.pop("then", None)
    window = webview.create_window("Ant Farm: como o projeto é feito", **{"url": app.ADDRESS, "js_api": Api(answer), "width": 1380, "height": 805, "maximized": not then, "background_color": "#1f1711"} | more)
    window.events.before_show += app.guard
    webview.start(then, window if then else None)


if __name__ == "__main__":
    main()
