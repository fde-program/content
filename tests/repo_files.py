"""The repo's own files: what git tracks, plus new files it doesn't ignore.

A test that walks the whole folder also counts scratch files and the worktrees
under .claude/, so it fails on one machine and passes on the next.
"""
import os
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def repo_files(root=ROOT):
    root = Path(root)
    if (root / ".git").exists():
        listed = subprocess.run(
            ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
            cwd=root, capture_output=True, text=True, check=True,
        ).stdout.split("\0")
        paths = {root / name for name in listed if name}
    else:  # an exported copy has only the repo's files
        paths = {Path(folder) / name for folder, _, names in os.walk(root) for name in names}
    return sorted(path for path in paths if path.is_file())
