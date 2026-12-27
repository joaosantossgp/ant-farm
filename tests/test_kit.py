"""The words, the order and the contrast of the parts of the page. They are JavaScript, so Node runs them."""
import shutil
import subprocess
import unittest
from pathlib import Path


class Kit(unittest.TestCase):
    def test_words_order_and_contrast(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("Node is not installed, so the parts of the page were not tested")
        run = subprocess.run([node, str(Path(__file__).with_name("kit.test.mjs"))],
                             capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)


if __name__ == "__main__":
    unittest.main()
