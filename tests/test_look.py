"""The page uses only the colors, letters, sizes and radii of ui/src/tokens.css, and speaks Portuguese.

Everything is read as text. Left out: the drawing (ui/src/scene), whose colors are in ui/src/scene/soils.ts, and the dev
tools (ui/src/dev), which only agents read. The size of a box and a gap are free: they are places, not the look.
"""
import re
import unittest
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEAKS = ("ui/src/screens", "ui/src/components")

# What was outside before this check: file, value, how many times. It can only shrink.
KNOWN = {
    ("ui/src/components/OutlineButton.tsx", "rounded-[0.35em]"): 1,
    ("ui/src/components/OutlineButton.tsx", "text-[0.92em]"): 1,
    ("ui/src/components/ProjectCard.tsx", "rounded-[9px]"): 2,
    ("ui/src/components/ProjectList.tsx", "rounded-[0.5rem]"): 1,
    ("ui/src/components/ProjectList.tsx", "rounded-[0.8rem]"): 1,
    ("ui/src/components/Search.tsx", "rounded-[0.5rem]"): 1,
    ("ui/src/components/Search.tsx", "rounded-[1rem]"): 1,
    ("ui/src/components/SmallMap.tsx", "rounded-[0.8rem]"): 1,
    ("ui/src/index.css", "font-family"): 1,
    ("ui/src/screens/Home.tsx", "rounded-[0.5rem]"): 1,
    ("ui/src/screens/Home.tsx", "rounded-[50%]"): 4,
    ("ui/src/screens/Home.tsx", "text-[1.32rem]"): 1,
    ("ui/src/screens/Reports.tsx", "text-[1.5rem]"): 1,
    ("ui/src/screens/Task.tsx", "text-[1.5rem]"): 3,
}

TAKE = "take a value of ui/src/tokens.css"
SAY = "say it in Portuguese"

HUES = ("red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|"
        "neutral|stone|taupe|mauve|mist|olive")
CSS_NAMES = """aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood
cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen
darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue
darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite
forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory
khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen
lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime
limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue
mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive
olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum
powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue
slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke
yellow yellowgreen"""

# Each match is a value of its own, wherever it is.
VALUES = re.compile(r"""
    (?<!url\()(?<!&)\#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])
  | (?<![\w-])(?:rgb|hsl)a?\( | (?<![\w-])oklch\(
  | (?<![\w-])text-\[(?:length:|[\d.]|calc|clamp|min|max)[^\]]*\]
  | (?<![\w-])rounded(?:-[a-z]+)?-\[[^\]]*\]
  | (?<![\w-])font-\[[^\]]*\]
  | (?<![\w-])font-?family(?![\w-])
  | (?<![\w-])(?:font-?size|border-?radius)\s*[:=](?!\s*["']?var\()
""", re.X | re.I)
# The classes that Tailwind brings by itself. One of the same name in the tokens is ours.
COLOR_CLASS = re.compile(r"(?<![\w-])(?:text|bg|border(?:-[a-z])?|ring(?:-offset)?|outline|fill|stroke|from|via|to|shadow|accent|caret|"
                         rf"decoration|divide|placeholder)-(black|white|(?:{HUES})-\d{{2,3}})(?![\w-])")
SCALE_CLASS = re.compile(r"(?<![\w-])(text|rounded|font)(?:-[a-z]{1,2})?-(xs|sm|base|md|lg|[2-9]?xl|serif|mono)(?![\w-])")
# Where a color can be written by name: the brackets of a class, a property of a style, an attribute of a drawing.
COLORED = re.compile(r"""-\[[^\]]*\]|[\w-]*(?:color|background|fill|stroke|border|outline|shadow)[\w-]*["']?\s*[:=]\s*"""
                     r"""(?:"[^"]*"|'[^']*'|\{[^}]*\}|[^;}\n]*)""", re.I)
NAME = re.compile(rf"(?<![a-z0-9-])(?:{'|'.join(CSS_NAMES.split())})(?![a-z0-9-])", re.I)

ENGLISH = re.compile(r"\b(?:the|and|open|close|loading|failed|retry|settings|search|running|waiting|done)\b", re.I)
BETWEEN_TAGS = re.compile(r"(?:(?<!=)>|\})([^<>{}]+(?=</)|[^<>{}=;()\"`&|]+(?=[<{]))")  # before `</` it is never code
CODE = re.compile(r"\s*(?:[:?]|,\s*\w+\??:\s*$)")  # `}, done: {` and `/> : done ? <`
ATTRIBUTE = re.compile(r"""(?<![\w-])(?:aria-label|title|placeholder)=(?:"([^"]*)"|'([^']*)'|(?=\{))""")


