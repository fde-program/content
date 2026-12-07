// AC-CHATORDER-1..2: the lead's reply sits under the message it answers (Charles, Dec 7: "the reply shows above my message").
// The service gives a learner's chat message and the lead's reply the same time (fde-backend src/leads/graph.js, rt.now),
// and the list it returns can hold them in either order.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
function lead() { const box = {}; vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "next", "client-lead.js"), "utf8"), box); return box.FDELeadWorkspace._test; }
const T = new Date(2026, 11, 7, 10, 0).getTime();

test("AC-CHATORDER-1: a reply stamped with the same time as the question shows under it", () => {
  const t = lead();
  const sent = [
    { id: "q1", channel: "chat", sender: "lead", body: "Welcome", at: T - 60000 },
    { id: "r2", channel: "chat", sender: "lead", body: "Good question, here's what I know", at: T },
    { id: "q2", channel: "chat", sender: "learner", body: "What does the placeholder summary do?", at: T },
  ];
  const ids = [];
  for (const it of t.groupChat(sent, T)) if (it.type === "group") for (const m of it.msgs) ids.push(m.id);
  assert.deepEqual(ids, ["q1", "q2", "r2"], "oldest first, and the learner's message before the reply it got");
});

test("AC-CHATORDER-2: a fallback note at the same time also sits under the learner's message", () => {
  const t = lead();
  const items = t.groupChat([
    { id: "s1", channel: "chat", sender: "system", body: "Dana is unavailable", at: T },
    { id: "q1", channel: "chat", sender: "learner", body: "Hi Dana", at: T },
  ], T);
  const order = [...items].filter((i) => i.type !== "day").map((i) => (i.type === "note" ? i.m.id : i.msgs[0].id));
  assert.deepEqual(order, ["q1", "s1"]);
});
