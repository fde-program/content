#!/usr/bin/env python3
"""Audit one pilot PR against the seven principles and the proof rule.

Reads the PR body and its unified diff, and prints one JSON record. The
Friday report sums these records (docs/pilot/log.jsonl).

  python3 docs/pilot/audit_pr.py --pr 120 --append       # fetch with gh, add to the log
  python3 docs/pilot/audit_pr.py --body body.md --diff change.diff

A principle reads "followed", "skipped" (with the reason) or "check by hand"
when a file can't show it. The audit never decides quality; it shows whether
the method was used, so quality and adherence can be compared.
"""
import argparse
import datetime
import json
import os
import re
import subprocess
import sys

REPO = "fde-program/content"
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LOG = os.path.join(ROOT, "docs", "pilot", "log.jsonl")

CRITERION = re.compile(r"\bAC-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*\b")
PROOF_TOKEN = re.compile(
    r"`[^`]*[\w-]+\.[A-Za-z0-9]+(?::\d+(?:-\d+)?)?[^`]*`"  # `path.ext` or `path.ext:12`
    r"|https?://\S+"                                        # a link to a run, page or screenshot
    r"|\bRan \d+ tests?\b|#\s*pass\s+\d+|\b\d+ passed\b"   # test output quoted inline
    r"|\.(?:png|jpe?g|webp|txt|log)\b"                     # a captured artifact
)
SKIP_ADDED = re.compile(
    r"@unittest\.skip|unittest\.skip\(|\bskipTest\(|\b(?:it|test|describe)\.skip\(|\{\s*skip:\s*true"
    r"|\b(?:it|test|describe)\.todo\(|--no-verify"
)
BASELINE = re.compile(r"\bBASELINE\s*=\s*(\d+)")
SMALL_FILES, SMALL_LINES = 6, 400


def sections(body):
    """Split a markdown body into {lowercased H2 title: text}."""
    out, current = {}, None
    for line in body.splitlines():
        heading = re.match(r"^##\s+(.+?)\s*$", line)
        if heading:
            current = heading.group(1).strip().lower()
            out[current] = []
        elif current is not None:
            out[current].append(line)
    return {k: "\n".join(v).strip() for k, v in out.items()}


def claims(proof_text):
    """Each top-level bullet in Proof is a claim. A fenced block or indented
    lines under a bullet count as that claim's proof."""
    items, in_fence = [], False
    for line in proof_text.splitlines():
        if line.strip().startswith("```"):
            in_fence = not in_fence
            if items:
                items[-1] += "\n" + line
            continue
        if not in_fence and re.match(r"^[-*]\s+", line):
            items.append(line)
        elif items:
            items[-1] += "\n" + line
    return items


def has_proof(claim):
    return "```" in claim or bool(PROOF_TOKEN.search(claim))


def parse_diff(diff):
    files, added, removed = {}, [], []
    current = None
    for line in diff.splitlines():
        if line.startswith("diff --git "):
            current = line.split(" b/", 1)[-1]
            files[current] = {"added": 0, "removed": 0, "deleted": False, "new": False}
        elif current is None:
            continue
        elif line.startswith("deleted file mode"):
            files[current]["deleted"] = True
        elif line.startswith("new file mode"):
            files[current]["new"] = True
        elif line.startswith("+") and not line.startswith("+++"):
            files[current]["added"] += 1
            added.append((current, line[1:]))
        elif line.startswith("-") and not line.startswith("---"):
            files[current]["removed"] += 1
            removed.append((current, line[1:]))
    return files, added, removed


def is_test(path):
    return path.startswith("tests/") or path.endswith((".test.cjs", ".test.js")) or "/test_" in path


def is_code(path):
    return path.endswith((".html", ".js", ".cjs", ".mjs", ".css", ".py", ".json")) and not path.startswith(("docs/", ".github/"))


def checks_state(runs):
    """What GitHub's checks say about the PR's last commit. None ran (a branch older than checks.yml) and
    cancelled (out of time) both show no red cross on the PR, so they are named here."""
    if runs is None:
        return "not read"
    if not runs:
        return "no GitHub checks ran"
    bad = [f"{r['name']} {r['conclusion'] or r['status']}" for r in runs
           if r["conclusion"] not in ("success", "skipped", "neutral")]
    return ", ".join(bad) or "passed"