def without_comments(text: str) -> str:
    """The same places and lines, so that what is found says where it is."""
    return re.sub(r"/\*.*?\*/|(?<![:\"'`])//[^\n]*", lambda found: re.sub(r"[^\n]", " ", found[0]), text, flags=re.S)


def tokens(css: str) -> set[str]:
    return set(re.findall(r"--((?:color|text|radius|font)-[\w-]+)\s*:", css))


def look(text: str, ours: set[str]) -> list[tuple[int, str]]:
    """Each value of its own, with its place."""
    found = [(one.start(), one[0].rstrip(" :=")) for one in VALUES.finditer(text)]
    found += [(one.start(), one[0]) for one in COLOR_CLASS.finditer(text) if f"color-{one[1]}" not in ours]
    found += [(one.start(), one[0]) for one in SCALE_CLASS.finditer(text)
              if f"{one[1].replace('rounded', 'radius')}-{one[2]}" not in ours]
    return found + [(part.start() + one.start(), one[0]) for part in COLORED.finditer(text) for one in NAME.finditer(part[0])]


def expression(text: str, start: int) -> str:
    """From one brace to the one that closes it."""
    depth = 0
    for place in range(start, len(text)):
        depth += {"{": 1, "}": -1}.get(text[place], 0)
        if not depth:
            return text[start:place + 1]
    return text[start:]


def said(code: str) -> list[str]:
    """What an expression can put on the page: its texts, but not one that something is compared with."""
    code = re.sub(r"""[!=]==?\s*(?:"[^"]*"|'[^']*')""", "", code)
    texts = [double or single for double, single in re.findall(r""""([^"]*)"|'([^']*)'""", code)]
    code, before = re.sub(r""""[^"]*"|'[^']*'""", "", code), None
    while code != before:  # from the inside out: a template can hold another
        before = code
        code = re.sub(r"\$\{[^{}`]*\}", " ", code)
        texts += re.findall(r"`((?:[^`$]|\$(?!\{))*)`", code)
        code = re.sub(r"`(?:[^`$]|\$(?!\{))*`", "", code)
    return texts


def english(text: str) -> list[tuple[int, str]]:
    parts = [(one.start(1), one[1]) for one in BETWEEN_TAGS.finditer(text) if not CODE.match(one[1])]
    for one in ATTRIBUTE.finditer(text):
        written = one[1] or one[2]
        parts += [(one.start(), words) for words in ([written] if written else said(expression(text, one.end())))]
    return [(place, word[0]) for place, words in parts for word in ENGLISH.finditer(words)]


def compare(file: str, text: str, ours: set[str], known: dict[tuple[str, str], int]) -> list[str]:
    """What is not as the list says, in words for who has to correct it."""
    text, places = without_comments(text), defaultdict(list)
    for advice, found in ((TAKE, look(text, ours)), (SAY, english(text) if file.startswith(SPEAKS) else [])):
        for place, value in found:
            places[value, advice].append(text.count("\n", 0, place) + 1)
    wrong = [f"{file}:{', '.join(map(str, sorted(lines)))}: {value}, {len(lines)} times and the list says {known.get((file, value), 0)}: {advice}"
             for (value, advice), lines in places.items() if len(lines) > known.get((file, value), 0)]
    count = Counter({value: len(lines) for (value, _), lines in places.items()})
    return wrong + [f"{file}: {value}, {count[value]} times and the list says {times}: make KNOWN in tests/test_look.py shorter"
                    for (where, value), times in known.items() if where == file and count[value] < times]


class Page(unittest.TestCase):
    def test_only_what_was_chosen_and_in_portuguese(self):
        ours = tokens((ROOT / "ui/src/tokens.css").read_text(encoding="utf-8"))
        files = {file.relative_to(ROOT).as_posix(): file.read_text(encoding="utf-8") for folder in (*SPEAKS, "ui/src/lib")
                 for file in (ROOT / folder).rglob("*") if file.suffix in (".ts", ".tsx")}
        files["ui/src/index.css"] = (ROOT / "ui/src/index.css").read_text(encoding="utf-8")
        wrong = [line for file, text in files.items() for line in compare(file, text, ours, KNOWN)]
        wrong += [f"{file}: the file is gone: take it off KNOWN" for file in {file for file, _ in KNOWN} - set(files)]
        if wrong:
            self.fail("\n" + "\n".join(wrong))


