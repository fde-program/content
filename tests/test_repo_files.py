"""Tests read the repo's own files, never whatever else is in the folder.

Mistake class (pstack /correct): the old-name test counted a git-ignored
scratch page, so the Stop hook failed for days on work that was fine.
"""
import re
import subprocess
import tempfile
import unittest
from pathlib import Path

from repo_files import ROOT, repo_files

WHOLE_REPO = re.compile(r"os\.walk\(\s*(?:str\()?ROOT\b|\bROOT\.(?:rglob|walk)\(|\bROOT\.glob\(\s*[\"']\*\*")


class RepoFilesTest(unittest.TestCase):
    def names(self, git):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "scratch").mkdir()
            for name in ("page.html", "gone.html", "scratch/old.html"):
                (root / name).write_text("x", encoding="utf-8")
            if git:
                (root / ".gitignore").write_text("scratch/\n", encoding="utf-8")
                for args in (["init", "-q"], ["add", "gone.html"]):
                    subprocess.run(["git", *args], cwd=root, check=True)
            (root / "gone.html").unlink()
            return [path.relative_to(root).as_posix() for path in repo_files(root)]

    def test_new_files_count_and_ignored_or_deleted_ones_do_not(self):
        self.assertEqual(self.names(git=True), [".gitignore", "page.html"])

    def test_an_exported_copy_without_git_lists_everything(self):
        self.assertEqual(self.names(git=False), ["page.html", "scratch/old.html"])

    def test_no_test_walks_the_whole_folder_itself(self):
        walkers = [
            path.name for path in sorted((ROOT / "tests").glob("*.py"))
            if path != Path(__file__).resolve() and WHOLE_REPO.search(path.read_text(encoding="utf-8"))
        ]
        self.assertEqual(walkers, [], "use repo_files() from tests/repo_files.py")

    def test_the_rule_knows_each_way_to_walk_the_folder(self):
        for code in ("os.walk(ROOT)", "os.walk(str(ROOT))", 'ROOT.rglob("*")', 'ROOT.glob("**/*.html")', "ROOT.walk()"):
            self.assertRegex(code, WHOLE_REPO)
        for code in ('ROOT.glob("*.html")', '(ROOT / "weeks").rglob("*.html")', "os.walk(root)"):
            self.assertNotRegex(code, WHOLE_REPO)


if __name__ == "__main__":
    unittest.main()
