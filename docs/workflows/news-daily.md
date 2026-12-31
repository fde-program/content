# The News page's morning run

Each morning the brief feed is read, and whatever is new and good enough for the page arrives as a
**draft pull request** for a person to read and merge. Nothing reaches learners without that person.

**The schedule is off.** Nothing in this repository starts on its own. Turning it on is one step, at
the end of this page, and only the program owner can take it.

## What runs

```
node next/tools/news-daily.cjs --feed <today's feed> [--today YYYY-MM-DD] [--base dev] [--dry-run]
```

It does six things, and stops at the first that fails:

1. `next/tools/news-from-feed.cjs` narrows each feed item to the fields the page reads. Anything else,
   a private field included, is dropped here and never written to a file in this repository.
2. `next/tools/news-add.cjs` checks what is left against the page's own rules, and says what it refused
   and why. A story the page already carries is left alone.
3. If nothing is left, it stops: no branch, no commit, no pull request.
4. Otherwise it branches `claude/news-daily-<day>` off `origin/dev`, writes `next/news-data.js`, and
   saves the run's own report under `docs/pilot/proof/`.
5. It runs `node --test tests/next-news.test.cjs`. If that fails, nothing is committed and nothing is
   pushed: the change is left in the working tree, and the message says which branch it is on.
6. It commits, pushes that one branch, and opens a **draft** pull request into `dev`.

It never pushes to `main` or `dev`, and it refuses `--base main`.

### Running it twice is safe

`news-add.cjs` skips a story whose id the page already has, so a second run of the same feed adds
nothing and stops at step 3. Run it again after the feed grows and only the new stories move. If the
day's pull request is already open, the new stories join it rather than opening a second one.

### Stories to act on are already on top

`order()` in `next/news-rules.js` ranks `act_now` first and `lead()` picks an `act_now` story for the
top of the page, so the daily run does no ordering of its own.
`tests/next-news-tools.test.cjs:AC-NEWS-TOOLS-ALERTS` holds that to its word against the real data.

A louder look for alerts was drawn as a proposal and is **not built**. It is two pictures, outside this
repository, for the program owner to accept or decline before any page changes.

### A story a person refused stays refused

Without this, a story read against its sources and thrown out would be offered again every morning: it
is in the feed and not on the page, so nothing else would stop it. `next/news-held.json` is the list of
those ids. Each one holds an id, the day, and one sentence saying why, and nothing else: the file is
public by design and carries no story and nothing private.

When a person refuses a story in a draft, add it there in the same pull request, with the reason in
plain words. The run then says, every morning, that it skipped it and why.

### What it refuses, and what proves it

| It refuses | Proved by |
| --- | --- |
| Any field the page does not read, at any depth, including one hidden inside an allowed field | `AC-NEWS-TOOLS-PUBLIC` (both tests) |
| A story with no source a reader can open over https | `AC-NEWS-TOOLS-SOURCED` |
| A bad id, badge, date, date flag, lesson link or summary | `AC-NEWS-TOOLS a malformed story is refused` |
| Short words the page cannot draw | `AC-NEWS-TOOLS short words the page cannot draw` |
| Rewriting a story the page already carries | `AC-NEWS-TOOLS a story the page already carries is left alone` |
| Offering again a story a person read and refused | `AC-NEWS-TOOLS-HELD` |

Run them with `node --test tests/next-news-tools.test.cjs`.

## What the scheduled task has to do

The feed is private. A plain cron job cannot open it: only a Claude session with the
artifacts connector can. **That is the one part a script cannot do**, and it is why the morning run is a
scheduled Claude task rather than a cron line. The task runs on the subscription, so there is no paid
API and no key in this repository.

Prompt for the task:

> Read the daily brief feed, whose address is in the task's own settings and is not written down
> here, and save its JSON to `/tmp/news-feed.json`. Copy nothing else out of it.
> Then, in the repository, run:
>
>     node next/tools/news-daily.cjs --feed /tmp/news-feed.json
>
> Report exactly what it printed: how many stories went in, what it refused and why, and the pull
> request's link. Do not merge it, do not push to `main` or `dev`, and change nothing the command did
> not change. If it stops, report where it stopped and stop too.

### What turning it on needs from the program owner

1. A scheduled Claude task, daily, with the prompt above. **Nothing here creates it.**
2. The artifacts connector on in that task, or it cannot read the feed.
3. Permission for that session to push a branch and open a pull request. A session without it stops at
   step 6 with the commit on the branch, which is a safe place to stop but needs a person to finish.
4. A person who reads each draft against its sources before merging. The command checks that a story is
   well formed and sourced; it cannot check that a story is **true**.

## Checking it by hand

```
node next/tools/news-daily.cjs --feed <a feed file> --dry-run
```

A dry run reads the feed, says what would go in and what it refuses, and writes nothing.
