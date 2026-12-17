import assert from "node:assert/strict";
import { simulate, baseline, defaults, interpret } from "./simulation.mjs";
const base = baseline([{ price: 100000, cost: 70000, units: 1000 }]);
const run = (params = {}, fixed = 0) =>
  simulate(base, { ...defaults, ...params }, fixed);
const proposal = interpret(
  "What if I increase prices by 10% and sales volume drops by 5%?",
);
assert.equal(proposal.volume, -5);
assert.equal(run(proposal).revenue, 104500000);
assert.equal(run(proposal).gross, 38000000);
assert.equal(run().extra, 40000000);
assert.equal(run({}, 3000000).breakEven, 100);
assert.equal(run({ volume: -100 }).margin, null);
assert.equal(run({ price: -100 }).breakEven, null);
assert.equal(run({ cost: 100 }).gross, -40000000);
assert.equal(run({ overhead: 20 }, 1000000).operating, 28800000);
assert.equal(run({ overhead: 20 }, 1000000).gross, 30000000);
assert.equal(interpret("What if sales drop by 101%?"), null);
assert.equal(
  interpret(
    "How much additional revenue do I need to achieve a 50% gross margin?",
  ).target,
  50,
);
assert.equal(
  interpret("What if operating costs increase by 20%?").overhead,
  20,
);
assert.equal(run({ volume: 50 }).margin, run().margin);
assert.equal(run({ price: 50 }).extra, 0);
console.log("Simulation checks passed");
