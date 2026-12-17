export const defaults = {
  price: 0,
  volume: 0,
  cost: 0,
  overhead: 0,
  target: 50,
};
export const controls = {
  price: ["Selling price", -100, 100],
  volume: ["Sales volume", -100, 100],
  cost: ["Unit cost", -100, 100],
  overhead: ["Operating expenses", -100, 100],
  target: ["Target gross margin", 0, 99],
};

export function baseline(rows) {
  let revenue = 0,
    cost = 0,
    units = 0;
  for (const r of rows) {
    revenue += r.price * r.units;
    cost += r.cost * r.units;
    units += r.units;
  }
  return { revenue, cost, units };
}

// Input and output money is in paise. Round aggregate amounts, not each unit.
export function simulate(base, params, fixed) {
  const { price, volume, cost, overhead, target } = params;
  for (const [key, [, min, max]] of Object.entries(controls)) {
    if (
      !Number.isInteger(params[key]) ||
      params[key] < min ||
      params[key] > max
    )
      throw Error("Invalid " + key);
  }
  if (!Number.isSafeInteger(fixed) || fixed < 0)
    throw Error("Invalid operating expenses");
  const scale = (value, a, b = 0) =>
    Number((BigInt(value)*BigInt((100+a)*(100+b))+5000n)/10000n);
  const revenue = scale(base.revenue, price, volume);
  const cogs = scale(base.cost, cost, volume);
  const expenses = scale(fixed, overhead);
  const gross = revenue - cogs;
  const operating = gross - expenses;
  const margin = revenue ? (gross / revenue) * 100 : null;
  const units = (base.units * (100 + volume)) / 100;
  const contribution = BigInt(base.revenue)*BigInt(100+price)-BigInt(base.cost)*BigInt(100+cost)
  const ceiling=(n,d)=>Number((n+d-1n)/d)
  const breakEven=contribution>0n?ceiling(BigInt(expenses)*100n*BigInt(base.units),contribution):null
  const targetRevenue=units && cogs?ceiling(BigInt(cogs)*100n,BigInt(100-target)):null
  const extra =
    targetRevenue === null ? null : Math.max(0, targetRevenue - revenue);
  const safe = [
    revenue,
    cogs,
    expenses,
    gross,
    operating,
    breakEven,
    targetRevenue,
  ].every((n) => n === null || Number.isSafeInteger(n));
  return {
    revenue,
    cogs,
    expenses,
    gross,
    operating,
    margin,
    units,
    breakEven,
    extra,
    safe,
  };
}

export function interpret(question) {
  const q = question.toLowerCase().replace(/(\d)\s*%/g, "$1%");
  const values = { ...defaults };
  let count = 0;
  for (const clause of q.split(/,|\band\b|\bwhile\b|\bbut\b/)) {
    const percentages = clause.match(/[+-]?\d+(?:\.\d+)?%/g) || [];
    if (!percentages.length) continue;
    const fields = [
      ["target", /margin/],
      ["price", /price|pricing/],
      ["volume", /volume|units|sales(?! price)/],
      ["overhead", /operating|overhead|fixed/],
      ["cost", /unit cost|cogs|production cost/],
    ].filter(([, re]) => re.test(clause));
    if (percentages.length !== 1 || fields.length !== 1) return null;
    const key = fields[0][0];
    const n = parseFloat(percentages[0]);
    const decrease =
      /drop|fall|declin|decreas|down|cut|reduc|lower|discount|shrink/.test(
        clause,
      );
    const value = key !== "target" && decrease ? -Math.abs(n) : n;
    if (
      !Number.isInteger(value) ||
      value < controls[key][1] ||
      value > controls[key][2]
    )
      return null;
    values[key] = value;
    count++;
  }
  return count ? values : null;
}
