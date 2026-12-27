"""Regressions for the Dec 2026 cleanup: hub fragment links resolve, the
Client Delivery and Alternative Research pages ship no trainer answer key in
their public source, and public site files carry no partner or vendor names."""
from __future__ import annotations

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class HubFragmentLinks(unittest.TestCase):
    def test_hub_fragment_links_land_on_a_real_hub_anchor(self):
        # index.html only forwards (keeping the #hash) to next/index.html, so a fragment must land there.
        # "curriculum" names the whole page, which is the curriculum.
        hub_ids = set(re.findall(r'\bid="([^"]+)"', (ROOT / "next" / "index.html").read_text(encoding="utf-8"))) | {"curriculum"}
        sources = list(ROOT.glob("*.html")) + list((ROOT / "weeks").rglob("*.html")) + list((ROOT / "assets" / "js").glob("*.js"))
        misses = []
        for path in sources:
            text = path.read_text(encoding="utf-8")
            for frag in re.findall(r'(?<!next/)index\.html#([A-Za-z][\w-]*)', text):
                if frag not in hub_ids:
                    misses.append(f"{path.relative_to(ROOT)} -> #{frag}")
        self.assertEqual(misses, [], f"{len(misses)} hub links name an id index.html lacks")


class ClientDeliveryAnswerKey(unittest.TestCase):
    def test_public_page_carries_no_hidden_problems_or_facilitator_notes(self):
        text = (ROOT / "client-delivery.html").read_text(encoding="utf-8")
        self.assertNotRegex(text, r"\bhidden:\s*\[")
        self.assertNotRegex(text, r"\bfacilitator:\s*\"")
        self.assertNotIn("wk.hidden", text)
        self.assertNotIn("wk.facilitator", text)


class AlternativeResearchAnswerKey(unittest.TestCase):
    def test_public_page_carries_no_strong_evaluation_notes(self):
        for page in ("alt-research.html", "next/alternatives.html", "next/alternatives.js"):
            text = (ROOT / page).read_text(encoding="utf-8")
            self.assertNotRegex(text, r"\btrainer:\s*\"", page)
            self.assertNotIn("wk.trainer", text, page)


class PublicSiteNames(unittest.TestCase):
    # Case-sensitive on purpose: names as they read in prose or comments.
    NAMES = re.compile(r"Revature|LTIMindtree|Mindtree|\bLTI?M\b")

    def test_public_site_files_name_no_partner_or_vendor(self):
        sources = (
            list(ROOT.glob("*.html"))
            + list((ROOT / "weeks").rglob("*.html"))
            + list((ROOT / "assets").rglob("*.js"))
            + list((ROOT / "assets").rglob("*.css"))
        )
        hits = []
        for path in sources:
            for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
                if self.NAMES.search(line):
                    hits.append(f"{path.relative_to(ROOT)}:{n}")
        self.assertEqual(hits, [], "public files name a partner or vendor")


if __name__ == "__main__":
    unittest.main()
