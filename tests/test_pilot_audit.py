"""The pilot's per-PR adherence audit (docs/pilot/audit_pr.py) reports what it should."""
import importlib.util
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("audit_pr", os.path.join(ROOT, "docs", "pilot", "audit_pr.py"))
audit_pr = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit_pr)

GOOD_BODY = """## Intent
Learners see the week title in the tab. Size: feature
Criteria: AC-TITLE-1 the tab names the week.

## Proof
- AC-TITLE-1 passes: `tests/test_titles.py:12`
  ```
  Ran 1 test in 0.01s
  OK
  ```
- The tab reads "Week 1": screenshot `docs/pilot/proof/pr-1/tab.png`

## Adherence
- Skills used: /pstack:tdd, /pstack:create-verification-skill
- Skipped: nothing
"""

GOOD_DIFF = """diff --git a/weeks/w01/d1.html b/weeks/w01/d1.html
--- a/weeks/w01/d1.html
+++ b/weeks/w01/d1.html
@@ -1 +1 @@
-<title>Day 1</title>
+<title>Week 1 Day 1</title>
diff --git a/tests/test_titles.py b/tests/test_titles.py
new file mode 100644
--- /dev/null
+++ b/tests/test_titles.py
@@ -0,0 +1,2 @@
+def test_ac_title_1():  # AC-TITLE-1
+    pass
"""

BAD_BODY = """## Intent
Size: feature
Criteria: AC-X-1, AC-X-2

## Proof
- It works now.
- Tests pass: `tests/test_x.py`

## Adherence
- Nothing to note
"""

BAD_DIFF = """diff --git a/assets/js/x.js b/assets/js/x.js
--- a/assets/js/x.js
+++ b/assets/js/x.js
@@ -1 +1 @@
-a
+b
diff --git a/tests/test_x.py b/tests/test_x.py
--- a/tests/test_x.py
+++ b/tests/test_x.py
@@ -1 +1,2 @@
+@unittest.skip("flaky")  # AC-X-1
 def test_x(): pass
"""


class PilotAudit(unittest.TestCase):
    def test_a_pr_that_follows_the_method_reads_followed(self):
        record = audit_pr.audit(GOOD_BODY, GOOD_DIFF, pr=1)
        self.assertEqual(record["claims"], 2)
        self.assertEqual(record["claims_without_proof"], 0)
        self.assertEqual(record["criteria"], ["AC-TITLE-1"])
        self.assertEqual(record["skipped"], [])
        self.assertEqual(record["principles"]["short-judgment-review"], "check by hand")

    def test_a_claim_without_proof_is_counted(self):
        record = audit_pr.audit(BAD_BODY, BAD_DIFF, pr=2)
        self.assertEqual(record["claims_without_proof"], 1)
        self.assertEqual(record["unproven"], ["- It works now."])

    def test_a_skipped_test_and_an_untested_criterion_are_reported(self):
        record = audit_pr.audit(BAD_BODY, BAD_DIFF, pr=2)
        self.assertIn("people-own-the-gates", record["skipped"])
        self.assertIn("unittest.skip", record["principles"]["people-own-the-gates"])
        self.assertIn("AC-X-2", record["principles"]["intent-you-can-run"])
        self.assertIn("shared-skills", record["skipped"])

    def test_a_raised_ratchet_baseline_counts_as_a_bypass(self):
        diff = GOOD_DIFF + """diff --git a/tests/test_naming_ratchet.py b/tests/test_naming_ratchet.py
--- a/tests/test_naming_ratchet.py
+++ b/tests/test_naming_ratchet.py
@@ -1 +1 @@
-BASELINE = 230
+BASELINE = 231
"""
        record = audit_pr.audit(GOOD_BODY, diff, pr=3)
        self.assertIn("people-own-the-gates", record["skipped"])

    def test_lowering_the_ratchet_baseline_is_not_a_bypass(self):
        diff = GOOD_DIFF + """diff --git a/tests/test_naming_ratchet.py b/tests/test_naming_ratchet.py
--- a/tests/test_naming_ratchet.py
+++ b/tests/test_naming_ratchet.py
@@ -1 +1 @@
-BASELINE = 230
+BASELINE = 220
"""
        record = audit_pr.audit(GOOD_BODY, diff, pr=5)
        self.assertNotIn("people-own-the-gates", record["skipped"])

    def test_a_code_change_with_no_test_skips_checks_first(self):
        diff = GOOD_DIFF.split("diff --git a/tests")[0]
        record = audit_pr.audit(GOOD_BODY, diff, pr=4)
        self.assertIn("checks-before-prompts", record["skipped"])

    def test_a_pr_whose_checks_never_ran_or_never_finished_is_not_proven(self):
        def run(name, conclusion, status="completed"):
            return {"name": name, "status": status, "conclusion": conclusion}

        good = [run("lint", "success"), run("node-tests", "success")]
        cases = {
            "no GitHub checks ran": [],
            "node-tests cancelled": [run("lint", "success"), run("node-tests", "cancelled")],
            "python-tests failure": good + [run("python-tests", "failure")],
            "python-tests in_progress": good + [run("python-tests", None, "in_progress")],
        }
        for why, runs in cases.items():
            with self.subTest(why):
                record = audit_pr.audit(GOOD_BODY, GOOD_DIFF, pr=6, runs=runs)
                self.assertEqual(why, record["checks"])
                self.assertIn("proof-not-reading", record["skipped"])
        record = audit_pr.audit(GOOD_BODY, GOOD_DIFF, pr=6, runs=good)
        self.assertEqual(("passed", []), (record["checks"], record["skipped"]))
        # read from files, with no pull request to ask about
        self.assertEqual("not read", audit_pr.audit(GOOD_BODY, GOOD_DIFF)["checks"])


if __name__ == "__main__":
    unittest.main()
