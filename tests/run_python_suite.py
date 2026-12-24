#!/usr/bin/env python3
"""Run the Python suite for GitHub, allowing only the failures in known_failures.txt.

  python3 tests/run_python_suite.py

A failure that is not on the list fails the run. So does a listed test that now
passes, so the list can only get shorter. Skipped tests count as neither, except
on GitHub, where a browser test skipped for want of Chrome fails the run.
"""
import os
import sys
import unittest
from pathlib import Path

TESTS = Path(__file__).resolve().parent
KNOWN = TESTS / "known_failures.txt"


class Result(unittest.TextTestResult):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.passed = set()

    def addSuccess(self, test):
        super().addSuccess(test)
        self.passed.add(test.id())


def verdict(failed, passed, known):
    """Return (new failures, listed tests that now pass)."""
    return sorted(failed - known), sorted((known & passed) - failed)


def missing_browser(skips, on_github):
    """Return the browser tests that did not run, from {test name: reason}. Only GitHub must have Chrome."""
    return sorted(name for name, reason in skips.items() if on_github and "chrome" in reason.lower())


def read_known(text):
    lines = (line.strip() for line in text.splitlines())
    return {line for line in lines if line and not line.startswith("#")}


def main():
    suite = unittest.defaultTestLoader.discover(str(TESTS))
    result = unittest.TextTestRunner(resultclass=Result).run(suite)
    failed = {getattr(test, "test_case", test).id() for test, _ in result.failures + result.errors}
    new, fixed = verdict(failed, result.passed, read_known(KNOWN.read_text(encoding="utf-8")))
    skips = {test.id(): reason for test, reason in result.skipped}
    unseen = missing_browser(skips, bool(os.environ.get("GITHUB_ACTIONS")))
    print(f"\n{result.testsRun} run, {len(failed)} failed, {len(result.skipped)} skipped, {len(new)} not on the known list")
    for name in new:
        print(f"NEW FAILURE  {name}")
    for name in fixed:
        print(f"NOW PASSES   {name}  (delete it from tests/known_failures.txt)")
    for name in unseen:
        print(f"NOT RUN      {name}  (this machine has no Chrome)")
    return 1 if new or fixed or unseen or not result.testsRun else 0


if __name__ == "__main__":
    sys.exit(main())
