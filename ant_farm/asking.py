"""What a request to the person must say, checked by rules and with no AI, before it reaches them.

    python -m ant_farm.asking FILE

FILE holds what a driver is about to ask, as JSON: a question, a list of them, or the `request` of a run that waits
for the yes or stopped with a doubt (docs/driver.md). It prints what is wrong, one line each, for the agent that wrote
it, and ends with 0 when it is whole. The window makes the same check, and counts only a whole one as waiting.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

MOST = 8  # questions in one comment
LIMIT = 200  # characters of each part
PARTS = ("what", "changes", "otherwise", "why")
OWN = ("let_in", "change", "go_on", "answer", "later")  # what the window itself offers for a run without a question
KINDS = ("look", "research", "final")  # the ones that show in another way: alternatives to see, a research, what cannot be undone
# What the person sends when a request does not explain itself, as `EXPLAIN` in ui/src/lib/request.ts. It decides nothing, so a task without a run
# waits on, and the question before this comment stays its question (`_comments` in ant_farm/github.py).
EXPLAIN = (
    "The person could not tell what this asks, and decided nothing. Ask again, and change nothing else: in plain "
    "Portuguese, for somebody who never saw the task, say what it is, what changes for them, what happens if they do not "
    "choose, at least two options with the consequence of each, which one you recommend and why, with a picture when it is "
    "about something seen. The form is \"A request\" in docs/driver.md of Ant Farm.")
PICTURE = re.compile(r"[\w-][\w .-]{0,80}\.(?:png|jpe?g|webp)", re.ASCII | re.IGNORECASE)

# shortcut: by hand, for the words that got through until today. A new one that reaches the person goes here with a test.
_NOT_FOR_A_PERSON = [
    ("the number of a task", re.compile(r"#\d+")),
    ("an address", re.compile(r"https?:|www\.|\S@\S+\.\w", re.IGNORECASE)),
    ("a path or a file", re.compile(r"(?:[\w.-]*[a-z_][\w.-]*[\\/]){2,}|[a-z]:[\\/]|[\w-]+\.(?:py|tsx?|m?js|css|html|json|md|toml|ya?ml|sql|ps1|sh|bat|exe|log|db)\b", re.IGNORECASE)),
    ("code", re.compile(r"[`{}<>]|\w_\w|\w\(\)|::|=>|(?:^|\s)--\w")),
    ("a commit", re.compile(r"\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b")),
    ("a word of the trade", re.compile(r"\b(?:commits?|branch(?:es)?|merged?|merges|pull requests?|drivers?|issues?|labels?|checks?)\b", re.IGNORECASE)),
]
# Only words that the other language does not have. In doubt it is Portuguese: a whole request that is refused is worse than a short one in English.
_PORTUGUESE = frozenset("de da dos das que um uma em na não para com por se ao é e mais como ou você seu sua ele ela isso este esta está fica já só quando sem nos nas pelo pela o os".split())
_ENGLISH = frozenset("the of and to in is it that with on not are be this by an or when what which if will you your from has have was should can add old new now button page nothing changes".split())


_ACCENT = re.compile("[áâãàéêíóôõúç]")


def _language(text: str) -> str | None:
    words = re.findall(r"[^\W\d_]+", text.casefold())
    ours, theirs = sum(word in _PORTUGUESE or _ACCENT.search(word) is not None for word in words), sum(word in _ENGLISH for word in words)
    return "does not read as Portuguese" if theirs > ours or len(words) > 7 and not ours else None


def _text(value: object, part: str | None = None) -> list[str]:
    """What is wrong with one text. `part`: which of the request, None for the words of an option, where one word can be enough."""
    if not isinstance(value, str) or not value.strip():
        return ["is missing"]
    wrong = ["is more than one line"] if "\n" in value.strip() else []
    if len(value.strip()) > LIMIT:  # and the rules of words are very slow on a long one
        return [*wrong, f"has {len(value.strip())} characters, and {LIMIT} is the most"]
    if part in PARTS and len(re.findall(r"[^\W\d_]{2,}", value)) < 2:
        wrong.append("says nothing")
    if part != "text" and "?" in value:  # or an example reads as one more thing to answer
        wrong.append("asks something, and only `text` does")
    wrong += [f"has {name}: {found[0].strip()}" for name, form in _NOT_FOR_A_PERSON if (found := form.search(value))]
    return wrong + [why for why in (_language(value),) if why]


def pictures(value: object) -> list[dict]:
    """The ones that can be shown: `file`, and, or null, the `name` of what it shows and the `spot` it is about, as shares of its size."""
    found = []
    for one in value if isinstance(value, list) else []:
        if not isinstance(one, dict) or not isinstance(one.get("file"), str) or not PICTURE.fullmatch(one["file"]):
            continue
        spot, name = one.get("spot"), one.get("name")
        whole = isinstance(spot, list) and len(spot) == 4 and all(type(at) in (int, float) and 0 <= at <= 1 for at in spot)
        found.append({"file": one["file"], "name": name if isinstance(name, str) and name.strip() else None, "spot": spot if whole else None})
    return found


def wrong(asked: object) -> list[tuple[str, str]]:
    """What a request lacks: the part, and what is wrong with it. None at all: it is whole. One with neither `text` nor `options` is
    of a run, whose options are those of the window."""
    if not isinstance(asked, dict):
        return [("text", "is not an object")]
    own = "text" not in asked and "options" not in asked
    found = [(part, why) for part in (*(() if own else ("text",)), *PARTS) for why in _text(asked.get(part), part)]
    names: list = list(OWN)
    if not own:
        options = asked.get("options") if isinstance(asked.get("options"), list) else []
        names = [option.get("name") if isinstance(option, dict) else None for option in options]
        if len(options) < 2:
            found.append(("options", "are fewer than two"))
        if len({str(name) for name in names}) < len(names):
            found.append(("options", "have the same name twice"))
        for place, option in enumerate(options, 1):
            for key in ("name", "meaning"):
                found += [("options", f"{place}: its {key} {why}") for why in _text(option.get(key) if isinstance(option, dict) else None)]
    if asked.get("recommended") is None or asked["recommended"] not in names:
        found.append(("recommended", f"is not one of {', '.join(map(str, names)) or 'the options'}"))
    if type(asked.get("seen")) is not bool:
        found.append(("seen", "does not say true or false"))
    given = asked.get("pictures") or []
    if len(pictures(given)) != (len(given) if isinstance(given, list) else -1):
        found.append(("pictures", "have one that is no file name of a png, a jpg or a webp"))
    if asked.get("seen") is True and not given:
        found.append(("pictures", "are missing, and it is about something that is seen"))
    if asked.get("kind") not in (None, *KINDS):
        found.append(("kind", f"is not one of {', '.join(KINDS)}"))
    return found


def lacks(asked: object) -> list[str]:
    """The parts that are not right, each once: all of them, when nothing was asked."""
    return list(dict.fromkeys(part for one in (asked if isinstance(asked, list) else [asked if asked is not None else {}]) for part, _ in wrong(one)))


def main() -> int:
    parser = argparse.ArgumentParser(prog="python -m ant_farm.asking", description=__doc__.split("\n\n")[0])
    parser.add_argument("file", type=Path)
    try:
        asked = json.loads(parser.parse_args().file.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        print(f"the file cannot be read: {exc}")
        return 2
    many = asked if isinstance(asked, list) else [asked]
    lines = [f"{f'question {place}: ' if len(many) > 1 else ''}{part} {why}" for place, one in enumerate(many, 1) for part, why in wrong(one)]
    if len(many) > MOST:
        lines.append(f"the questions are {len(many)}, and {MOST} is the most")
    print("\n".join(lines or (["there is no question"] if not many else ["whole"])))
    return int(bool(lines) or not many)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
