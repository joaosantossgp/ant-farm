"""The weight of the page at start. The built page here is invented."""
import tempfile
import unittest
from pathlib import Path

from check import loaded_at_start


class Weight(unittest.TestCase):
    def test_counts_what_the_page_and_its_style_name_and_nothing_else(self):
        with tempfile.TemporaryDirectory() as folder:
            dist = Path(folder)
            page = '<script src="./assets/a.js"></script><link href="./assets/a.css">'
            style = 'a{src:url(../b.woff2)}b{src:url("../b.woff2")}c{background:url("data:image/svg+xml,x")}'
            (dist / "assets").mkdir()
            for name, text in {"index.html": page, "assets/a.js": "12345", "assets/a.css": style, "b.woff2": "123",
                               "assets/on-demand.js": "x" * 1000}.items():
                (dist / name).write_text(text, encoding="utf-8")
            self.assertEqual(loaded_at_start(dist), len(page) + 5 + len(style) + 3)
            (dist / "index.html").write_text("<p>no script</p>", encoding="utf-8")
            with self.assertRaises(ValueError):
                loaded_at_start(dist)


if __name__ == "__main__":
    unittest.main()
