"""certifications.html: the cert-page node suite plus the page's static (no-JS) contract."""

from __future__ import annotations

import json
import shutil
import subprocess
import unittest

import core30

ROOT = core30.ROOT
PAGE = ROOT / "certifications.html"


@unittest.skipUnless(shutil.which("node"), "node is required for cert-page behavioural tests")
class CertPageBehavior(unittest.TestCase):
    def test_node_suite_passes(self) -> None:
        result = subprocess.run(["node", "--test", str(ROOT / "tests" / "cert-page.test.cjs")],
                                cwd=ROOT, capture_output=True, text=True, timeout=120)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


# Retired: CertPageStaticContract checked the old root certifications.html, which only forwards to
# next/certifications.html now (tests/next-cert-practice.test.cjs and next-resources.test.cjs cover that page).

if __name__ == "__main__":
    unittest.main()
