#!/usr/bin/env node
"use strict";
/* The morning run: today's brief feed becomes a draft pull request, or a clear failure. Nothing else.

     node next/tools/news-daily.cjs --feed <file> [--today YYYY-MM-DD] [--base dev] [--dry-run]

   --feed     today's feed, already saved to a file (see docs/workflows/news-daily.md: only a Claude
              session can reach the private feed, so the session saves it before calling this)
   --today    the day the feed was read; defaults to this machine's calendar day
   --base     the branch the pull request asks to merge into. dev by default. main is refused
   --dry-run  say what would happen and write nothing

   It is safe to run twice. A story already on the page is left alone, so a second run of the same
   feed adds nothing, makes no commit and opens no pull request. Run again after the feed grows and
   only the new stories move.

   It never pushes to main or dev. It pushes one branch, claude/news-daily-<day>, and opens a draft
   pull request from it. If the News tests fail, nothing is committed and nothing is pushed: the
   change is left in the working tree for a person to look at.

   What it refuses, and where: next/tools/news-from-feed.cjs keeps only the fields the page reads, so
   a private field cannot reach the repository; next/tools/news-add.cjs refuses a story with no
   source, a bad date, a lesson link that names no lesson, or short words the page cannot draw.
   tests/next-news-tools.test.cjs holds each of those refusals to its word. */

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const REPO = path.resolve(__dirname, "../..");
require(path.join(REPO, "next/news-rules.js"));
const N = globalThis.FDE_NEWS;

