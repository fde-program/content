"""The shared Chrome helper really applies the settings the browser tests ask for."""
import tempfile
import unittest
from pathlib import Path

from support.chrome import brightness, read_pages, view

PAGE = """<!doctype html><html><head>
<script>const darkAtFirst = matchMedia('(prefers-color-scheme: dark)').matches;
document.documentElement.dataset.darkAtFirst = darkAtFirst;</script></head><body><p>Written in the page</p>
<script>document.body.append('added by a script')</script></body></html>"""
PROBE = """(doc, win) => ({
  text: doc.body.innerText,
  width: win.innerWidth,
  dark: win.matchMedia('(prefers-color-scheme: dark)').matches,
  darkAtFirst: doc.documentElement.dataset.darkAtFirst,
  reducedMotion: win.matchMedia('(prefers-reduced-motion: reduce)').matches,
})"""


class ChromeViews(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with tempfile.TemporaryDirectory() as tmp:
            page = Path(tmp) / "page.html"
            page.write_text(PAGE, encoding="utf-8")
            cls.shown = read_pages({
                "plain": view(page),
                "phone": view(page, width=390),
                "dark": view(page, color="dark"),
                "no scripts": view(page, scripts=False),
            }, PROBE)
            cls.still = read_pages({"page": view(page)}, PROBE, reduced_motion=True)["page"]

    def test_scripts_run_unless_they_are_blocked(self):
        self.assertIn("added by a script", self.shown["plain"]["text"])
        self.assertIn("Written in the page", self.shown["no scripts"]["text"])
        self.assertNotIn("added by a script", self.shown["no scripts"]["text"])

    def test_width_color_and_motion_are_the_ones_asked_for(self):
        self.assertEqual(self.shown["plain"]["width"], 1440)
        self.assertEqual(self.shown["phone"]["width"], 390)
        self.assertFalse(self.shown["plain"]["dark"])
        self.assertTrue(self.shown["dark"]["dark"])
        self.assertEqual(self.shown["plain"]["darkAtFirst"], "false")
        self.assertEqual(self.shown["dark"]["darkAtFirst"], "true")
        self.assertFalse(self.shown["plain"]["reducedMotion"])
        self.assertTrue(self.still["reducedMotion"])


class Brightness(unittest.TestCase):
    def test_a_background_no_stylesheet_painted_is_not_taken_for_black(self):
        self.assertEqual(brightness("rgb(0, 0, 0)"), 0)
        with self.assertRaisesRegex(AssertionError, "see-through"):
            brightness("rgba(0, 0, 0, 0)")


if __name__ == "__main__":
    unittest.main()
