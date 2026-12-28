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
    ("ui/src/screens/Task.tsx", "text-[1.5rem]"): 1,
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
  | (?<![\w-])(?:font-?size|border-?(?:(?:top|bottom|start|end)-?(?:left|right|start|end)-?)?radius)\s*[:=](?!\s*["']?var\()
  | (?<![\w-])font\s*:(?!\s*["']?(?:var\(|inherit))
""", re.X | re.I)
# The classes that Tailwind brings by itself. One of the same name in the tokens is ours.
COLOR_CLASS = re.compile(r"(?<![\w-])(?:text|bg|border(?:-[a-z])?|ring(?:-offset)?|outline|fill|stroke|from|via|to|shadow|accent|caret|"
                         rf"decoration|divide|placeholder)-(black|white|(?:{HUES})-\d{{2,3}})(?![\w-])")
SCALE_CLASS = re.compile(r"(?<![\w-])(text|rounded|font)(?:-[a-z]{1,2})?-(xs|sm|base|md|lg|[2-9]?xl|serif|mono)(?![\w-])")
# `rounded` and `rounded-t` have a radius of Tailwind too. Only in a text: in code it is a plain word.
QUOTED = re.compile(r"""(?<=className=)"[^"]*"|"[^"\n]*"|'[^'\n]*'|`[^`]*`|@apply[^;]*""")
ROUNDED = re.compile(r"""(?<![^\s"'`:!])rounded(?:-[trblse]{1,2})?(?![^\s"'`!])""")
# Where a color can be written by name: the brackets of a class, a property of a style, an attribute of a drawing.
COLORED = re.compile(r"""-\[[^\]]*\]|[\w-]*(?:color|background|fill|stroke|border|outline|shadow)[\w-]*["']?\s*[:=]\s*"""
                     r"""(?:"[^"]*"|'[^']*'|\{[^}]*\}|[^;}\n]*)""", re.I)
NAME = re.compile(rf"(?<![a-z0-9-])(?:{'|'.join(CSS_NAMES.split())})(?![a-z0-9-])", re.I)

# Not in the name of a file, as in `settings.json`.
ENGLISH = re.compile(r"(?<!\w\.)\b(?:the|and|open|close|loading|failed|retry|settings|search|running|waiting|done)\b(?!\.\w)", re.I)
SPOKEN = ("aria-label", "title", "placeholder")
STRING = r"""(?:"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')"""
# How the page is read, by what is open. `said` is a text. In code, one that something is compared with, alone or in a list, is not
# said, and `<` after a word or before `T extends` is a type.
READ = {
    "code": re.compile(rf"(?:[!=]==?|\bcase\b|\.(?:includes|startsWith|endsWith)\()\s*{STRING}|\[[^\[\]]*\](?=\.includes\()|(?P<said>{STRING})|[{{}}`]|(?<![\w.])<(?=[A-Za-z>])(?!\w+\s+extends\b)"),
    "template": re.compile(r"(?P<said>(?:[^`$\\]|\\.|\$(?!\{))+)|\$\{|`", re.S),
    "tag": re.compile(r"""(?P<name>[\w:-]+)\s*=\s*(?:(?P<said>"[^"]*"|'[^']*')|\{)|\{|/\s*>|>"""),
    "between": re.compile(r"(?P<said>[^<{]+)|\{|</[^>]*>|<"),
}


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
    return found + [(part.start() + one.start(), one[0]) for where, what in ((COLORED, NAME), (QUOTED, ROUNDED))
                    for part in where.finditer(text) for one in what.finditer(part[0])]


def spoken(text: str) -> list[tuple[int, str]]:
    """Each text that can come on the page, with its place: between tags, and in the attributes of SPOKEN."""
    found, place = [], 0
    opened = [("code", False)]  # what is open here, and whether its texts are for the person
    while opened and (one := READ[opened[-1][0]].search(text, place)):
        (inside, said), mark, place = opened[-1], one[0], one.end()
        if inside == "tag":
            said = one["name"] in SPOKEN
        if one["said"]:
            found += [(one.start("said"), one["said"])] if said else []
        elif mark.endswith("{"):
            opened.append(("code", said))
        elif mark == "`" and inside == "code":
            opened.append(("template", said))
        elif mark == "<":
            opened.append(("tag", False))
        elif mark == ">":
            opened[-1] = ("between", True)
        elif mark[-1] not in "\"']":  # `}`, `/>`, `</b>` or the end of a template
            opened.pop()
    if opened != [("code", False)]:
        raise ValueError("a tag or a brace was not understood, so the words after it were not read: see READ in tests/test_look.py")
    return found


def english(text: str) -> list[tuple[int, str]]:
    return [(place + word.start(), word[0]) for place, words in spoken(text) for word in ENGLISH.finditer(words)]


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
        wrong = []
        for file, text in files.items():
            with self.subTest(file):
                wrong += compare(file, text, ours, KNOWN)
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
        self.assertEqual(self.values('const rounded = 1; "rounded-t-panel" border-top-left-radius: var(--radius-panel)'), [])
        self.assertEqual(self.values('"rounded border" `a ${on ? "hover:rounded-tl" : ""}`'), ["rounded", "rounded-tl"])
        self.assertEqual(self.values("borderTopLeftRadius: 9, borderRadius: 9\nborder-top-left-radius: 9px"),
                         ["border-top-left-radius", "borderRadius", "borderTopLeftRadius"])

    def test_a_letter(self):
        self.assertEqual(self.values("font-semibold font-sans"), [])
        self.assertEqual(self.values("font-[Inter] font-mono\nfont-family: Inter; fontFamily: x"),
                         ["font-[Inter]", "font-family", "font-mono", "fontFamily"])
        self.assertEqual(self.values("font: inherit; { font: 'var(--x)' }"), [])
        self.assertEqual(self.values('style={{ font: "600 14px Arial" }}\nfont: 14px Arial;'), ["font", "font"])

    def test_english_between_tags(self):
        self.assertEqual(self.words('<b>Abrindo no GitHub com o Claude Code e a OpenAI</b> {/* the end */}'
                                    'const A = { x: { y: 1 }, done: { y: 2 } }; a ? <i /> : running ? <b /> : null; () => open < 1'), [])
        self.assertEqual(self.words("<b>Loading</b><p>\n  {count} tasks done</p><i>Open {name}</i><b>Failed (3)</b>"), ["Loading", "done", "Open", "Failed"])
        self.assertEqual(self.words("<p>Loading (step {n})</p><p>Failed; see <b>x</b> & retry {n}</p>"), ["Loading", "Failed", "retry"])

    def test_english_chosen_between_tags(self):
        self.assertEqual(self.words('const of = <T extends { a: 1 }>(open: Array<T>) => open; <b className={on ? "open" : ""} onClick={() => go("open")}>'
                                    '{state === "done" ? "Pronta" : <i className="done">Na fila</i>}{why.includes("the file") ? "Veja settings.json" : ""}</b>'
                                    '<p>{["running", "waiting"].includes(state) ? "Em curso" : "Pronta"}</p>'), [])
        self.assertEqual(self.words('<b>{on ? "Loading" : "Pronto"}</b><p>{a ? <i id="x">{`${n} done`}</i> : "Failed"}</p><A b={<i>Close</i>} />'
                                    '<p>{["Search", name].join(" ")}{["done"].includes(state) ? "Waiting" : ""}</p>'),
                         ["Loading", "done", "Failed", "Close", "Search", "Waiting"])

    def test_what_is_not_understood_is_said(self):
        for text in ("<b>Pronta", "<b>{on</b>", "a }"):
            self.assertRaises(ValueError, english, text)

    def test_english_in_an_attribute(self):
        self.assertEqual(self.words('<i title="Fechar" aria-label={state === "running" ? "Roda" : `${open ? "Abre" : done} já`} data-title="open" />'), [])
        self.assertEqual(self.words('<i title="Close" placeholder={on ? "Search" : "Achar"} aria-label={`Retry ${a ? `the ${b}` : ""}`} />'),
                         ["Close", "Search", "Retry", "the"])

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
