"""What a push would publish, read from repositories made for the test. Every name here is invented."""
import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import private_names

TERM = "Zanzibar Lantern"


class Push(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        # Inside a hook git says by variables which repository to use: without this the test would write in the real one.
        clean = mock.patch.dict(os.environ, {name: value for name, value in os.environ.items() if not name.startswith("GIT_")}, clear=True)
        clean.start()
        self.addCleanup(clean.stop)
        self.root = Path(folder.name) / "main"
        self.root.mkdir()
        self.git("init", "-q", "-b", "main")

    def publish(self):
        self.git("update-ref", "refs/remotes/origin/main", "HEAD")

    def git(self, *args):
        return subprocess.run(["git", "-C", str(self.root), "-c", "user.name=t", "-c", "user.email=t@example.com",
                               "-c", "maintenance.auto=false", *args],
                              check=True, capture_output=True, text=True).stdout.strip()

    def commit(self, message, files):
        for name, text in files.items():
            if text is None:
                (self.root / name).unlink()
            else:
                (self.root / name).write_text(text)
        if files:
            self.git("add", "-A")
        self.git("commit", "-q", "--allow-empty", "-m", message)

    def commits(self):
        return [sha[:8] for sha in self.git("log", "--format=%H", "HEAD").split()]

    def found(self, branch="HEAD", name="refs/heads/fix/1-a"):
        return private_names.find_in_push(self.root, ["# note", TERM], [(self.git("rev-parse", branch), name)])

    def test_a_name_removed_by_a_later_commit_is_found_where_it_was_written(self):
        self.commit("add", {"b.md": f"see {TERM}"})
        self.commit("clean", {"b.md": "see nothing"})
        first = self.commits()[1]
        self.assertEqual(self.found(), [f"b.md: term of line 2, in commit {first}"])

    def test_a_personal_address_is_found_in_who_wrote_a_commit_and_in_who_applied_it(self):
        ours = "1+someone@users.noreply.github.com"
        self.git("-c", f"user.email={ours}", "commit", "-q", "--allow-empty", "-m", "clean")
        self.publish()
        self.git("-c", f"user.email={ours}", "commit", "-q", "--allow-empty", "-m", "clean too")
        self.assertEqual(private_names.find_addresses(self.root, [(self.git("rev-parse", "HEAD"), "x")]), [])
        self.git("commit", "-q", "--allow-empty", "--author", f"t <{ours}>", "-m", "applied by a person")
        found = private_names.find_addresses(self.root, [(self.git("rev-parse", "HEAD"), "x")])
        self.assertEqual(len(found), 1)
        self.assertNotIn("example.com", found[0])  # the output may be published

    def test_messages_file_names_and_the_name_of_the_branch(self):
        self.commit("start", {"a.md": "one"})
        self.publish()
        self.commit(f"about the {TERM}", {})
        self.commit("rename", {"a.md": None, "zanzibar lantern.md": "one"})  # the content is already published
        self.commit("rename back", {"zanzibar lantern.md": None, "a.md": "one"})
        _, named, said, _ = self.commits()
        self.assertEqual(self.found(name="refs/heads/fix/1-zanzibar-lantern"), [
            "name of the branch: term of line 2", f"zanzibar lantern.md: term of line 2, in commit {named}",
            f"message of commit {said}: term of line 2"])

    def test_a_branch_that_is_not_checked_out_and_what_its_merge_wrote(self):
        self.commit("start", {"a.md": "one"})
        self.git("checkout", "-q", "-b", "other")
        self.commit("other", {"b.md": "b"})
        self.git("checkout", "-q", "main")
        self.commit("main", {"c.md": "c"})
        self.git("checkout", "-q", "other")
        self.git("merge", "-q", "--no-commit", "main")
        self.commit("merge", {"b.md": TERM})
        merged = self.commits()[0]
        self.git("checkout", "-q", "main")
        self.assertEqual(self.found(), [])
        self.assertEqual(self.found("other"), [f"b.md: term of line 2, in commit {merged}"])

    def test_what_is_already_published_can_be_removed(self):
        self.commit("old", {"b.md": TERM, "zanzibar lantern.md": "x"})
        self.publish()
        self.commit("remove", {"b.md": None, "zanzibar lantern.md": None})
        self.assertEqual(self.found(), [])

    def test_the_list_is_the_one_of_the_main_checkout(self):
        self.commit("start", {})
        tree = self.root.parent / "tree"
        self.git("worktree", "add", "-q", str(tree))
        self.assertIsNone(private_names.read_terms(tree))
        (self.root / "config.local.json").write_text("{}")
        with self.assertRaisesRegex(ValueError, "a project is followed"):
            private_names.read_terms(tree)
        (tree / "denylist.local.txt").write_text("an older list")
        (self.root / "denylist.local.txt").write_text(TERM, encoding="utf-8-sig")
        self.assertEqual(private_names.read_terms(tree), [TERM])
        (self.root / "denylist.local.txt").write_text("# only a note\n\n")
        with self.assertRaisesRegex(ValueError, "has no name"):
            private_names.read_terms(tree)


class Text(unittest.TestCase):
    def test_only_what_is_not_a_deletion_is_pushed(self):
        zero, sha = "0" * 40, "a" * 40
        self.assertEqual(private_names.pushed(f"(delete) {zero} refs/heads/x {sha}\n"), [])
        self.assertEqual(private_names.pushed(f"HEAD {sha} refs/heads/y {zero}\n(delete) {zero} refs/heads/x {sha}\n"),
                         [(sha, "refs/heads/y")])

    def test_a_term_is_found_as_a_word_in_any_case_and_not_inside_another(self):
        find = private_names.find_terms
        self.assertEqual(find(["# a note", "", "Blue Door"], "a.md", "see BLUE DOOR_2"), ["a.md: term of line 3"])
        self.assertEqual(find(["door"], "door.md", ""), ["door.md: term of line 1"])
        self.assertEqual(find(["door"], "a.md", "indoors"), [])

    def test_utf_16_is_text_and_other_bytes_with_a_zero_are_not(self):
        self.assertEqual(private_names.readable(TERM.encode("utf-16")), TERM)
        self.assertEqual(private_names.readable(b"\xfe\xff" + TERM.encode("utf-16-be")), TERM)
        self.assertEqual(private_names.readable(b"door\0"), "")


if __name__ == "__main__":
    unittest.main()
