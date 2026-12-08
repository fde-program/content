"""Week 2 Day 1 runner checks (next/runner/ex/w02d1/checks.py) grade each stage of the exercise right.
Runs with the built-in splitter copy, so it needs no network. The real package was checked in Pyodide by hand."""
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

NEXT = Path(__file__).resolve().parent.parent / "next" / "runner"
EX = NEXT / "ex" / "w02d1"


class RunnerW02D1(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        for f in ("chunking.toml", "ingest.py", "handbook.txt"):
            shutil.copy(EX / f, self.tmp / f)
        pkg = self.tmp / "langchain_text_splitters"
        pkg.mkdir()
        shutil.copy(NEXT / "py" / "standin_splitter.py", pkg / "__init__.py")
        sys.path.insert(0, str(self.tmp))
        sys.modules.pop("checks", None)
        sys.modules.pop("langchain_text_splitters", None)
        sys.path.insert(0, str(EX))
        import checks
        sys.path.remove(str(EX))
        checks.HOME = str(self.tmp)
        self.checks = checks

    def tearDown(self):
        sys.path.remove(str(self.tmp))
        shutil.rmtree(self.tmp)

    def edit(self, name, old, new):
        p = self.tmp / name
        text = p.read_text()
        self.assertIn(old, text)
        p.write_text(text.replace(old, new))

    def grade(self):
        r = json.loads(self.checks.run())
        return r, [c["ok"] for c in r["checks"]]

    def test_start_fails_overlap_config_and_fact(self):
        r, oks = self.grade()
        self.assertEqual(oks, [False, False, True, False])
        self.assertIn("starts in chunk 2 and ends in chunk 3", r["checks"][3]["detail"])

    def test_config_alone_is_not_enough(self):
        self.edit("chunking.toml", "chunk_overlap = 0", "chunk_overlap = 75")
        _, oks = self.grade()
        self.assertEqual(oks, [True, False, True, False])
        self.assertIn("chunk_overlap = 75", (self.tmp / "chunking.toml").read_text(), "probe restores the config")

    def test_both_todos_pass(self):
        self.edit("chunking.toml", "chunk_overlap = 0", "chunk_overlap = 75")
        self.edit("ingest.py", "chunk_overlap=0,  # TODO 2: read this from the config file, like chunk_size",
                  'chunk_overlap=cfg["chunk_overlap"],')
        r, oks = self.grade()
        self.assertEqual(oks, [True, True, True, True])
        self.assertTrue(r["passed"])

    def test_bad_overlap_reports_the_line(self):
        self.edit("chunking.toml", "chunk_overlap = 0", "chunk_overlap = 900")
        self.edit("ingest.py", "chunk_overlap=0,  # TODO 2: read this from the config file, like chunk_size",
                  'chunk_overlap=cfg["chunk_overlap"],')
        r, _ = self.grade()
        self.assertEqual(r["error"]["where"], "ingest.py, line 9")
        self.assertIn("ValueError", r["error"]["msg"])

    def test_preview_picks_the_whole_rule_only_with_overlap(self):
        q = "How long does a policyholder have to report water damage?"
        self.assertFalse(json.loads(self.checks.ask_preview(q))["whole"])
        self.edit("chunking.toml", "chunk_overlap = 0", "chunk_overlap = 75")
        self.edit("ingest.py", "chunk_overlap=0,  # TODO 2: read this from the config file, like chunk_size",
                  'chunk_overlap=cfg["chunk_overlap"],')
        self.assertTrue(json.loads(self.checks.ask_preview(q))["whole"])


if __name__ == "__main__":
    unittest.main()
