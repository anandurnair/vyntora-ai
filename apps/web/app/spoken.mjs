import { formatValue } from "./insights.mjs";
const terms = {
  ml: [
    "വരുമാനം",
    "മൊത്ത ലാഭം",
    "ലാഭവിഹിതം",
    "വിറ്റ എണ്ണം",
    "ഏറ്റവും കൂടുതൽ",
    "ഏറ്റവും കുറവ്",
    "മുൻ കാലയളവ്",
  ],
  hi: [
    "राजस्व",
    "सकल लाभ",
    "सकल मार्जिन",
    "बेची गई इकाइयाँ",
    "सबसे अधिक",
    "सबसे कम",
    "पिछली अवधि",
  ],
  ta: [
    "வருவாய்",
    "மொத்த லாபம்",
    "லாப விகிதம்",
    "விற்ற எண்ணிக்கை",
    "அதிகபட்சம்",
    "குறைந்தபட்சம்",
    "முந்தைய காலம்",
  ],
  manglish: [
    "Varumanam",
    "Motham laabham",
    "Gross margin",
    "Vitta units",
    "Ettavum kooduthal",
    "Ettavum kurav",
    "Mun kaalayalavu",
  ],
};
export function spokenSummary(turn) {
  if (!turn) return "";
  const { report, params, voiceTurn, evidence } = turn;
  const language = voiceTurn?.language;
  const t = terms[language];
  if (!t || !report.metric || report.total == null)
    return [report.summary, evidence?.answer].filter(Boolean).join(" ");
  const fmt = (n) => formatValue(report.metric, n);
  const label =
    t[["revenue", "profit", "margin", "units"].indexOf(report.metric)];
  const parts = [label + " " + fmt(report.total)];
  const first = report.points?.[0];
  if (first && params.rank && params.group !== "day")
    parts.push(
      t[params.lowest ? 5 : 4] + " " + first.name + " " + fmt(first.value),
    );
  if (report.previous != null) parts.push(t[6] + " " + fmt(report.previous));
  return parts.join(". ");
}
