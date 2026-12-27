"""Every project in a short form, and the projects without a driver. Every name, number and time here is invented."""
import json
import unittest
from unittest import mock

from ant_farm import __main__ as window
from ant_farm.board import Project
from test_records import Demo

DRIVER = {"records", "worktrees", "stages"}


class WithoutDriver(Demo):
    def setUp(self):
        super().setUp()
        self.full = self.project.config
        self.project = Project({key: value for key, value in self.full.items() if key not in DRIVER})

    def test_project_without_driver_shows_github(self):
        self.github([(1, ["size:s"])], waiting=[{"issue": 8, "title": "Pick a color", "since": None, "body": "", "comment": None}])
        board = self.project.board(opened=1)
        self.assertEqual((board["error"], board["lock"], board["running"], board["delivered"], board["last_run"]),
                         (None, "none", None, [], None))
        self.assertEqual([notice["title"] for notice in board["notices"]], ["This project has no driver here"])
        self.assertEqual([(item["issue"], item["kind"]) for item in board["needs"]], [(8, "label")])
        self.assertEqual([(item["issue"], item["why"]) for item in board["next"]], [(1, None)])

    def test_github_is_read_without_a_folder(self):
        with mock.patch("ant_farm.github.fetch", return_value={}) as fetch:
            self.project._fetch()
        self.assertEqual((fetch.call_args.args, self.project.failed), ((self.project.config, set(), set()), None))

    def problem(self, **project) -> str | None:
        config = self.root / "demo.json"
        config.write_text(json.dumps({"projects": [project]}), encoding="utf-8")
        return window.Api(config)._problem

    def test_half_a_driver_in_the_config_is_an_error(self):
        self.assertIsNone(self.problem(**self.full))
        self.assertIsNone(self.problem(**self.project.config, about="Sells doors"))
        self.assertIn("a project has no stages, worktrees", self.problem(**self.project.config, records="logs"))
        self.assertIn("a project has no labels", self.problem(**{key: self.full[key] for key in self.full if key != "labels"}))

    def test_there_is_nothing_to_replay(self):
        config = self.root / "demo.json"
        config.write_text(json.dumps({"projects": [self.project.config]}), encoding="utf-8")
        api = window.Api(config)
        self.assertEqual(api.replay_runs({}), [])
        with self.assertRaisesRegex(ValueError, "no driver"):
            api.replay_start({"issue": 1})


if __name__ == "__main__":
    unittest.main()
