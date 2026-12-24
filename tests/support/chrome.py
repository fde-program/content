"""Open the site's own pages in headless Chrome, with the network blocked, and read what they show.

  report = read_pages({"desktop": view(page), "phone": view(page, width=390)}, "(doc, win) => doc.title")

Each view is a frame with its own width, color scheme and script setting, so a result does not
depend on the window size or the theme of the machine running the test. Reduced motion belongs to
the whole browser, so it is an argument of read_pages. Without Chrome the calling test is skipped.
"""

from __future__ import annotations

import html
import json
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

PHONE_WIDTH = 390
DESKTOP_WIDTH = 1440
FLAGS = [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--disable-background-networking", "--no-pings", "--disable-quic",
    "--proxy-server=http://127.0.0.1:9", "--host-resolver-rules=MAP * ~NOTFOUND",
    "--allow-file-access-from-files",
]

HARNESS = r"""<!doctype html><html><body><script>
const views = %(views)s, storage = %(storage)s, probe = %(probe)s, out = {};
for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, value);
function open(entries) {
  if (!entries.length) { document.body.dataset.result = JSON.stringify(out); return; }
  const [[name, view], ...rest] = entries, frame = document.createElement('iframe');
  frame.style.cssText = `border:0;height:900px;width:${view.width}px;color-scheme:${view.color}`;
  if (!view.scripts) frame.setAttribute('sandbox', 'allow-same-origin');
  document.body.appendChild(frame);
  frame.getBoundingClientRect(); // Chrome gives the frame its color scheme at layout, which may come after a <head> script
  frame.onload = () => setTimeout(() => {
    try { out[name] = {value: probe(frame.contentDocument, frame.contentWindow)}; }
    catch (error) { out[name] = {error: String(error)}; }
    frame.remove(); open(rest);
  }, 300);
  frame.src = view.url;
}
open(Object.entries(views));
</script></body></html>"""

MODE_PROBE = r"""(doc, win) => ({
  html: doc.documentElement.outerHTML,
  screenWidth: win.innerWidth,
  prefersDark: win.matchMedia('(prefers-color-scheme: dark)').matches,
  prefersReducedMotion: win.matchMedia('(prefers-reduced-motion: reduce)').matches,
})"""

STATIC_LESSON_PROBE = r"""(doc, win) => {
  const article = doc.querySelector('main.nojs-lesson'), app = doc.getElementById('lesson-root');
  return {
    themed: doc.documentElement.hasAttribute('data-theme'),
    appShown: app.getClientRects().length > 0,
    article: article && article.getClientRects().length ? article.textContent : null,
  };
}"""


def find_chrome():
    candidates = [
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        *filter(None, map(shutil.which, ("google-chrome", "chromium"))),
    ]
    return next((path for path in candidates if Path(path).exists()), None)


def view(page, query="", *, width=DESKTOP_WIDTH, color="light", scripts=True):
    return {"url": Path(page).as_uri() + query, "width": width, "color": color, "scripts": scripts}


def read_pages(views, probe, *, storage=None, reduced_motion=False):
    """Open each view in turn and return what probe(doc, win) gave for it, by name."""
    chrome = find_chrome()
    if not chrome:
        raise unittest.SkipTest("Chrome/Chromium is unavailable")
    page = HARNESS % {"views": json.dumps(views), "storage": json.dumps(storage or {}), "probe": probe}
    motion = ["--force-prefers-reduced-motion"] if reduced_motion else []
    with tempfile.TemporaryDirectory() as tmp:
        harness = Path(tmp) / "harness.html"
        harness.write_text(page, encoding="utf-8")
        result = subprocess.run(
            [chrome, *FLAGS, *motion, f"--user-data-dir={Path(tmp) / 'profile'}",
             "--virtual-time-budget=15000", "--dump-dom", harness.as_uri()],
            text=True, capture_output=True, timeout=60,
        )
    match = re.search(r'data-result="([^"]*)"', result.stdout)
    if not match:
        raise AssertionError(f"Chrome (exit {result.returncode}) did not report: {result.stderr[-1000:]}")
    report = json.loads(html.unescape(match.group(1)))
    broken = {name: entry["error"] for name, entry in report.items() if "error" in entry}
    if broken:
        raise AssertionError(f"the probe failed: {broken}")
    return {name: entry["value"] for name, entry in report.items()}


def read_modes(page):
    """One lesson page on a desktop, on a phone, in dark mode and with reduced motion."""
    report = read_pages({
        "desktop": view(page),
        "phone": view(page, width=PHONE_WIDTH),
        "dark": view(page, color="dark"),
    }, MODE_PROBE)
    return report | read_pages({"reduced-motion": view(page)}, MODE_PROBE, reduced_motion=True)


def read_static_lesson(page):
    """What a lesson page shows when the browser runs none of its scripts."""
    return read_pages({"page": view(page, scripts=False)}, STATIC_LESSON_PROBE)["page"]


class LessonPageChecks:
    """Assertions shared by the test cases that open a lesson page in each mode."""

    def check_modes(self, page, check_content):
        report = read_modes(page)
        for mode, shown in report.items():
            with self.subTest(page=page.stem, mode=mode):
                check_content(shown["html"])
                getattr(self, "check_" + mode.replace("-", "_"))(shown)

    def check_desktop(self, shown):
        self.assertEqual(shown["screenWidth"], DESKTOP_WIDTH)
        self.assertFalse(shown["prefersDark"], "the view is not in light mode")

    def check_phone(self, shown):
        self.assertEqual(shown["screenWidth"], PHONE_WIDTH)

    def check_dark(self, shown):
        self.assertTrue(shown["prefersDark"], "the view is not in dark mode")

    def check_reduced_motion(self, shown):
        self.assertTrue(shown["prefersReducedMotion"], "the view does not ask for reduced motion")

    def check_static_lesson(self, page, *phrases):
        shown = read_static_lesson(page)
        self.assertFalse(shown["themed"], "a page script ran")
        self.assertFalse(shown["appShown"], "the scripted lesson is still on the page")
        self.assertIsNotNone(shown["article"], "the static lesson is not shown")
        for phrase in phrases:
            self.assertIn(phrase, shown["article"])
        return shown["article"]
