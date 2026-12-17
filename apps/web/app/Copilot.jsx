"use client"
import {spokenSummary} from "./spoken.mjs"
import Voice from "./Voice"
import {useEffect, useRef, useState} from "react"
import {FileSpreadsheet, History, ArrowUpRight, Lightbulb, Sparkles, ArrowUp, Trash2, X} from "lucide-react"
import {db} from "./Workspace"
import {detect,localScenario,wantsScenario} from "./languages.mjs"
import {plan, analyze, formatValue} from "./insights.mjs"
import styles from "./Copilot.module.css"

const prompts=[
  "Which products have the highest margin?",
  "Compare profit over the last 30 days",
  "Show the revenue trend over 7 days",
  "Show revenue and find our sales target document"
]

async function post(path,body,headers={}){
  const res=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify(body)})
  const data=await res.json().catch(()=>null)
  if(!res.ok||data==null) throw Error(data?.error||data?.detail||"Service unavailable.")
  return data
}

async function evidence(w,question){
  if(!w)return {answer:"Switch to a signed-in workspace to search saved documents."}
  const query_vector=await post("/api/knowledge/query",{question})
  const {data,error}=await db.rpc("search_documents",{w,query_vector})
  if(error)throw Error(error.message)
  if(!data.length)return {answer:"No matching workspace passages."}
  const reply=await post("/api/knowledge/answer",{question,sources:data.map(d=>d.passage)})
  return {...reply,hits:data}
}

function Chart({report,light}){
  const ref=useRef(null)
  useEffect(()=>{
    let chart,observer,cancelled=false
    import("echarts").then(ec=>{
      if(cancelled)return
      const color=light?"#52637e":"#bfc9de"
      const trend=report.points.length>0&&report.caption.includes("by day")
      chart=ec.init(ref.current,null,{renderer:"svg"})
      chart.setOption({
        aria:{enabled:true},grid:{left:8,right:14,top:14,bottom:8,containLabel:true},
        tooltip:{trigger:"axis",renderMode:"richText",valueFormatter:v=>formatValue(report.metric,v)},
        xAxis:{type:"category",data:report.points.map(p=>p.name),axisLabel:{color,width:85,overflow:"truncate"}},
        yAxis:{type:"value",axisLabel:{color,formatter:v=>formatValue(report.metric,v)},splitLine:{lineStyle:{color:light?"#e1e7f0":"#394054"}}},
        series:[{type:trend?"line":"bar",barMaxWidth:44,showSymbol:report.points.length<12,
          itemStyle:{color:light?"#3159d9":"#a292ff"},data:report.points.map(p=>p.value)}]
      })
      observer=new ResizeObserver(()=>chart.resize())
      observer.observe(ref.current)
    })
    return ()=>{cancelled=true;observer?.disconnect();chart?.dispose()}
  },[report,light])
  return <div>
    <h2>{report.caption}</h2>
    <div className={styles.plot} ref={ref}/>
    <details><summary>View figures</summary>
      {report.points.map(p=><div className={styles.line} key={p.name}><span>{p.name}</span><strong>{formatValue(report.metric,p.value)}</strong></div>)}
    </details>
  </div>
}

