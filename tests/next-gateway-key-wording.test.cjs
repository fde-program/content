"use strict";
// From Week 2 the model key is the one FDE gateway key a learner makes under Model key (Charles, Dec 15: "Fix the updates").
// Week 1 text keeps the trainer's hand-out Bedrock key, because that is what Week 1 used.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const OLD_W2 = "Model access stays as in Week 1";
const NEW_W2 = "From Week 2 your code reaches Claude and Titan embeddings with one FDE gateway key, which you make under Model key in your account menu.";

test("AC-WORD-1: the Week 2 brief names the FDE gateway key, in the data and the Watch item", () => {
  for (const f of ["next/client-delivery-data.js", "next/client-lead.html"]) {
    const s = read(f);
    assert.ok(!s.includes(OLD_W2), f + " still says Week 1 access");
    assert.ok(s.includes(NEW_W2), f + " names the gateway key");
  }
});

test("AC-WORD-2: the Model key .env card says both lines hold the same fdeg_ key", () => {
  const s = read("next/model-key.js");
  assert.ok(!s.includes("boto3 reads the third"));
  assert.match(s, /Both key lines hold the same fdeg_ key\. AWS_BEARER_TOKEN_BEDROCK is only the name boto3 looks for/);
  assert.match(s, /It isn't a Bedrock key, and every call still goes through the FDE gateway\./);
});

test("AC-WORD-3: Juniper Vale model access keeps Week 1 and adds the Week 2 gateway key, board and list alike", () => {
  const board = read("next/board/specs/jv-architecture.js");
  const list = read("next/client-lead.html");
  const block = "Week 1: no key on Day 1, then a short-lived Amazon Bedrock key from the trainer Tuesday to Friday. From Week 2, one FDE gateway key that each learner makes under Model key.";
  const step = "from Week 2, one FDE gateway key from Model key, kept in an environment variable";
  for (const s of [board, list]) {
    assert.ok(s.includes(block));
    assert.ok(s.includes(step));
    assert.ok(!s.includes("Day 1 has no model key. Tuesday to Friday the trainer hands each learner"));
  }
});

test("AC-WORD-4: the Model key page names no fixed spend or 'see again', since keys show once and limits come from the server", () => {
  const s = read("next/model-key.html");
  assert.ok(!s.includes("up to $2 a day"));
  assert.ok(!s.includes("see again"));
  assert.doesNotMatch(s, /\$\d/);
  assert.ok(s.includes("Your own code uses it to reach Claude, Nova and Titan."));
});
