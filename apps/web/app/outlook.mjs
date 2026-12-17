import { formatValue } from "./insights.mjs"

const money = n => formatValue("revenue", Math.round(n))
const delta = n => (n > 0 ? "+" : n < 0 ? "-" : "") + money(Math.abs(n))
const day = 86400000
const iso = t => new Date(t).toISOString().slice(0,10)
const mean = values => values.reduce((a,b)=>a+b,0)/values.length

export function outlook(rows, question, prior){
  const forecast = /\b(forecast\w*|predict\w*|projected|outlook)\b/.test(question)
  const explain = /\b(why|explain|drivers?|caused|drove|driving)\b/.test(question)
    && /\b(profits?|revenue|sales|costs?)\b/.test(question)
  const follow = prior && /^(and |what about )?(profit|gross profit|sales|revenue|why|why is that)[?.! ]*$/.test(question)
  if ((!forecast && !explain && !follow) || /\b(if|assuming|document|policy)\b/.test(question)) return null
  const mode = forecast || (follow && prior==="forecast" && !question.includes("why")) ? "forecast" : "drivers"
  const reply = chat => ({chat, outlook:mode, shared:["local"]})
  if (!rows.length) return reply("Import a sales report to start.")
  if (/\b(month\w*|quarter\w*|year\w*|margin|units|tomorrow|yesterday|today|category|product|net profit)\b|\b(?!7\b)\d+\s*(days?|weeks?)\b/.test(question))
    return reply("I can forecast total revenue and gross profit for the next 7 days or explain changes between the last two 7-day periods.")
  const end = Math.max(...rows.map(r=>Date.parse(r.day)))
  const date = offset => iso(end + offset*day)
  const weeks = Array.from({length:12},()=>({days:new Set(),sales:0,cost:0}))
  const drivers = new Map()
  for (const r of rows){
    const i = Math.floor((end-Date.parse(r.day))/(7*day))
    if(i>=weeks.length) continue
    const w = weeks[i], sales = r.units*r.price, cost = r.units*r.cost
    w.days.add(r.day)
    w.sales += sales
    w.cost += cost
    if(i<2) drivers.set(r.product,(drivers.get(r.product)||0)+(i===0?1:-1)*(sales-cost))
  }
  let count = 0
  while(weeks[count]?.days.size===7) count++
  const need = mode==="forecast"?4:2
  if(count<need) return reply("I need "+need*7+" consecutive days ending "+date(0)+" for this analysis. Missing dates may mean incomplete records, so I don't count them as zero sales.")
  const [now,old] = weeks
  const profit = w => w.sales-w.cost
  if(mode==="drivers"){
    const sales = now.sales-old.sales, cost = now.cost-old.cost, change = sales-cost
    const ranked = [...drivers].sort((a,b)=>a[1]-b[1])
    const low = ranked[0], high = ranked.at(-1)
    const lines = [
      "All products · "+date(-6)+" to "+date(0)+" versus "+date(-13)+" to "+date(-7)+".",
      "Gross profit went from "+money(profit(old))+" to "+money(profit(now))+" ("+delta(change)+"). Revenue changed by "+delta(sales)+" and cost of goods by "+delta(cost)+".",
    ]
    if(low[1]<0) lines.push("Largest drag on profit: "+low[0]+" ("+delta(low[1])+"). Check its units sold, selling price and unit cost before changing prices.")
    if(high[1]>0) lines.push("Largest gain: "+high[0]+" ("+delta(high[1])+").")
    if(!low[1]&&!high[1]) lines.push("No product changed its gross profit.")
    return reply(lines.join("\n\n"))
  }
  // Each backtest uses only weeks older than its target.
  function estimate(metric, label){
    const series = weeks.slice(0,count).map(metric)
    const predict = i => mean(series.slice(i,i+3))
    const errors = series.slice(0,count-3).map((actual,i)=>Math.abs(actual-predict(i+1)))
    return label+": "+money(predict(0))+" · average absolute error "+money(mean(errors))+"."
  }
  return reply([
    "All products · "+date(1)+" to "+date(7),
    estimate(w=>w.sales,"Revenue"),estimate(profit,"Gross profit"),
    "Each estimate averages the latest 3 weeks ending "+date(0)+". Error measures how far earlier estimates missed actual totals across "+(count-3)+" weekly backtest(s). It is not a guaranteed range."+(count<7?" Limited history. Treat this as a rough baseline.":"")
  ].join("\n\n"))
}