const git = (...args) => execFileSync("git", ["-C", REPO, ...args], { encoding: "utf8" }).trim();
const run = (cmd, ...args) => execFileSync(cmd, args, { cwd: REPO, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

/* news-add.cjs leaves with 2 when it refused a story, which is its ordinary day's work and not a
   failure: a feed almost always carries stories the page already has. Anything else is a failure. */
function adding(...args) {
  try {
    return run("node", "next/tools/news-add.cjs", ...args);
  } catch (e) {
    if (e.status === 2) return String(e.stdout || "").trim();
    throw e;
  }
}

function stop(why) {
  console.error("stopped: " + why);
  process.exit(1);
}

function main(argv) {
  const arg = (name, fallback) => { const i = argv.indexOf(name); return i < 0 ? fallback : argv[i + 1]; };
  const feed = arg("--feed");
  const today = arg("--today", N.today(new Date()));
  const base = arg("--base", "dev");
  const dry = argv.includes("--dry-run");
  if (!feed || !N.isDate(today)) stop("usage: node next/tools/news-daily.cjs --feed <file> [--today YYYY-MM-DD] [--base dev] [--dry-run]");
  // The base is judged first and on its own: the one refusal that must never wait on anything else.
  if (base === "main" || base === "master") stop("this never opens a pull request into main.");
  if (!fs.existsSync(feed)) stop(`no feed at ${feed}. The scheduled task saves it before calling this.`);

  const branch = `claude/news-daily-${today}`;
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "news-daily-"));
  process.on("exit", () => { try { fs.rmSync(scratch, { recursive: true, force: true }); } catch { /* nothing to clean */ } });
  const weeks = path.join(scratch, "weeks.json");

  // 1. The feed, narrowed to the fields the page reads.
  console.log(run("node", "next/tools/news-from-feed.cjs", "--feed", path.resolve(feed), "--out", weeks, "--today", today));

  // 2. What would go in, checked but not written.
  const dryRun = adding("--in", weeks, "--checked", today);
  console.log(dryRun);
  const added = Number((/^(\d+) added/m.exec(dryRun) || [])[1] || 0);
  if (!added) {
    console.log("\nNothing new in today's feed that the page can carry. No commit, no pull request.");
    return 0;
  }
  if (dry) {
    console.log("\nDry run: " + added + " stories would go in. Nothing was written.");
    return 0;
  }

  // 3. A branch of its own, off the base branch as the remote has it.
  if (git("status", "--porcelain")) stop("the working tree has changes of its own. Commit or put them aside first.");
  /* Where the person was before this ran. Every way out below puts them back, so a run that stops
     part way does not silently move their checkout to a branch they did not ask for. */
  const wasOn = git("rev-parse", "--abbrev-ref", "HEAD");
  const backToStart = () => { try { git("checkout", wasOn); } catch { /* said in the message below */ } };
  git("fetch", "origin", base);
  if (git("branch", "--list", branch)) git("checkout", branch);
  else git("checkout", "-b", branch, `origin/${base}`);
  if (git("rev-parse", "--abbrev-ref", "HEAD") !== branch) stop(`could not get onto ${branch}`);

  // 4. Write, and say what changed.
  const report = path.join(REPO, "docs/pilot/proof", "pr-" + branch.split("/").pop(), "news-add.json");
  fs.mkdirSync(path.dirname(report), { recursive: true });
  const applied = adding("--in", weeks, "--checked", today, "--apply", "--report", report);
  console.log(applied);
  /* The page's file, not the whole tree: the report beside it is written on every run, so a tree-wide
     check could never fire and a run that added nothing would still push a branch. The ids come from
     the same pass that wrote the file, so the commit's count can never describe a different run. */
  const ids = JSON.parse(fs.readFileSync(report, "utf8")).added;
  if (!ids.length || !git("status", "--porcelain", "next/news-data.js")) {
    console.log("\nThe second pass added nothing: the branch already has today's stories. No commit, no pull request.");
    return 0;
  }

  // 5. The page's own tests, before anything leaves this machine.
  try {
    run("node", "--test", "tests/next-news.test.cjs");
  } catch (e) {
    console.error(String(e.stdout || "") + String(e.stderr || ""));
    stop(`the News tests fail on what the feed added. Nothing was committed or pushed; the change is in the working tree on ${branch}, and you were on ${wasOn}.`);
  }

  // 6. Commit, push the branch, open a draft pull request.
  git("add", "next/news-data.js", path.relative(REPO, report));
  const count = `${ids.length} ${ids.length === 1 ? "story" : "stories"}`;
  const message = `feat(news): ${count} from the brief feed of ${today}\n\n` +
    ids.map((id) => "  " + id).join("\n") +
    `\n\nWritten by next/tools/news-daily.cjs. Every story was checked against the page's own rules\nbefore it went in; what it left out and why is in ${path.relative(REPO, report)}.\n` +
    "\nCo-Authored-By: Claude <noreply@anthropic.com>\n";
  git("commit", "-m", message);
  git("push", "-u", "origin", branch);

  /* The body is written in docs/workflows/news-daily-pr-body.md, not here: nothing under next/ may
     name an outside address (tests/next-shell.test.cjs), and the words are a person's to edit. */
  const body = fs.readFileSync(path.join(REPO, "docs/workflows/news-daily-pr-body.md"), "utf8")
    .replace(/^<!--[\s\S]*?-->\n/, "")
    .split("{{count}}").join(count)
    .split("{{day}}").join(today)
    .split("{{report}}").join(path.relative(REPO, report));
  try {
    console.log(run("gh", "pr", "create", "--draft", "--base", base, "--head", branch,
      "--title", `feat(news): ${count} from the brief feed of ${today}`, "--body", body));
    backToStart();
  } catch (e) {
    const open = (() => { try { return run("gh", "pr", "view", branch, "--json", "url", "--jq", ".url"); } catch { return ""; } })();
    if (open) { console.log("Today's pull request is already open and now carries the new stories: " + open); backToStart(); return 0; }
    console.error(String(e.stdout || "") + String(e.stderr || ""));
    backToStart();
    stop(`the branch is pushed, but no pull request was opened. Open one from ${branch} into ${base}, as a draft.`);
  }
  return 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
