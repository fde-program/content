<!-- The body next/tools/news-daily.cjs gives each morning's draft pull request. It fills in {{count}},
     {{day}} and {{report}}; everything else is published as written here. Edit this file, not the tool.
     It lives beside the runbook because nothing under next/ may name an outside address
     (tests/next-shell.test.cjs: "no outside hosts and no network calls beyond same-folder files"). -->
## Intent

The brief feed of {{day}} carried {{count}} the News page did not have.
Size: feature
Criteria: AC-NEWS-CURRENT

## Proof

- `next/news-data.js` only. Every story was checked against the page's own rules by
  `next/tools/news-add.cjs` before it went in; what it refused and why is in `{{report}}`.
- `node --test tests/next-news.test.cjs` passed before this branch was pushed.
- Stories to act on sort to the top on their own: `order()` in `next/news-rules.js` ranks `act_now`
  first, so nothing here changes how the page is laid out.

## Adherence

- Skills used: the morning run, `docs/workflows/news-daily.md`
- Skipped or bypassed: nothing
- Not proven: that these stories are true. A person has to read each one against its own sources before
  this merges. If one does not hold up, add its id to `next/news-held.json` with the reason, in this
  same pull request, so tomorrow's run does not offer it again.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