def audit(body, diff, pr=None, runs=None):
    sec = sections(body)
    files, added, removed = parse_diff(diff)
    code = [p for p in files if is_code(p) and not is_test(p)]
    tests = [p for p in files if is_test(p)]
    lines = sum(f["added"] + f["removed"] for f in files.values())
    principles, skipped = {}, []

    def mark(name, ok, why_not, unknown=False):
        principles[name] = "check by hand" if unknown else ("followed" if ok else "skipped: " + why_not)
        if not ok and not unknown:
            skipped.append(name)

    # 1. Checks before prompts: a code change brings a test that pins it.
    mark("checks-before-prompts", not code or bool(tests), "code changed with no test added or changed")

    # 2. Intent you can run: stated intent, and each criterion ID named in a test.
    intent = sec.get("intent", "")
    ids = sorted(set(CRITERION.findall(intent)))
    test_text = "\n".join(t for p, t in added if is_test(p))
    untested = [i for i in ids if i not in test_text]
    size = (re.search(r"Size:\s*([^\n]+)", intent) or [None, ""])[1].strip().lower()
    needs_ids = size.startswith(("feature", "brownfield"))
    mark(
        "intent-you-can-run",
        bool(intent) and (not needs_ids or (ids and not untested)),
        "no Intent section" if not intent else
        ("feature with no criterion IDs" if not ids else "criteria with no test: " + ", ".join(untested)),
    )

    # 3. Small slices.
    big = len(files) > SMALL_FILES or lines > SMALL_LINES
    has_spec = bool(re.search(r"\bspec\b", intent, re.I))
    mark("small-slices", not big or has_spec, f"{len(files)} files, {lines} lines, no slim spec linked")

    # 4. Proof, not reading: every claim carries its proof.
    proof_claims = claims(sec.get("proof", ""))
    unproven = [c.splitlines()[0][:120] for c in proof_claims if not has_proof(c)]
    checks = checks_state(runs)
    mark("proof-not-reading", bool(proof_claims) and not unproven and checks in ("passed", "not read"),
         "no Proof section" if not proof_claims else
         f"{len(unproven)} claim(s) without proof" if unproven else checks)

    # 5. Short judgment review: the reviewer's time and verdict live on GitHub.
    mark("short-judgment-review", True, "", unknown=True)

    # 6. People own the gates: nothing switched off to get green.
    # The audit's own code and fixtures name these markers on purpose.
    own = ("docs/pilot/audit_pr.py", "tests/test_pilot_audit.py")
    bypass = sorted({f"{p}: {t.strip()[:80]}" for p, t in added if SKIP_ADDED.search(t) and p not in own})
    old = {p: int(m.group(1)) for p, t in removed for m in [BASELINE.search(t)] if m}
    bypass += [f"{p}: ratchet BASELINE raised to {m.group(1)}" for p, t in added
               for m in [BASELINE.search(t)] if m and p in old and int(m.group(1)) > old[p]]
    bypass += [f"{p}: test file deleted" for p, f in files.items() if is_test(p) and f["deleted"]]
    bypass += [f"{p}: hook settings changed" for p in files if p.startswith(".claude/hooks") or p == ".claude/settings.json"]
    gate_note = sec.get("adherence", "")
    declared = bool(re.search(r"(?i)\b(skipped|bypass|no-verify|disabled)\b", gate_note))
    mark("people-own-the-gates", not bypass, "; ".join(bypass) + ("" if declared else " (not declared in Adherence)"))

    # 7. Know-how as shared skills: name the skills used; no private edited copies of pstack skills.
    skills_line = re.search(r"(?im)^[-*]?\s*Skills used:\s*(.+)$", gate_note)
    forks = [p for p in files if re.match(r"\.claude/skills/(?!verify-)[^/]+/SKILL\.md$", p)]
    mark("shared-skills", bool(skills_line) and not forks,
         "no 'Skills used:' line" if not skills_line else "edited skill copies: " + ", ".join(forks))

    return {
        "pr": pr,
        "audited": datetime.date.today().isoformat(),
        "size": size or "not stated",
        "files": len(files),
        "lines": lines,
        "criteria": ids,
        "claims": len(proof_claims),
        "claims_without_proof": len(unproven),
        "unproven": unproven,
        "checks": checks,
        "principles": principles,
        "skipped": skipped,
    }


def gh(path, accept=None):
    cmd = ["gh", "api", path]
    if accept:
        cmd += ["-H", f"Accept: {accept}"]
    return subprocess.run(cmd, check=True, capture_output=True, text=True).stdout


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--pr", type=int, help=f"PR number in {REPO}, fetched with gh api")
    ap.add_argument("--body", help="file holding the PR body")
    ap.add_argument("--diff", help="file holding the unified diff")
    ap.add_argument("--ref", help="branch or commit, when the PR has no number yet")
    ap.add_argument("--append", action="store_true", help=f"add the record to {os.path.relpath(LOG, ROOT)}")
    args = ap.parse_args(argv)
    if args.pr:
        pull = json.loads(gh(f"repos/{REPO}/pulls/{args.pr}"))
        body = pull.get("body") or ""
        runs = json.loads(gh(f"repos/{REPO}/commits/{pull['head']['sha']}/check-runs?per_page=100"))["check_runs"]
        diff = gh(f"repos/{REPO}/pulls/{args.pr}", "application/vnd.github.diff")
    elif args.body and args.diff:
        body, diff, runs = open(args.body).read(), open(args.diff).read(), None
    else:
        ap.error("give --pr, or --body and --diff")
    record = audit(body, diff, args.pr, runs)
    if args.ref:
        record["ref"] = args.ref
    print(json.dumps(record, indent=2))
    if args.append:
        with open(LOG, "a") as handle:
            handle.write(json.dumps(record) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
