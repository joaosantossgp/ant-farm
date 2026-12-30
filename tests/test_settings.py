"""How the person likes the page, kept between openings. Every project here is invented."""
import json
import re
import subprocess
import sys
import threading
import unittest
from pathlib import Path
from unittest import mock

from ant_farm import __main__ as window
from ant_farm import kept, settings
from ant_farm.github import run
from test_dev import ROOT, Shared

LOOK = {"mode": "light", "motion": "little", "letter": 17.6, "spacing": "tight"}


class Settings(Shared):
    def setUp(self):
        super().setUp()
        self.folder.mkdir()
        self.path = self.folder / "settings.local.json"
        self.api = window.Api(self.folder / "demo.local.json")

    def test_what_was_chosen_is_there_at_the_next_opening(self):
        self.assertEqual(self.api.settings({}), {})
        self.api.save_settings(LOOK)
        self.api.save_settings({"stars": {"example-org/shop": True}, "soils": {"example-org/shop": "massape"}})
        self.api.save_settings({"mode": "dark", "desk": True})  # the others stay
        self.assertEqual(window.Api(self.folder / "demo.local.json").settings({}), LOOK | {
            "mode": "dark", "desk": True, "stars": {"example-org/shop": True}, "soils": {"example-org/shop": "massape"}})
        self.api.save_settings({"stars": {"example-org/blog": False}})  # the other projects stay too
        self.assertEqual(self.api.settings({})["stars"], {"example-org/shop": True, "example-org/blog": False})

    def test_only_known_names_and_values_are_taken(self):
        self.api.save_settings(LOOK)
        before = self.path.read_bytes()
        for wrong in ({"color": "blue"}, {"mode": "blue"}, {"mode": None}, {"mode": ["dark"]}, {"letter": 40}, {"letter": "12.8"},
                      {"spacing": "none"}, {"stars": []}, {"stars": {"example-org/shop": 1}}, {"stars": {"example-org/shop": None}},
                      {"stars": {"": True}}, {"soils": {"example-org/shop": "moon"}}, {"soils": {"x" * 201: "areia"}}, {"failures": 1}, {"failures": None}, {"desk": "yes"}, [], None):
            with self.subTest(wrong), self.assertRaises(ValueError):
                self.api.save_settings(wrong)
        self.assertEqual(self.path.read_bytes(), before)

    def test_what_a_newer_version_wrote_is_kept_and_not_given(self):
        self.path.write_text('{"mode": "light", "later": {"a": [1]}}', encoding="utf-8")
        self.assertEqual(self.api.settings({}), {"mode": "light"})
        self.api.save_settings({"motion": "little"})
        self.assertEqual(json.loads(self.path.read_text(encoding="utf-8")), {"mode": "light", "later": {"a": [1]}, "motion": "little"})

    def test_a_broken_file_is_said_and_stays(self):
        for text in ("", '{"mode": "li', "[]", '{"mode": "blue"}', '{"stars": ["example-org/shop"]}', "[" * 100_000, " " * (kept.SIZE + 1)):
            self.path.write_text(text, encoding="utf-8")
            with self.subTest(text[:40]):
                for call in (lambda: self.api.settings({}), lambda: self.api.save_settings({"mode": "dark"})):
                    with self.assertRaisesRegex(ValueError, "settings.local.json cannot be read, and was left as it is"):
                        call()
                self.assertEqual(self.path.read_text(encoding="utf-8"), text)

    def test_a_write_that_fails_leaves_the_file_before_it(self):
        self.api.save_settings(LOOK)
        with mock.patch("os.replace", side_effect=OSError("disk")), self.assertRaises(OSError):
            self.api.save_settings({"mode": "dark"})
        self.assertEqual(self.api.settings({}), LOOK)
        self.assertEqual({path.name for path in self.folder.iterdir()}, {"lock", self.path.name})

    def test_a_draft_left_by_a_killed_write_is_not_seen_by_git(self):
        with mock.patch("os.replace", side_effect=OSError("disk")) as replace, self.assertRaises(OSError):
            self.api.save_settings(LOOK)
        draft = Path(replace.call_args[0][0])
        self.assertEqual(draft.parent, self.folder)
        run(["git", "-C", str(ROOT), "check-ignore", draft.name])  # raises when git would see it beside the config

    def test_a_choice_is_kept_when_the_window_closes_at_once(self):
        script = ("import sys, threading, time; from pathlib import Path; from ant_farm import __main__ as window, kept\n"
                  "slow, begun, api = kept.read, threading.Event(), window.Api(Path(sys.argv[1]))\n"
                  "kept.read = lambda *a: (begun.set(), time.sleep(0.5), slow(*a))[2]\n"
                  "threading.Thread(target=api.save_settings, args=({'mode': 'light'},), daemon=True).start(); begun.wait(10)")
        subprocess.run([sys.executable, "-c", script, str(self.folder / "demo.local.json")], cwd=ROOT, check=True, timeout=30)
        self.assertEqual(self.api.settings({}), {"mode": "light"})

    def test_two_windows_that_change_other_things_lose_nothing(self):
        changes = [{"mode": "light"}, {"motion": "little"}, {"letter": 14.5}, {"spacing": "normal"}, {"stars": {"a/b": True}}, {"soils": {"a/b": "areia"}}]
        threads = [threading.Thread(target=window.Api(self.folder / "demo.local.json").save_settings, args=(change,)) for change in changes]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        self.assertEqual(self.api.settings({}).keys(), {"mode", "motion", "letter", "spacing", "stars", "soils"})

    def test_the_window_opens_in_the_look_that_was_chosen(self):
        config = self.folder / "demo.local.json"
        self.assertEqual(window.address(config), (f"{window.ADDRESS}#", "#1f1711"))
        self.api.save_settings({"mode": "light", "letter": 17.6, "stars": {"a/b": True}})
        opened, color = window.address(config)
        self.assertEqual((opened, color), (f"{window.ADDRESS}#mode=light&letter=17.6", "#f1e8da"))
        self.assertTrue(window.own_page(opened))
        (self.folder / settings.NAME).write_text("{", encoding="utf-8")
        self.assertEqual(window.address(config), (f"{window.ADDRESS}#", "#1f1711"))

    def test_the_values_are_the_ones_of_the_page(self):
        page = (ROOT / "ui/src/lib/look.ts").read_text(encoding="utf-8")
        look = re.search(r"type Look = \{(.*)\}", page)[1]
        self.assertEqual({name: tuple(re.findall(r'"(\w+)"', values)) for name, values in re.findall(r"(\w+): ([^;]*)", look) if name != "letter"},
                         {name: values for name, values in settings.LOOK.items() if name != "letter"})
        soils = (ROOT / "ui/src/scene/soils.ts").read_text(encoding="utf-8")
        self.assertEqual(tuple(re.findall(r'^  "?([a-z-]+)"?: \{ name:', soils, re.M)), settings.SOILS)
        self.assertEqual(tuple(map(float, re.findall(r"[\d.]+", re.search(r"LETTERS = \{(.*)\}", page)[1]))), settings.LOOK["letter"])


if __name__ == "__main__":
    unittest.main()
