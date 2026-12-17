import {normalizeQuestion,conversation,businessHelp} from "./conversation.mjs"
const labels = {profit:"Gross profit", revenue:"Revenue", units:"Units sold", margin:"Gross margin"}
const dayMs = 86400000
const amount = new Intl.NumberFormat("en-IN",{maximumFractionDigits:2})
export function formatValue(metric,n){
  if(n == null) return "Unavailable"
  if(metric==="margin") return n.toFixed(1)+"%"
  if(metric==="units") return amount.format(n)
  return "₹"+amount.format(n/100)
}

export function plan(question,previous={},suggestion={}){
  const q=normalizeQuestion(question)
  const chat=conversation(question)
  if(chat)return {chat,metric:null,docs:false}
  const advice=businessHelp(question)
  if(advice)return {chat:suggestion.chat||advice,advice:true,metric:null,docs:false}
  const follow=/^(?:last \d+ days?|last (week|month)|for (the )?(last )?\d+ days?|what about|how about|which one|and |same |now |break |by |compare |instead|show (it|that)|why(?:[?!. ]*$| (?:did|is|was|are) (?:it|that|this|my|our|profit|sales|revenue|margin)\b))/.test(q)
  const base=follow?previous:{}
  const metric=/margin/.test(q)?"margin":/profit|earnings/.test(q)?"profit":/units|quantity|volume/.test(q)?"units":/revenue|sales|turnover|how (?:is|s) (?:my|our|the) business|business overview|business doing/.test(q)?"revenue":null
  const group=/categor/.test(q)?"category":/products?|item|sku/.test(q)?"product":/trend|daily|over time/.test(q)?"day":null
  const period=q.match(/\b(\d+)\s*days?\b/)
  const month=/last month|previous month/.test(q)
  const days=month?-1:period?Number(period[1]):/week/.test(q)?7:/all (time|dates)|entire report/.test(q)?0:
    /compare|prior|decline|drop|decreas|increas|change|growth|why/.test(q)?base.days||30:
    [0,7,30,90,-1].includes(suggestion.days)?suggestion.days:base.days??0
  const docs=/polic|contract|document|guideline|target|handbook|refund|warranty|terms/.test(q)||suggestion.documents===true
  const sales=!!(metric||group||Object.prototype.hasOwnProperty.call(labels,suggestion.metric)||base.metric||/best seller|performance/.test(q))
  return {
    follow, metric: sales ? metric||(Object.prototype.hasOwnProperty.call(labels,suggestion.metric)?suggestion.metric:base.metric||"revenue"):null,
    group:group||(["product","category","day"].includes(suggestion.group)?suggestion.group:base.group||"product"),
    days,docs,lowest:/lowest|bottom|least|worst/.test(q),
    rank:!!(group||/rank|top|best|worst|highest|lowest|least/.test(q)||base.rank||suggestion.rank),
    compare:/compare|prior|decline|drop|decreas|increas|change|growth|why/.test(q)
  }
}

