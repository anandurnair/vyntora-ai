import { defaults, controls, interpret } from "./simulation.mjs";

export const languages = {
  en: [
    "English",
    "Projected revenue",
    "Gross profit",
    "Gross margin",
    "Check the percentage and direction of each change.",
  ],
  ml: [
    "Malayalam",
    "പ്രതീക്ഷിക്കുന്ന വരുമാനം",
    "മൊത്ത ലാഭം",
    "മൊത്ത ലാഭവിഹിതം",
    "ഓരോ മാറ്റത്തിന്റെയും ശതമാനവും ദിശയും പരിശോധിക്കുക.",
  ],
  manglish: [
    "Malayalam in Latin letters (Manglish)",
    "Pratheekshikkunna varumanam",
    "Motham laabham",
    "Gross margin",
    "Oro maattavum shathamaanavum parishodhikkuka.",
  ],
  hi: [
    "Hindi",
    "अनुमानित राजस्व",
    "सकल लाभ",
    "सकल मार्जिन",
    "हर बदलाव का प्रतिशत और दिशा जाँचें।",
  ],
  ta: [
    "Tamil",
    "எதிர்பார்க்கப்படும் வருவாய்",
    "மொத்த லாபம்",
    "மொத்த லாப விகிதம்",
    "ஒவ்வொரு மாற்றத்தின் சதவீதத்தையும் திசையையும் சரிபார்க்கவும்.",
  ],
};
export function detect(q) {
  if (/[\u0d00-\u0d7f]/.test(q)) return "ml";
  if (/[\u0900-\u097f]/.test(q)) return "hi";
  if (/[\u0b80-\u0bff]/.test(q)) return "ta";
  return /koott|kootiy|kurach|kuray|koodiy|sambhav|entha|enthu|vil(a|ay)|chelav/i.test(
    q,
  )
    ? "manglish"
    : "en";
}
export function normalize(q) {
  return q
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[०-९൦-൯௦-௯]/g, (d) => String((d.charCodeAt(0) % 16) - 6))
    .replace(/प्रतिशत|ശതമാനം|சதவீதம்|shathamanam|percent(?:age)?/g, "%")
    .replace(
      /പ്രവർത്തന ചെലവ്|परिचालन खर्च|संचालन लागत|இயக்கச் செலவு|pravarthana chelav\w*/g,
      " overhead ",
    )
    .replace(/യൂണിറ്റ് ചെലവ്|इकाई लागत|அலகு செலவு/g, " unit cost ")
    .replace(/മാർജിൻ|മാർജിന്|मार्जिन|லாப விகிதம்/g, " margin ")
    .replace(/കൂടാതെ/g, " and ")
    .replace(/വില്പന|vilpana/g, " volume ")
    .replace(
      /വില[^\s\d%]*|कीमत[^\s\d%]*|दाम|விலை[^\s\d%]*|\bvila\w*/g,
      " price ",
    )
    .replace(/വിൽപ്പന|വില്പന|വിൽപന|बिक्री|விற்பனை|vilpana/g, " volume ")
    .replace(
      /കുറ[യചവഞ][^\s\d%]*|घट[^\s\d%]*|कम\s|गिर[^\s\d%]*|குறை[^\s\d%]*|kurach\w*|kuray\w*|kurav\w*/g,
      " decrease ",
    )
    .replace(
      /കൂട്ട[^\s\d%]*|കൂട[^\s\d%]*|बढ़[^\s\d%]*|அதிகரி[^\s\d%]*|உயர்[^\s\d%]*|koott?\w*|koodiy\w*/g,
      " increase ",
    )
    .replace(/और|மற்றும்|\bpinne\b/g, " and ")
    .replace(
      /(%\s*(?:increase|decrease))\s+(?=price|volume|sales|unit cost|overhead)/g,
      "$1 and ",
    );
}
export function localScenario(q) {
  const text = normalize(q);
  if (
    /\d\s*%/.test(text) &&
    !/(?:margin|increase|raise|higher|rise|up\b|grow|drop|fall|declin|decreas|down|cut|reduc|lower|discount|shrink|[+-]\s*\d)/.test(
      text,
    )
  )
    return null;
  const result = interpret(text);
  if (!result) return null;
  const percentages = text.match(/%/g) || [];
  if (
    percentages.length > 1 &&
    Object.keys(defaults).filter((k) => result[k] !== defaults[k]).length !==
      percentages.length
  )
    return null;
  return result;
}
export function wantsScenario(q) {
  const text = normalize(q);
  return (
    text.includes("%") &&
    /what if|simulate|increas|raise|rise|cut|decreas|target|achieve|drop|fall|reduce|lower|[+-]\d/.test(
      text,
    )
  );
}
export function validatePlan(args, q) {
  const { language, ...changes } = args;
  if (!Object.hasOwn(languages, language) || !Object.keys(changes).length)
    return null;
  for (const [field, value] of Object.entries(changes)) {
    if (
      !Object.hasOwn(controls, field) ||
      !Number.isInteger(value) ||
      value < controls[field][1] ||
      value > controls[field][2]
    )
      return null;
  }
  // Do not invent numeric changes or discard a second percentage.
  const numbers = [...normalize(q).matchAll(/[+-]?\d+(?:\.\d+)?\s*%/g)]
    .map((m) => Math.abs(parseFloat(m[0])))
    .sort();
  if (
    numbers.length &&
    JSON.stringify(numbers) !==
      JSON.stringify(Object.values(changes).map(Math.abs).sort())
  )
    return null;
  const params = { ...defaults, ...changes };
  const local = localScenario(q);
  if (local && Object.keys(defaults).some((k) => params[k] !== local[k]))
    return null;
  return { language, params };
}
