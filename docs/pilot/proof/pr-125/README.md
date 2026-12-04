# Proof for claude/rewrite-w02d2 (PR 125)

Captured Dec 4 2026 in a cloud Claude Code session (no browser in it). Refreshed the same evening with pstack 0.15.51 installed from the `cursor-plugins` marketplace at aa9d1df, scope project.

- `red-green.txt`: the shared AC-CHECK-2 test for this day, failing on main with only this day's note copied in, then passing on this branch.
- `suites.txt`: both suites on this branch, before this proof commit (which adds only this folder).
- `builders.txt`: both builders' `--check`, and the content check for w02d2.
- `with-week2.txt`: both suites with all five Week 2 days merged together (captured before the fix bundles; not rerun).
- `verify-content.txt`: the verify-content skill's serve and doctor on this branch, and why drive could not run here.
- `audit.json`: `docs/pilot/audit_pr.py` on this branch's own diff (main...2c62958, proof folder left out) and PR body; pr set to 125 by hand, since the audit ran with --body and --diff.