function aggregate(rows,metric){
  let revenue=0,profit=0,units=0
  for(const r of rows){
    units+=r.units
    revenue+=r.units*r.price
    profit+=r.units*(r.price-r.cost)
  }
  return {revenue,profit,units,margin:revenue?100*profit/revenue:null}[metric]
}
function matches(q,name){
  const key=name.toLowerCase()
  const at=q.indexOf(key)
  return at>=0&&!/[\p{L}\p{N}]/u.test(q[at-1]||"")&&!/[\p{L}\p{N}]/u.test(q[at+key.length]||"")
}
const iso=t=>new Date(t).toISOString().slice(0,10)
export function analyze(data,question,p){
  if(p.chat)return {summary:p.chat}
  if(!p.metric)return {summary:p.docs?"":conversation(question)||"Could you clarify what you’d like to check? For example, “How did sales change last week?”"}
  if(!data.length)return {summary:"Import sales to analyze a report."}
  const {days,metric,group}=p
  if(![0,7,30,90,-1].includes(days)||/\b(20\d\d|yesterday|today|forecast|next month|last year|quarter)\b/i.test(question))
    return {summary:"Choose all dates, the last 7, 30 or 90 days, or last month relative to the report."}
  const end=Date.parse(data[data.length-1].day),first=Date.parse(data[0].day)
  let hi=end+dayMs,lo=days?hi-days*dayMs:first,prior=lo-days*dayMs
  if(days===-1){
    const d=new Date(end), y=d.getUTCFullYear(),m=d.getUTCMonth()
    hi=Date.UTC(y,m,1);lo=Date.UTC(y,m-1,1);prior=Date.UTC(y,m-2,1)
  }
  const q=question.toLowerCase()
  const names=[...new Set(data.flatMap(r=>[r.product,r.category]))]
    .filter(name=>matches(q,name)).sort((a,b)=>b.length-a.length)
  const filter=names.filter((name,i)=>!names.slice(0,i).some(x=>x.includes(name)))
  if(!filter.length&&p.follow&&p.scope)filter.push(...p.scope)
  const selected=data.filter(r=>!filter.length||filter.includes(r.product)||filter.includes(r.category))
  const rows=selected.filter(r=>Date.parse(r.day)>=lo&&Date.parse(r.day)<hi)
  const range=iso(Math.max(first,lo))+" – "+iso(hi-dayMs)+(filter.length?" · "+filter.join(", "):" · All products")
  if(!rows.length)return {summary:"No records for this period or selection."}
  const total=aggregate(rows,metric),fmt=n=>formatValue(metric,n)
  const groups=new Map()
  for(const r of rows){
    if(!groups.has(r[group]))groups.set(r[group],[])
    groups.get(r[group]).push(r)
  }
  const values=Array.from(groups,([name,list])=>({name,value:aggregate(list,metric)})).filter(x=>x.value!=null)
  if(group!=="day")values.sort((a,b)=>p.lowest?a.value-b.value:b.value-a.value)
  const points=group==="day"?values.slice(-90):values.slice(0,6)
  const lines=[labels[metric]+": "+fmt(total)+"."]
  if(points.length&&group!=="day"&&p.rank)
    lines.push((p.lowest?"Lowest":"Highest")+" "+labels[metric].toLowerCase()+": "+points[0].name+" ("+fmt(points[0].value)+").")
  let priorValue=null
  if(days&&total!=null){
    const previous=selected.filter(r=>Date.parse(r.day)>=prior&&Date.parse(r.day)<lo)
    const before=aggregate(previous,metric)
    if(first<=prior&&previous.length&&before!=null){
      priorValue=before
      const delta=total-before
      const change=metric==="margin"?Math.abs(delta).toFixed(1)+" percentage points":fmt(Math.abs(delta))
      lines.push("Prior period: "+fmt(before)+". "+(delta===0?"No change.":(delta>0?"Up ":"Down ")+change+"."))
      if(metric==="profit"&&delta<0){
        const revenueChange=aggregate(rows,"revenue")-aggregate(previous,"revenue")
        const costChange=revenueChange-delta
        lines.push("Revenue change: "+fmt(revenueChange)+". Cost of goods change: "+fmt(costChange)+".")
        lines.push(costChange>0?"Review unit costs and product mix before changing prices.":"Check whether lower volume or selling prices drove the decline.")
      }
    }else lines.push("Insufficient prior-period data for comparison.")
  }
  if(total===null)lines.push("Margin is undefined when revenue is zero.")
  if(!days&&p.compare)lines.push("Select a time window to compare periods.")
  if(metric==="profit"&&group==="product"){
    const loss=values.filter(v=>v.value<0).sort((a,b)=>a.value-b.value)[0]
    if(loss)lines.push("Review pricing and unit costs for "+loss.name+" ("+fmt(loss.value)+" gross profit).")
  }
  return {total,previous:priorValue,summary:lines.join(" "),scope:filter.slice(0,10),points,range,metric,caption:labels[metric]+" by "+group+(values.length>points.length?(group==="day"?" · latest 90 dates":" · first 6"):"")}
}
