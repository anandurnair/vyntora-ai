import {baseline,simulate,controls,defaults} from "./simulation.mjs"
import {formatValue,analyze} from "./insights.mjs"

export function groupChats(turns,search=""){
 const chats=new Map()
 for(const turn of turns){
   if(!chats.has(turn.thread))chats.set(turn.thread,[])
   chats.get(turn.thread).push(turn)
 }
 return [...chats].filter(([,items])=>items.some(t=>(t.question+" "+(t.params.chat||"")).toLowerCase().includes(search.trim().toLowerCase())))
}

export function chatContext(turns,allowed=[]){
 // Only text previously exchanged with Gemini in this chat. Exclude workspace answers.
 return turns.filter(t=>t.params.chat&&t.engine?.startsWith("Gemini")&&!t.params.docs&&(!t.params.shared||t.params.shared.every(k=>allowed.includes(k))))
   .slice(0,4).reverse().map(t=>({question:t.question,answer:t.params.chat}))
}

export function restore(row){
 const {params,engine,thread,version}=row.response||{}
 if(version!==1||!params)return null
 return {id:row.id,thread:thread||"legacy",params,engine,question:row.question}
}

export function project(data,question,params){
 if(!params.scenario)return analyze(data,question,params)
 const {scenario,product}=params
 if(scenario.overhead || (scenario.target!=null && scenario.target!==defaults.target))
   return {summary:"Open Simulation to model operating expenses or a target margin."}
 const rows=product?data.filter(r=>r.product===product):data
 if(!rows.length)return {summary:"Import sales to run this scenario."}
 const base=baseline(rows)
 const before=simulate(base,defaults,0),after=simulate(base,scenario,0)
 if(!after.safe)return {summary:"These changes exceed the supported range. Try smaller percentages."}
 const changes=Object.keys(controls).filter(k=>scenario[k]!==defaults[k]).map(k=>controls[k][0]+" "+(k!=="target"&&scenario[k]>0?"+":"")+scenario[k]+"%")
 const figures=[["Revenue","revenue"],["Gross profit","gross"],["Gross margin","margin"]].map(([name,k])=>[name,...[before,after].map(r=>formatValue(k,r[k]))])
 const summary=(product||"All products")+" · Full report. "+changes.join(", ")+". "+figures.map(([name,a,b])=>name+" moves from "+a+" to "+b+".").join(" ")
 return {summary,figures,changes,scope:product?[product]:[]}
}

export function scenarioProduct(question,data,previous){
 const q=question.toLowerCase()
 const named=[...new Set(data.map(r=>r.product))].filter(name=>{
   const i=q.indexOf(name.toLowerCase())
   const word=/[\p{L}\p{N}]/u
   return i>=0&&!word.test(q[i-1]||"")&&!word.test(q[i+name.length]||"")
 })
 if(named.length>1)return null
 if(named.length===1)return named[0]
 if(/\b(its|that product|this product|that item)\b/.test(q)){
   const scope=previous?.report.scope
   if(scope?.length===1&&data.some(r=>r.product===scope[0]))return scope[0]
   if(previous?.params.group==="product"&&previous.params.rank)return previous.report.points?.[0]?.name||null
   return null
 }
 return named.length?null:""
}
