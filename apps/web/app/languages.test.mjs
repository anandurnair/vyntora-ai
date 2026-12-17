import assert from "node:assert/strict";
import {
  detect,
  localScenario,
  wantsScenario,
  validatePlan,
} from "./languages.mjs";
import { defaults } from "./simulation.mjs";
for (const [language, question] of [
  ["en", "What happens if I increase prices by 10%?"],
  ["ml", "വില 10% കൂട്ടിയാൽ എന്ത് സംഭവിക്കും?"],
  ["manglish", "Price 10% koottiyal enthu sambhavikkum?"],
  ["hi", "अगर मैं कीमत १०% बढ़ाऊं तो क्या होगा?"],
  ["ta", "விலையை 10% அதிகரித்தால் என்ன ஆகும்?"],
]) {
  assert.equal(detect(question), language);
  assert.ok(wantsScenario(question), question);
  assert.deepEqual(
    localScenario(question),
    { ...defaults, price: 10 },
    question,
  );
}
for (const question of [
  "Price 10% kurachaal",
  "വില 10% കുറച്ചാൽ",
  "कीमत 10% घटाएं",
  "விலை 10% குறைந்தால்",
])
  assert.equal(localScenario(question)?.price, -10, question);
assert.equal(validatePlan({ language: "ml", price: 10 }, "10% and 15%"), null);
assert.equal(validatePlan({ language: "en", price: 101 }, "101%"), null);
assert.equal(validatePlan({ language: "ta", price: 1.5 }, "1.5%"), null);
console.log("Language checks passed");
assert.equal(
  validatePlan({ language: "ml", price: 10 }, "വില 10% കുറച്ചാൽ"),
  null,
);
for (const q of [
  "Price 10% koottiyal sales 5% kurayum",
  "വില 10% കൂട്ടിയാൽ വിൽപ്പന 5% കുറഞ്ഞാൽ",
  "कीमत 10% बढ़ाएं और बिक्री 5% घटाएं",
  "விலை 10% அதிகரித்து மற்றும் விற்பனை 5% குறைந்தால்",
])
  assert.deepEqual(localScenario(q), { ...defaults, price: 10, volume: -5 }, q);
