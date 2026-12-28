"""Every check of the repository in one command, the same for a person, an agent and a server.

    python tests/check.py            all: tests, types and build of the page, weight of the page at start
    python tests/check.py --commit   the rules of the repository only, private names included: about a second
    python tests/check.py --push     those rules, and private names and personal addresses in the commits about to be
                                     published; for the hook.
                                     The rest runs on GitHub (.github/workflows/checks.yml), which has no list of them.
"""
import argparse
import shutil
import subprocess
import sys
import unittest
from fnmatch import fnmatch
from pathlib import Path

from private_names import find_addresses, find_in_push, pushed, read_terms

ROOT = Path(__file__).resolve().parents[1]
START_LIMIT = 810_000  # bytes. On 2026-12-27 the page took 784,796: 538,228 of fonts, the rest code and style.
ON_DEMAND = ("Steps-*", "DevBar-*")  # what the page asks for later, by the name of its file in ui/dist


def run_tests(pattern: str) -> bool:
    sys.path.insert(0, str(ROOT))
    result = unittest.TextTestRunner().run(unittest.defaultTestLoader.discover(str(ROOT / "tests"), pattern))
    for _, reason in result.skipped:
        print(f"WARNING: {reason}", flush=True)
    return result.wasSuccessful()


def loaded_at_start(dist: Path) -> int:
    """Bytes of all that was built but ON_DEMAND. What escapes: code of the page that asks for one of those at start."""
    return sum(file.stat().st_size for file in dist.rglob("*")
               if file.is_file() and not any(fnmatch(file.name, name) for name in ON_DEMAND))


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the checks of the repository.")
    part = parser.add_mutually_exclusive_group()
    part.add_argument("--commit", action="store_true", help="only the fast part")
    part.add_argument("--push", action="store_true", help="the fast part, and the commits that git names on standard input")
    args = parser.parse_args()
    if args.push:
        refs = pushed(sys.stdin.read())
        if not refs:
            return  # only deletions
        if found := find_in_push(ROOT, read_terms(ROOT) or [], refs) + find_addresses(ROOT, refs):
            sys.exit("\n".join(found) + "\nThese are in commits no remote has yet, or in the name of the branch. Rewrite them (git commit\n"
                     "--amend --reset-author, or git reset --soft to before the first one and commit again), or rename\n"
                     "the branch. A new commit on top would still publish the old one. For an address, first set the one GitHub\n"
                     "gives you to hide yours (github.com/settings/emails): git config user.email ID+LOGIN@users.noreply.github.com")
    if not run_tests("test_repository.py" if args.commit or args.push else "test*.py"):
        sys.exit("The tests failed.")
    if args.commit or args.push:
        return
    npm = shutil.which("npm")
    if not npm or not (ROOT / "ui/node_modules").is_dir():
        sys.exit("The page cannot be built here: install Node, then run: npm --prefix ui ci")
    if subprocess.run([npm, "--prefix", str(ROOT / "ui"), "run", "build"]).returncode:
        sys.exit("The types or the build of the page failed.")
    size = loaded_at_start(ROOT / "ui/dist")
    print(f"The page loads {size:,} bytes at start; the limit is {START_LIMIT:,}.")
    if size > START_LIMIT:
        sys.exit("Too heavy at start. Load on demand what the first look does not need (`lazy` in ui/src/screens/Home.tsx)\n"
                 "and name it in ON_DEMAND, or take the new dependency out. If it is worth its weight, the owner agrees to\n"
                 "a higher START_LIMIT in tests/check.py, with the reason in docs/decisions.md.")
    print("All checks passed.")


if __name__ == "__main__":
    main()
