"""The places of the scene: its tests are in TypeScript, and Node runs them as they are (22.18 or later), with no tool of their own."""
import shutil
import subprocess
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent


class Scene(unittest.TestCase):
    def test_places(self):
        node = shutil.which("node")
        self.assertIsNotNone(node, "install Node 22.18 or later: README.md, Set up")
        run = subprocess.run([node, HERE / "places.test.ts"], capture_output=True, encoding="utf-8", timeout=120)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)


if __name__ == "__main__":
    unittest.main()
