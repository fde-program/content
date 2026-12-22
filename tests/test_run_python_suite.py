"""The GitHub run of the Python suite allows only the failures already listed."""
import unittest

from run_python_suite import read_known, verdict


class KnownFailures(unittest.TestCase):
    def test_a_failure_off_the_list_fails_the_run(self):
        self.assertEqual(verdict({"t.old", "t.new"}, set(), {"t.old"}), (["t.new"], []))

    def test_a_listed_test_that_passes_must_leave_the_list(self):
        self.assertEqual(verdict(set(), {"t.old"}, {"t.old"}), ([], ["t.old"]))

    def test_a_listed_test_that_was_skipped_changes_nothing(self):
        self.assertEqual(verdict(set(), {"t.other"}, {"t.old"}), ([], []))

    def test_notes_and_blank_lines_are_not_tests(self):
        self.assertEqual(read_known("# note\n\n t.old \n"), {"t.old"})


if __name__ == "__main__":
    unittest.main()
