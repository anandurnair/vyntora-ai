import assert from "node:assert/strict";
import { plan, analyze } from "./insights.mjs";
import {
  lastAnalysis,
  normalizeQuestion,
  canUseChat,
} from "./conversation.mjs";
import { localScenario } from "./languages.mjs";

for (const text of [
  "hey",
  "Hey!!",
  "hlo",
  "thanks bro",
  "how are you?",
  "What is gross margin?",
  "നമസ്കാരം",
]) {
  const p = plan(text);
  assert.ok(p.chat, text);
  assert.equal(p.metric, null);
  assert.equal(
    analyze([], text, JSON.parse(JSON.stringify(p))).summary,
    p.chat,
  );
}
const rows = [
  {
    product: "Arc",
    category: "Audio",
    day: "2026-06-01",
    units: 4,
    price: 10000,
    cost: 5000,
  },
];
assert.equal(
  analyze(rows, "wat is my revnue", plan("wat is my revnue")).total,
  40000,
);
assert.equal(plan("hey, show my proft").metric, "profit");
assert.equal(plan("how is my bussiness doing").metric, "revenue");
assert.equal(
  localScenario(normalizeQuestion("what if i increse price by 10%")).price,
  10,
);
const previous = { params: plan("profit for Arc") };
const thanks = { params: plan("thanks") };
const context = lastAnalysis([thanks, previous], thanks);
assert.equal(plan("wat abt last 7 dyas?", context.params).metric, "profit");
assert.equal(plan("wat abt last 7 dyas?", context.params).days, 7);
assert.equal(
  canUseChat("what is my revenue", plan("what is my revenue")),
  false,
);
assert.equal(plan("why is the sky blue?", previous.params).metric, null);
console.log("Conversation checks passed");
