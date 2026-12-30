"""The hooks answer for the folder the session works in.

Mistake class (pstack /correct): the hook tested the folder the session was
started from. A session working in a worktree was told, turn after turn, about
failures in an old checkout it had not touched.
"""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HOOKS = Path(__file__).resolve().parents[1] / ".claude/hooks"
HOOK = HOOKS / "stop_tests.py"
PASSES = "import unittest\nclass T(unittest.TestCase):\n    def test_it(self): pass\n"
FAILS = PASSES.replace("pass\n", "self.fail('broken here')\n")
GIT_ENV = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}


def git(folder, *args):
    subprocess.run(
        ["git", "-c", "user.name=Test", "-c", "user.email=test@example.com", *args],
        cwd=folder, check=True, capture_output=True, env=GIT_ENV,
    )


class StopHook(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.started_in = Path(temp.name).resolve() / "main"
        (self.started_in / "tests").mkdir(parents=True)
        self.write(self.started_in, PASSES)
        (self.started_in / "tests/ok.test.cjs").write_text("require('node:test')('ok', () => {});\n")
        git(self.started_in, "init", "-q", "-b", "main")
        git(self.started_in, "add", ".")
        git(self.started_in, "commit", "-qm", "start")
        self.worktree = self.started_in / ".claude/worktrees/feature"
        git(self.started_in, "worktree", "add", "-q", "-b", "feature", str(self.worktree))

    def write(self, folder, text):
        (folder / "tests/test_it.py").write_text(text)

    def stop(self, cwd, **event):
        return subprocess.run(
            [sys.executable, str(HOOK)],
            input=json.dumps({"cwd": str(cwd), **event}), capture_output=True, text=True, cwd=self.started_in,
            env={**GIT_ENV, "CLAUDE_PROJECT_DIR": str(self.started_in)},
        )

    def test_a_broken_starting_folder_does_not_stop_work_in_a_worktree(self):
        self.write(self.started_in, FAILS)
        (self.worktree / "new.txt").write_text("a change")
        run = self.stop(self.worktree)
        self.assertEqual((run.returncode, run.stderr), (0, ""))

    def test_a_broken_worktree_is_caught_from_any_folder_inside_it(self):
        self.write(self.worktree, FAILS)
        run = self.stop(self.worktree / "tests")
        self.assertEqual(run.returncode, 2)
        self.assertIn("broken here", run.stderr)
        self.assertIn(str(self.worktree), run.stderr, "the message names the folder it tested")

    def test_other_sessions_worktrees_are_not_a_change(self):
        self.write(self.started_in, FAILS)
        git(self.started_in, "commit", "-qam", "already broken")
        self.assertEqual(self.stop(self.started_in).returncode, 0)
        (self.started_in / "new.txt").write_text("a change")
        self.assertEqual(self.stop(self.started_in).returncode, 2)

    def test_a_folder_behind_main_says_so(self):
        git(self.started_in, "commit", "-q", "--allow-empty", "-m", "newer")
        git(self.started_in, "update-ref", "refs/remotes/origin/main", "HEAD")
        self.write(self.worktree, FAILS)
        self.assertIn("1 commit behind origin/main", self.stop(self.worktree).stderr)

    def test_it_runs_once_and_only_where_there_are_suites(self):
        self.write(self.worktree, FAILS)
        self.assertEqual(self.stop(self.worktree, stop_hook_active=True).returncode, 0)
        with tempfile.TemporaryDirectory() as elsewhere:
            self.assertEqual(self.stop(elsewhere).returncode, 0)
        gone = self.stop(elsewhere)
        self.assertEqual((gone.returncode, gone.stderr), (0, ""), "a folder that was deleted")

    def test_a_failing_node_test_stops_too(self):
        (self.worktree / "tests/ok.test.cjs").write_text("require('node:test')('no', () => { throw new Error('node broke'); });\n")
        run = self.stop(self.worktree)
        self.assertEqual(run.returncode, 2)
        self.assertIn("node broke", run.stderr)


class GuardGenerated(unittest.TestCase):
    def edit(self, path, cwd="/work/main"):
        return subprocess.run(
            [sys.executable, str(HOOKS / "guard_generated.py")],
            input=json.dumps({"cwd": cwd, "tool_input": {"file_path": path}}), capture_output=True, text=True,
            env={**GIT_ENV, "CLAUDE_PROJECT_DIR": "/work/main"},
        ).returncode

    def test_the_generated_index_is_guarded_in_every_checkout(self):
        index = "brief-pipeline/data/index.json"
        self.assertEqual(self.edit("/work/main/" + index), 2)
        self.assertEqual(self.edit("/work/main/.claude/worktrees/feature/" + index), 2)
        self.assertEqual(self.edit(index), 2)
        self.assertEqual(self.edit("/work/main/brief-pipeline/data/2026-W49.json"), 0)


if __name__ == "__main__":
    unittest.main()