export default function Copilot({data,workspace,batch,file,light,onSimulate}){
  const [selected,select]=useState(null)
  const [turns,setTurns]=useState([]),[input,setInput]=useState(""),[pending,setPending]=useState(false)
  const [notice,setNotice]=useState(""),[gemini,enable]=useState(false),[docs,toggle]=useState(false)
  const confirm=useRef(null),form=useRef(null)
  const saved=!!(workspace&&batch)
  useEffect(()=>{
    if(!saved)return
    let active=true
    setPending(true)
    db.from("copilot_turns").select("id,question,response").eq("workspace_id",workspace)
      .eq("report_id",batch).order("created_at",{ascending:false}).limit(20).then(({data:history,error})=>{
        if(!active)return
        if(error)setNotice("History unavailable. "+error.message)
        else setTurns(history.filter(t=>t.response?.version===1).map(t=>({
          id:t.id,question:t.question,params:t.response.params,engine:t.response.engine,
          report:analyze(data,t.question,t.response.params),
          evidence:t.response.params.docs?{answer:"Ask again to retrieve current document passages."}:null
        })))
        setPending(false)
      })
    return ()=>{active=false}
  },[workspace,batch,data,saved])

  async function submit(event,spoken,voiceTurn){
    event?.preventDefault()
    const question=(spoken||input).trim()
    if(spoken)setInput(spoken)
    if(!question||pending)return
    const hypothetical=wantsScenario(question)
    setPending(true);setNotice("")
    const warnings=[]
    try{
      let suggestion={},engine="Local analysis"
      if(gemini){
        try{
          const {data:{session}}=await db.auth.getSession()
          if(!session)throw Error("Sign in again.")
          suggestion=await post("/planner",{question,kind:hypothetical?"scenario":"analysis"},{Authorization:"Bearer "+session.access_token})
          engine="Gemini planner · "+suggestion.model
          if(suggestion.scenario){
            onSimulate(suggestion.scenario.params,voiceTurn?.language||suggestion.scenario.language,engine,voiceTurn)
            return
          }
        }catch(e){warnings.push(e.message+" Using local analysis.")}
      }
      if(hypothetical){
        const params=localScenario(question)
        if(!params){setNotice("Please specify each percentage change or use Simulation.");return}
        onSimulate(params,voiceTurn?.language||detect(question),warnings.join(" ")||"Local analysis",voiceTurn)
        return
      }
      const params=plan(question,turns[0]?.params,suggestion)
      if(docs)params.docs=true
      if(params.follow)params.scope=turns[0]?.report.scope||[]
      const report=analyze(data,question,params)
      let source=null
      if(params.docs){
        try{source=await evidence(workspace,question)}
        catch(e){source={answer:"Document search unavailable. "+e.message}}
      }
      const turn={voiceTurn,id:crypto.randomUUID(),question,params,engine,report,evidence:source}
      if(saved){
        const {error}=await db.from("copilot_turns").insert({workspace_id:workspace,report_id:batch,
          question,response:{version:1,params,engine}})
        if(error)warnings.push("Answer shown locally. History could not be saved.")
      }
      select(null)
      setTurns(old=>[turn,...old].slice(0,20))
      setInput("");setNotice(warnings.join(" "))
    }catch(e){setNotice(e.message)}
    finally{setPending(false)}
  }

  async function clear(){
    confirm.current.close()
    setPending(true)
    try{
      if(saved){
        const {error}=await db.from("copilot_turns").delete().eq("workspace_id",workspace).eq("report_id",batch)
        if(error)throw Error(error.message)
      }
      setTurns([]);setNotice("")
    }catch(e){setNotice(e.message)}
    finally{setPending(false)}
  }

  const current=turns.find(t=>t.id===selected)||turns[0]
  function draft(q){
    setInput(q)
    form.current.querySelector("textarea").focus()
  }
  return <div className={styles.wrap}>
   <div className={styles.column}>
    <article className={styles.compose}>
      <h2><Sparkles/> Ask about your business</h2>
      <form onSubmit={submit} ref={form}>
        <textarea aria-label="Business question" placeholder="Ask about sales, compare profits or try a pricing change…" rows={2}
          disabled={pending} value={input} maxLength={500} onChange={e=>setInput(e.target.value)}
          onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();form.current.requestSubmit()}}}/>
        <Voice workspace={workspace} limit={500} pending={pending} onQuestion={(text,token)=>submit(null,text,token)}
          turn={current===turns[0]?current?.voiceTurn:undefined} reply={spokenSummary(current)}>
          <button className={styles.send} disabled={pending||!input.trim()}>{pending?"Working…":"Ask"}<ArrowUp/></button>
        </Voice>
      </form>
      {workspace&&<div className={styles.actions}>
        <button type="button" aria-pressed={docs} onClick={()=>toggle(!docs)}>Include documents</button>
        <button type="button" aria-pressed={gemini} onClick={()=>enable(!gemini)}>Gemini planner</button>
      </div>}
      {gemini&&<p>Submitting sends your question to Google Gemini. Sales rows and retrieved passages stay out of the planner request.</p>}
      {notice&&<p role="status">{notice}</p>}
    </article>
    <div aria-live="polite">
      {current&&[current].map(t=><article className={styles.answer} key={t.id}>
        <div className={styles.line}><h2>{t.question}</h2><small>{t.engine}</small></div>
        {t.report.range&&<p>{t.report.range}</p>}
        <div className={styles.summary}>{t.voiceTurn?.language&&t.voiceTurn.language!=="en"&&t.report.total!=null&&<p>{spokenSummary(t)}</p>}{t.report.summary}</div>
        {!!t.report.points?.length&&<Chart report={t.report} light={light}/>}
        {t.evidence&&<div className={styles.sources}>
          <h2>Workspace documents</h2>
          <p>{t.evidence.mode}</p>
          {t.evidence.answer} {t.evidence.source&&"["+t.evidence.source+"]"}
          {t.evidence.hits?.map((h,i)=><details key={i} open={i+1===t.evidence.source}>
            <summary>[{i+1}] {h.filename} · p. {h.page}</summary><p>{h.passage}</p>
          </details>)}
        </div>}
        <button className="secondary" onClick={()=>{draft(t.question)}}>Ask again</button>
      </article>)}
    </div>
   </div>
   <div className={styles.column}>
    <article className={styles.report}>
      <h2><FileSpreadsheet/> Active report</h2>
      <strong>{file||(!workspace?"Nova Retail · Demo":"No sales report")}</strong>
      {!!data.length&&<p>{data[0].day} – {data.at(-1).day}</p>}
      <details><summary>How questions work</summary><p>Questions use the full report. Dates count back from the latest sale. Use exact product names. Follow-ups refer to the newest answer.</p></details>
    </article>
    <article className={styles.list}>
      <h2><Lightbulb/> Suggested questions</h2>
      {prompts.slice(0,workspace?4:3).map(q=><button key={q} disabled={pending} onClick={()=>draft(q)}>{q}<ArrowUpRight/></button>)}
    </article>
    {!!turns.length&&<article className={styles.list}>
      <h2><History/> Recent questions</h2>
      <p>{saved?"Private history · Latest 20":"Temporary conversation"}</p>
      <div className={styles.history}>{turns.map(t=><button key={t.id} aria-current={current===t} onClick={()=>{select(t.id);window.scrollTo(0,0)}}>{t.question}</button>)}</div>
      <button className={styles.clear} disabled={pending} onClick={()=>confirm.current.showModal()}><Trash2/> Clear history</button>
    </article>}
   </div>
    <dialog ref={confirm} aria-label="Clear conversation">
      <section><h2>Clear your history for this report?</h2><button className="close" aria-label="Close" onClick={()=>confirm.current.close()}><X/></button></section>
      <p>This removes all your saved questions for this report.</p>
      <footer><button className="secondary" onClick={()=>confirm.current.close()}>Cancel</button><button onClick={clear}>Clear history</button></footer>
    </dialog>
  </div>
}
