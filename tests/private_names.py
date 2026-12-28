"""Looks for private names in what git could publish. They are listed in `denylist.local.txt` of the main checkout, the only list."""
from __future__ import annotations

import codecs
import re
import subprocess
from pathlib import Path


def git(root: Path, *args: str, given: str = "") -> bytes:
    return subprocess.run(["git", "-C", str(root), "-c", "core.quotepath=off", *args], check=True, capture_output=True,
                          input=given.encode()).stdout


def decode(data: bytes, errors: str) -> str:
    marked = data.startswith((codecs.BOM_UTF16_LE, codecs.BOM_UTF16_BE))
    return data.decode("utf-16" if marked else "utf-8-sig", errors)


def readable(data: bytes) -> str:
    """The text of a file. A binary one has none, and the hashes of the lock file hold short terms by chance."""
    text = decode(data, "replace")
    return "" if "\0" in text else re.sub(r'"integrity": "[^"]*"', "", text)


def read_terms(root: Path) -> list[str] | None:
    """The lines of the list. None when there is no list and no project is followed."""
    main = Path(git(root, "rev-parse", "--path-format=absolute", "--git-common-dir").decode().strip()).parent
    listed = main / "denylist.local.txt"
    if not listed.exists():
        if any((folder / "config.local.json").exists() for folder in (root, main)):
            raise ValueError("a project is followed: write denylist.local.txt in the main checkout")
        return None
    terms = decode(listed.read_bytes(), "strict").splitlines()
    if not any(term.strip() and not term.strip().startswith("#") for term in terms):
        raise ValueError("denylist.local.txt has no name in it")
    return terms


def find_terms(terms: list[str], name: str, text: str) -> list[str]:
    """Where each term is, by its line in the list and never by its text: the output of a test may be published."""
    text = f"{name}\n{text}".lower()
    found = []
    for number, term in enumerate(terms, 1):
        word = term.strip().lower()
        if word and not word.startswith("#") and word in text and re.search(
                rf"(?<![^\W_]){re.escape(word)}(?![^\W_])", text):
            found.append(f"{name}: term of line {number}")
    return found


def pushed(given: str) -> list[tuple[str, str]]:
    """The commit and the name on the other side of each ref git says it will push, deletions out."""
    refs = [line.rsplit(" ", 3) for line in given.splitlines()]
    return [(sha, name) for _, sha, name, _ in refs if set(sha) != {"0"}]


def find_addresses(root: Path, refs: list[tuple[str, str]]) -> list[str]:
    """The commits no remote has yet that would publish the address of a person, who wrote it or who applied it."""
    log = git(root, "log", *[sha for sha, _ in refs], "--not", "--remotes", "--format=%h %ae %ce").decode("utf-8", "replace")
    return [f"commit {line.split()[0]}: a personal address in its author" for line in log.splitlines()
            if not all(address.endswith(("noreply.github.com", "noreply@github.com")) for address in line.split(" ")[1:])]


def find_in_push(root: Path, terms: list[str], refs: list[tuple[str, str]]) -> list[str]:
    """In the names of the branches, and in the messages, file names and contents of every commit no remote has yet."""
    # shortcut: the name of who wrote a commit, and the tagger and message of an annotated tag, are not looked at; add them
    # if someone else commits here, or tags are ever used.
    # A branch cannot have a space in its name, so a dash in it is read as one too.
    found = [hit for _, name in refs for hit in find_terms(terms, "name of the branch", f"{name}\n{name.replace('-', ' ')}")]
    log = git(root, "-c", "log.showRoot=true", "log", *[sha for sha, _ in refs], "--not", "--remotes", "-c", "--raw",
              "--no-abbrev", "--no-renames", "--format=%x00%H%n%B%x00").decode("utf-8", "replace").split("\0")[1:]
    said, written = [], {}
    for head, files in zip(log[::2], log[1::2]):
        commit, message = head.split("\n", 1)
        said += find_terms(terms, f"message of commit {commit[:8]}", message)
        for line in files.split("\n"):
            if line.startswith(":"):  # modes and hashes, the last hash is of the new content, then the status and the name
                about, name = line.split("\t", 1)
                blob = about.split()[-2]
                if set(blob) != {"0"}:  # a file taken away publishes nothing
                    written[blob, name] = commit
    answer, start, contents = git(root, "cat-file", "--batch", given="".join(f"{blob}\n" for blob, _ in written)), 0, []
    for _ in written:
        end = answer.index(b"\n", start) + 1
        size = int(answer[start:end].split()[2])
        contents.append(answer[end:end + size])
        start = end + size + 1
    return found + [f"{hit}, in commit {commit[:8]}" for ((_, name), commit), data in zip(written.items(), contents)
                    for hit in find_terms(terms, name, readable(data))] + said
