"""Rules of the repository: what may not be published, and that the context files tell the truth."""
import re
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FOLDERS = ("ant_farm", "ui", "ui/src/screens", "ui/src/components", "ui/src/lib", "ui/src/dev", "tests", "docs")
ROOT_LIMIT = 60


def git(*args: str) -> str:
    return subprocess.run(["git", "-C", str(ROOT), "-c", "core.quotepath=off", *args], check=True, capture_output=True,
                          text=True, encoding="utf-8").stdout


def denylist() -> Path:
    """The list of this folder or, in a worktree without one, the list of the main checkout."""
    here = ROOT / "denylist.local.txt"
    return here if here.exists() else Path(git("rev-parse", "--path-format=absolute", "--git-common-dir").strip()).parent / here.name


def staged_otherwise() -> dict[str, bytes]:
    """What the next commit holds and the disk no longer does: a file changed or deleted after `git add`."""
    names = git("diff", "--name-only", "--diff-filter=MDT").splitlines()
    return {name: subprocess.run(["git", "-C", str(ROOT), "show", f":{name}"], check=True, capture_output=True).stdout
            for name in names}


def public_files() -> list[str]:
    """Tracked or not, all that git does not ignore: what a commit could publish."""
    return [name for name in git("ls-files", "-co", "--exclude-standard").splitlines() if (ROOT / name).is_file()]


def readable(data: bytes) -> str:
    """The text of a file. A binary one has none, and the hashes of the lock file hold short terms by chance."""
    return "" if b"\0" in data else re.sub(r'"integrity": "[^"]*"', "", data.decode("utf-8", "replace"))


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


class Boundary(unittest.TestCase):
    def test_nothing_private_can_be_published(self):
        listed = denylist()
        if not listed.exists():
            self.assertFalse((ROOT / "config.local.json").exists(), "a project is followed: write denylist.local.txt")
            self.skipTest("there is no denylist.local.txt: NOTHING WAS CHECKED against private names")
        terms = listed.read_text(encoding="utf-8").splitlines()
        files = [(name, (ROOT / name).read_bytes()) for name in public_files()] + list(staged_otherwise().items())
        found = [hit for name, data in files for hit in find_terms(terms, name, readable(data))]
        self.assertEqual(found, [])

    def test_a_term_is_found_as_a_word_in_any_case_and_not_inside_another(self):
        self.assertEqual(find_terms(["# a note", "", "Blue Door"], "a.md", "see BLUE DOOR_2"), ["a.md: term of line 3"])
        self.assertEqual(find_terms(["door"], "door.md", ""), ["door.md: term of line 1"])
        self.assertEqual(find_terms(["door"], "a.md", "indoors"), [])

    def test_the_local_files_are_ignored(self):
        for name in ("config.local.json", "other.local.json", "denylist.local.txt"):
            self.assertIn(name, git("check-ignore", "--no-index", name))
            self.assertEqual(git("ls-files", name), "")


class Page(unittest.TestCase):
    def test_the_policy_of_the_page_lets_in_only_its_own_files(self):
        page = (ROOT / "ui/index.html").read_text(encoding="utf-8")
        policy = re.search(r'http-equiv="Content-Security-Policy" content="([^"]+)"', page)[1]
        self.assertTrue(policy.startswith("default-src 'none'; "))
        self.assertEqual(set(re.findall(r"\S+", re.sub(r"[\w-]+ ([^;]+)(;|$)", r"\1 ", policy))), {"'none'", "'self'", "data:"})

    def test_text_that_was_read_is_never_drawn_as_html(self):
        found = [name for name in public_files() if name.startswith("ui/src/") and name.endswith((".ts", ".tsx"))
                 and re.search(r"dangerouslySetInnerHTML|innerHTML|insertAdjacentHTML", (ROOT / name).read_text(encoding="utf-8"))]
        self.assertEqual(found, [])


class Context(unittest.TestCase):
    def test_each_folder_with_a_job_has_its_file_and_the_root_one_is_short(self):
        self.assertEqual([folder for folder in FOLDERS if not (ROOT / folder / "AGENTS.md").exists()], [])
        code = {Path(name).parent.as_posix() for name in public_files() if name.endswith((".py", ".ts", ".tsx"))}
        self.assertEqual(code - set(FOLDERS) - {"ui/src"}, set(), "a new folder of code: write its AGENTS.md and add it to FOLDERS")
        self.assertLessEqual(len((ROOT / "AGENTS.md").read_text(encoding="utf-8").splitlines()), ROOT_LIMIT)

    def test_they_name_only_paths_that_exist(self):
        missing = []
        for name in public_files():
            if not name.endswith(".md"):
                continue
            file, text = ROOT / name, (ROOT / name).read_text(encoding="utf-8")
            for token in re.findall(r"`([^`\s*<>]+)`", text):
                looks_like_path = re.fullmatch(r"[\w.@-]+(/[\w.@-]+)*/?", token) and (
                    "/" in token or token.endswith((".py", ".ts", ".tsx", ".css", ".md", ".json", ".txt")))
                built_or_private = token.startswith("ui/dist") or ".local." in token  # git ignores them: a new copy has none
                if looks_like_path and not built_or_private and not (
                        (ROOT / token).exists() or (file.parent / token).exists()):
                    missing.append(f"{name} -> {token}")
            for link in re.findall(r"\]\(([^)#\s]+)", text):
                if "://" not in link and not (file.parent / link).exists():
                    missing.append(f"{name} -> {link}")
        self.assertEqual(missing, [])


if __name__ == "__main__":
    unittest.main()
