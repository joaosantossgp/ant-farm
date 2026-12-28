"""The parts of the scene that need no page: their tests are in TypeScript, and Node runs them as they are (22.18 or later), with no tool of their own."""
import shutil
import subprocess
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent


class Scene(unittest.TestCase):
    def test_in_node(self):
        node = shutil.which("node")
        self.assertIsNotNone(node, "install Node 22.18 or later: README.md, Set up")
        for name in ("places.test.ts", "scene.test.ts", "structure.test.ts"):
            with self.subTest(name):
                run = subprocess.run([node, HERE / name], capture_output=True, encoding="utf-8", timeout=120)
                self.assertEqual(run.returncode, 0, run.stdout + run.stderr)


if __name__ == "__main__":
    unittest.main()
