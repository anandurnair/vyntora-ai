import {formatValue} from "./insights.mjs"

export function snapshot(rows){
  if(!rows.length)return null
  const products=new Map(), categories=new Set()
  let sales=0, gross=0, start=rows[0].day, end=start
  for(const r of rows){
    const revenue=r.price*r.units, profit=revenue-r.cost*r.units
    const p=products.get(r.product)||{name:r.product,revenue:0,profit:0}
    p.revenue+=revenue
    p.profit+=profit
    products.set(r.product,p)
    categories.add(r.category)
    sales+=revenue
    gross+=profit
    if(r.day<start)start=r.day
    if(r.day>end)end=r.day
  }
  const money=v=>formatValue("revenue",v)
  const leader=k=>{
    const p=[...products.values()].reduce((a,b)=>a[k]>=b[k]?a:b)
    return {name:p.name,amount:money(p[k])}
  }
  return {start,end,revenue:money(sales),grossProfit:money(gross),
    categories:[...categories].slice(0,6),topRevenue:leader("revenue"),topGrossProfit:leader("profit")}
}

export function topic(q,local,prior){
  if(local.docs||local.follow)return ""
  if(/\b(customers?|clients?|leads?|acquisition|marketing)\b/.test(q)&&!local.metric)return "customers"
  if(local.advice||/\b(improve|grow|scale|boost|advice|recommendations?|strategy|tips|suggestions?|what (do (you|we) sell|do you know about my business))\b/.test(q)&&!local.metric)return /pric/.test(q)?"pricing":/profit/.test(q)?"profit":"growth"
  return prior && /^(tell me more|go on|continue|how|what next|give me a plan)[?.!]*$/.test(q)?prior:""
}

export function advice(s,profile,focus,follow=false){
  const {audience,goal,industry}=profile
  const lead=s?.topRevenue.name, profitable=s?.topGrossProfit.name
  const intro=s? `**${s.start} – ${s.end}** · Revenue ${s.revenue} · Gross profit ${s.grossProfit}\n\n${lead} led revenue (${s.topRevenue.amount}). ${profitable} led gross profit (${s.topGrossProfit.amount}).`:""
  const audienceText=audience|| (industry?"potential buyers in "+industry:"potential buyers")
  const action=focus==="customers"?
    `Test a short demo of ${lead||"your main offer"} with ${audienceText}. Share it through two channels using separate links. After a week, compare cost per new paying customer. Which channels do you use today?`:
    focus==="pricing"||focus==="profit"?
    `Use Simulation to test a 5% price increase for ${profitable||"your main product"} alongside a 5% drop in units. Compare gross profit before changing prices.`:
    `Test a campaign for ${profitable||"your main offer"} aimed at ${audienceText}. Track gross profit after campaign costs alongside new customers. Would you like to focus on finding customers or improving profit?`
  return [!follow&&intro,goal&&"Your goal is "+goal+".",action].filter(Boolean).join("\n\n")
}
