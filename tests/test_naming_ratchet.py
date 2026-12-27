"""Learner-facing pages say "FDE program", never the old "2463" name.

Mistake class (pstack /correct): agents keep copying the old program name into
pages. Evidence: #103 fixed it in the sign-in card (auth.js), and the Dec 2
cleanup list still named "2463" in page titles. The program owner asked for
every remaining use to go (Dec 4), so the baseline is now 0: any "2463" in a
served page, script or stylesheet fails. The match ignores longer numbers,
such as colour values in vendored libraries that happen to contain the digits.
"""
import re
import unittest

from repo_files import ROOT, repo_files

SKIP_DIRS = {".claude", "docs", "tests", "brief-pipeline", "node_modules"}
EXTENSIONS = {".html", ".js", ".css"}
OLD_NAME = re.compile(r"(?<!\d)2463(?!\d)")
BASELINE = 0


def count_old_name():
    counts = {}
    for path in repo_files():
        name = path.relative_to(ROOT)
        if path.suffix in EXTENSIONS and name.parts[0] not in SKIP_DIRS:
            found = len(OLD_NAME.findall(path.read_text(encoding="utf-8", errors="replace")))
            if found:
                counts[name.as_posix()] = found
    return counts


class NamingRatchet(unittest.TestCase):
    def test_no_new_uses_of_the_old_program_name(self):
        counts = count_old_name()
        total = sum(counts.values())
        top = ", ".join(f"{p} ({n})" for p, n in sorted(counts.items(), key=lambda kv: -kv[1])[:5])
        self.assertLessEqual(
            total,
            BASELINE,
            f'{total} uses of "2463" in learner-facing files, baseline {BASELINE}. '
            f'Say "FDE program" instead. Most uses: {top}',
        )


if __name__ == "__main__":
    unittest.main()