class Rules(unittest.TestCase):
    """Small invented texts: for each rule one that passes and one that fails."""

    def values(self, text: str) -> list[str]:
        return sorted(value for _, value in look(without_comments(text), {"color-line", "color-sky-500", "text-note", "radius-panel"}))

    def words(self, text: str) -> list[str]:
        return [word for _, word in english(without_comments(text))]

    def test_a_color_as_a_number(self):
        self.assertEqual(self.values('fill="url(#fade)" // as in #108\nhref="#root" color: var(--color-line); &#123;'), [])
        self.assertEqual(self.values('"#fff" bg-[#1F1711] rgb(1 2 3) rgba(0,0,0,1) hsl(1 2% 3%) oklch(1 0 0)'),
                         ["#1F1711", "#fff", "hsl(", "oklch(", "rgb(", "rgba("])

    def test_a_color_by_name(self):
        self.assertEqual(self.values('fill="none" stroke="currentColor" color: "text-line" <b>Gold</b> bg-[var(--color-line)]'), [])
        self.assertEqual(self.values('style={{ color: on ? "red" : line }} fill="white"\nbackground: tan;\nshadow-[0_0_2px_black]'),
                         ["black", "red", "tan", "white"])

    def test_a_color_class_of_tailwind(self):
        self.assertEqual(self.values("text-line bg-sky-500 border-line/60 bg-transparent"), [])
        self.assertEqual(self.values("hover:bg-red-500 text-white border-t-zinc-50/40"), ["bg-red-500", "border-t-zinc-50", "text-white"])

    def test_a_size_of_letter(self):
        self.assertEqual(self.values("text-note text-left w-[26rem] gap-[0.4rem] font-size: var(--text-note)"), [])
        self.assertEqual(self.values("text-[1.5rem]/[1.25] text-sm fontSize: 14"), ["fontSize", "text-[1.5rem]", "text-sm"])

    def test_a_radius(self):
        self.assertEqual(self.values("rounded-panel rounded-full h-[9px]"), [])
        self.assertEqual(self.values("rounded-[9px] rounded-t-[1rem] rounded-lg"), ["rounded-[9px]", "rounded-lg", "rounded-t-[1rem]"])

    def test_a_letter(self):
        self.assertEqual(self.values("font-semibold font-sans"), [])
        self.assertEqual(self.values("font-[Inter] font-mono\nfont-family: Inter; fontFamily: x"),
                         ["font-[Inter]", "font-family", "font-mono", "fontFamily"])

    def test_english_between_tags(self):
        self.assertEqual(self.words('<b>Abrindo no GitHub com o Claude Code e a OpenAI</b> {/* the end */}'
                                    'const A = { x: { y: 1 }, done: { y: 2 } }; a ? <i /> : running ? <b /> : null; () => open < 1'), [])
        self.assertEqual(self.words("<b>Loading</b><p>\n  {count} tasks done</p><i>Open {name}</i><b>Failed (3)</b>"), ["Loading", "done", "Open", "Failed"])

    def test_english_in_an_attribute(self):
        self.assertEqual(self.words('title="Fechar" aria-label={state === "running" ? "Roda" : `${open ? "Abre" : done} já`} data-title="open"'), [])
        self.assertEqual(self.words('title="Close" placeholder={on ? "Search" : "Achar"} aria-label={`Retry ${a ? `the ${b}` : ""}`}'),
                         ["Close", "Search", "the", "Retry"])

    def test_the_list_only_shrinks(self):
        file, text = "ui/src/screens/Invented.tsx", '<i className="rounded-[9px]" />\n<b className="rounded-[9px]" />'
        self.assertEqual(compare(file, text, set(), {(file, "rounded-[9px]"): 2}), [])
        [more] = compare(file, text, set(), {(file, "rounded-[9px]"): 1})
        self.assertIn(f"{file}:1, 2: rounded-[9px]", more)
        self.assertIn(TAKE, more)
        [fewer] = compare(file, text, set(), {(file, "rounded-[9px]"): 3})
        self.assertIn("make KNOWN in tests/test_look.py shorter", fewer)


if __name__ == "__main__":
    unittest.main()
