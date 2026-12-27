"""Rules of the repository: what may not be published, and that the context files tell the truth."""
import re
import unittest
from pathlib import Path

from private_names import find_terms, git, read_terms, readable

ROOT = Path(__file__).resolve().parents[1]
ROOT_LIMIT = 60


def names(*args: str) -> list[str]:
    return git(ROOT, *args).decode("utf-8").splitlines()


def staged_otherwise() -> list[tuple[str, bytes]]:
    """What the next commit holds and the disk no longer does: a file changed or deleted after `git add`."""
    return [(name, git(ROOT, "show", f":{name}")) for name in names("diff", "--name-only", "--diff-filter=MDT")]


def public_files() -> list[str]:
    """Tracked or not, all that git does not ignore: what a commit could publish."""
    return [name for name in names("ls-files", "-co", "--exclude-standard") if (ROOT / name).is_file()]


class Boundary(unittest.TestCase):
    def test_nothing_private_can_be_published(self):
        terms = read_terms(ROOT)
        if terms is None:
            self.skipTest("there is no denylist.local.txt: NOTHING WAS CHECKED against private names")
        files = [(name, (ROOT / name).read_bytes()) for name in public_files()] + staged_otherwise()
        found = [hit for name, data in files for hit in find_terms(terms, name, readable(data))]
        self.assertEqual(found, [])

    def test_the_local_files_are_ignored(self):
        for name in ("config.local.json", "other.local.json", "denylist.local.txt"):
            self.assertEqual(names("check-ignore", "--no-index", name), [name])
            self.assertEqual(names("ls-files", name), [])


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
    def test_each_folder_of_code_has_its_file_and_the_root_one_is_short(self):
        code = {Path(name).parent for name in public_files() if name.endswith((".py", ".js", ".ts", ".tsx"))}
        without = {folder.as_posix() for folder in code if not (ROOT / folder / "AGENTS.md").exists()}
        self.assertEqual(without - {"ui/src"}, set(), "a folder of code: write its AGENTS.md")  # ui/AGENTS.md speaks for ui/src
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
