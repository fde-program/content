#!/usr/bin/env python3
"""Stop hook: when the folder this session works in has changes, run both test
suites there before the agent may stop. A failure (exit 2) sends the tail of the
output back to the agent so it fixes the change instead of reporting it as done.

The folder is the git checkout around the session's current directory, not the
one the session was started from (CLAUDE_PROJECT_DIR): a session in a worktree
answers for that worktree. Worktrees kept under .claude/worktrees belong to
other work, so they are not a change to the folder that holds them. That also
means a session that edits a worktree while its current directory is outside it
is not checked there: change into the worktree first.

Skips when nothing changed, when the folder is gone or has no tests, and when
this stop was already continued by the hook once (stop_hook_active), so it can't loop.
"""
import json
import os
import subprocess
import sys


def git(folder, *args):
    run = subprocess.run(["git", *args], cwd=folder, capture_output=True, text=True)
    return run.stdout.strip() if run.returncode == 0 else ""


def main() -> int:
    try:
        event = json.load(sys.stdin)
    except ValueError:
        event = {}
    if event.get("stop_hook_active"):
        return 0
    folder = event.get("cwd") or os.getcwd()
    root = git(folder, "rev-parse", "--show-toplevel") if os.path.isdir(folder) else ""
    if not root or not os.path.isdir(os.path.join(root, "tests")):
        return 0
    if not git(root, "status", "--porcelain", "--", ".", ":(exclude).claude/worktrees"):
        return 0
    node_tests = sorted(
        os.path.join("tests", f) for f in os.listdir(os.path.join(root, "tests")) if f.endswith(".test.cjs")
    )
    for cmd in (["python3", "-m", "unittest", "discover", "-s", "tests"], ["node", "--test", *node_tests]):
        run = subprocess.run(cmd, cwd=root, capture_output=True, text=True)
        if run.returncode != 0:
            tail = "\n".join((run.stdout + run.stderr).splitlines()[-40:])
            behind = int(git(root, "rev-list", "--count", "HEAD..origin/main") or 0)
            old = (
                f"This folder is {behind} commit{'s' if behind > 1 else ''} behind origin/main, "
                "so check whether main already fixes this.\n" if behind else ""
            )
            print(
                f"Tests fail with your changes in {root}: {' '.join(cmd[:4])}\n{tail}\n{old}"
                "Fix the change, not the test. Never skip or delete a test to get green.",
                file=sys.stderr,
            )
            return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
