// AC-ASKLINK-1..4: a lesson's "This week's client ask" opens that week on the lead page's Requirements tab,
// not the old client-delivery.html?w=N packet (coordinator follow-up after PRs 158-162, Dec 7).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const NEXT = path.join(__dirname, "..", "next");
const read = (f) => fs.readFileSync(path.join(NEXT, f), "utf8");
const lessons = fs.readdirSync(NEXT).filter((f) => /^w\d\dd\d\.html$/.test(f));

function lead(search, data) {
  const box = { CLIENT_LEAD: { projects: { insurance: {} }, weeks: { 1: { e: "insurance" }, 2: { e: "insurance" }, 3: { e: "insurance" } } } };
  vm.runInNewContext(read("client-lead.js"), box);
  return box.FDELeadWorkspace._test;
}

test("AC-ASKLINK-1: every lesson's client ask links its own week on the lead page's Requirements tab", () => {
  assert.ok(lessons.length >= 25, "found " + lessons.length + " lessons");
  for (const f of lessons) {
    const w = +f.slice(1, 3), s = read(f);
    const m = /class="lede-ask">[^\n]*?<a href="([^"]+)">/.exec(s);
    assert.ok(m, f + " has a client ask line");
    assert.equal(m[1], "client-lead.html?w=" + w + "#requirements", f);
    assert.doesNotMatch(s, /client-delivery\.html\?w=/, f + " still links the old packet");
  }
});

test("AC-ASKLINK-2: the builders write that link, so a rebuild keeps it", () => {
  assert.match(read("tools/build-lessons.cjs"), /'<a href="client-lead\.html\?w=' \+ week \+ '#requirements">/);
  assert.match(read("tools/build-w01d1.cjs"), /clientWeek1: "client-lead\.html\?w=1#requirements"/);
});

test("AC-ASKLINK-3: the lead page reads the week from its link and ignores anything else", () => {
  const t = lead();
  assert.equal(t.wantedWeek("?w=2"), 2);
  assert.equal(t.wantedWeek("?batch=2567&w=3"), 3);
  assert.equal(t.wantedWeek("?w=9"), 0, "a week the page has no data for");
  assert.equal(t.wantedWeek("?w=two"), 0);
  assert.equal(t.wantedWeek("?ww=2"), 0);
  assert.equal(t.wantedWeek(""), 0);
  assert.equal(t.wantedWeek(undefined), 0);
});

test("AC-ASKLINK-4: the linked week is shown only when it's open; a closed week falls back to the usual one", () => {
  const src = read("client-lead.js");
  assert.match(src, /S\.want = wantedWeek\(root\.location && root\.location\.search\);\n\s*S\.sel = ow\.indexOf\(S\.want\) >= 0 \? S\.want : Math\.max\.apply\(null, ow\);/, "signed out: open weeks only");
  assert.match(src, /if \(first\) S\.sel = S\.open\.indexOf\(S\.want\) >= 0 \? S\.want : cw;\n\s*else if \(S\.open\.indexOf\(S\.sel\) < 0\) S\.sel = cw;/, "signed in: first load honours the link within the learner's open weeks");
  assert.match(src, /else show\(NAMES\[hs\] \? hs : store\(KEYS\.tab\) \|\| "workspace"\);/, "#requirements still opens the tab");
  assert.match(src, /root\.location\.pathname \+ root\.location\.search \+ "#" \+ name/, "changing tab keeps ?w= in the address");
});
