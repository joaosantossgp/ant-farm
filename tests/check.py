"""Every check of the repository in one command, the same for a person, an agent and a server.

    python tests/check.py            all: tests, types and build of the page, weight of the page at start
    python tests/check.py --commit   the rules of the repository only, private names included: about a second
"""
import argparse
import re
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
START_LIMIT = 810_000  # bytes. On 2026-12-27 the page took 783,914: 538,228 of fonts, the rest code and style.


def run_tests(pattern: str) -> bool:
    sys.path.insert(0, str(ROOT))
    result = unittest.TextTestRunner().run(unittest.defaultTestLoader.discover(str(ROOT / "tests"), pattern))
    for _, reason in result.skipped:
        print(f"WARNING: {reason}", flush=True)
    return result.wasSuccessful()


def loaded_at_start(dist: Path) -> int:
    """Bytes of the page, the files it names, and the fonts its style names. What is loaded on demand is not in it."""
    page = dist / "index.html"
    files = {(dist / name).resolve() for name in re.findall(r'(?:src|href)="([^"]+)"', page.read_text(encoding="utf-8"))}
    if not any(file.suffix == ".js" for file in files):
        raise ValueError("the built page names no script: loaded_at_start no longer understands it")
    for sheet in [file for file in files if file.suffix == ".css"]:
        files |= {(sheet.parent / name).resolve()
                  for name in re.findall(r"""url\(["']?(?!["']?data:)([^"')]+)""", sheet.read_text(encoding="utf-8"))}
    return sum(file.stat().st_size for file in {page.resolve(), *files})


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the checks of the repository.")
    parser.add_argument("--commit", action="store_true", help="only the fast part")
    commit = parser.parse_args().commit
    if not run_tests("test_repository.py" if commit else "test*.py"):
        sys.exit("The tests failed.")
    if commit:
        return
    npm = shutil.which("npm")
    if not npm or not (ROOT / "ui/node_modules").is_dir():
        sys.exit("The page cannot be built here: install Node, then run: npm --prefix ui ci")
    if subprocess.run([npm, "--prefix", str(ROOT / "ui"), "run", "build"]).returncode:
        sys.exit("The types or the build of the page failed.")
    size = loaded_at_start(ROOT / "ui/dist")
    print(f"The page loads {size:,} bytes at start; the limit is {START_LIMIT:,}.")
    if size > START_LIMIT:
        sys.exit("Too heavy at start. Load on demand what the first look does not need (`lazy` in ui/src/screens/Desk.tsx),\n"
                 "or take the new dependency out. If it is worth its weight, the owner agrees to a higher START_LIMIT in\n"
                 "tests/check.py, with the reason in docs/decisions.md.")
    print("All checks passed.")


if __name__ == "__main__":
    main()
