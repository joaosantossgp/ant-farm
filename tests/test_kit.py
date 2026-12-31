"""The parts of the page and what the window asks and draws. They are JavaScript, so Node runs them."""
import shutil
import subprocess
import unittest
from pathlib import Path


class Kit(unittest.TestCase):
    def test_page(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("Node is not installed, so the parts of the page were not tested")
        for name in ("kit.test.mjs", "window.test.mjs", "card.test.mjs", "pictures.test.mjs", "eye.test.mjs", "waiting.test.mjs", "day.test.mjs", "fronts.test.mjs", "management.test.mjs", "structure.test.mjs"):
            with self.subTest(name):
                run = subprocess.run([node, str(Path(__file__).with_name(name))], capture_output=True, encoding="utf-8", timeout=120)
                self.assertEqual(run.returncode, 0, run.stdout + run.stderr)


if __name__ == "__main__":
    unittest.main()
