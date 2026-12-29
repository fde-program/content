"""AC-ROSTER-COLS: "needs you" on the Roster is two aligned columns, measured in Chrome with the page's own styles."""
import tempfile
import unittest
from pathlib import Path

from support.chrome import read_pages, view

ROOT = Path(__file__).resolve().parents[1]
STYLES = ("next/shell.css", "assets/css/trainer-desk.css", "next/trainer.css")
SHORT = [("Jo", "Hasn\u2019t started"), ("Ira Example", "Gone 10 class days, at W1 D3"), ("Lee", "2 days behind")]
LONG = [
    ("Bartholomew Montgomery-Featherstonehaugh", "Client scope changed"),
    ("Averyveryverylongsinglenamewithnospaces", "Gone 5 class days, at W2 D1, and the pull request into main is still waiting for a review"),
]
PROBE = """(doc) => [...doc.querySelectorAll('.dk-nd-r')].map((row) => {
  const [name, why] = [...row.children].map((e) => e.getBoundingClientRect()), r = row.getBoundingClientRect();
  return {name: name.left, end: name.right, why: why.left, right: why.right, edge: r.right, top: r.top, bottom: r.bottom};
})"""


def page(rows):
    links = "".join(f'<link rel="stylesheet" href="{(ROOT / s).as_uri()}">' for s in STYLES)
    items = "".join(
        f'<li class="dk-nd-r"><button type="button" class="linkish rname">{n}</button> <span>{why}</span></li>' for n, why in rows)
    return (f'<!doctype html><html lang="en"><head>{links}</head><body><div class="dk-top"><section class="dk-nd">'
            f'<div class="dk-nd-in"><ul>{items}</ul></div></section></div></body></html>')


class RosterNeedColumns(unittest.TestCase):
    def test_every_reason_starts_at_the_same_left_edge(self):
        lists = {"one": SHORT[:1], "three": SHORT, "long": SHORT + LONG, "fourteen": (SHORT + LONG) * 2 + SHORT + SHORT[:1]}
        with tempfile.TemporaryDirectory() as tmp:
            views = {}
            for name, rows in lists.items():
                file = Path(tmp) / f"{name}.html"
                file.write_text(page(rows), encoding="utf-8")
                views.update({f"{name} {w}": view(file, width=w) for w in (390, 768, 1280, 1440)})
            shown = read_pages(views, PROBE)
        for key, rows in shown.items():
            with self.subTest(view=key):
                self.assertEqual(len(lists[key.split()[0]]), len(rows))
                self.assertEqual(1, len({round(r["name"], 1) for r in rows}), "names share a left edge")
                self.assertEqual(1, len({round(r["why"], 1) for r in rows}), "reasons share a left edge")
                for r in rows:
                    self.assertLessEqual(r["end"], r["why"], "a long name stays in its own column")
                    self.assertLessEqual(r["right"], r["edge"], "a long reason stays in its own column")
                for a, b in zip(rows, rows[1:]):
                    self.assertLessEqual(a["bottom"], b["top"] + 0.5, "one learner on each line")


if __name__ == "__main__":
    unittest.main()
