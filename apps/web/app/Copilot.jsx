"use client"
import {normalizeQuestion,lastAnalysis,canUseChat} from "./conversation.mjs"
import {Paged} from "./Pagination"
import {spokenSummary} from "./spoken.mjs"
import Voice from "./Voice"
import {useEffect, useRef, useState} from "react"
import {FileSpreadsheet, History, ArrowUpRight, TrendingUp, ChartNoAxesCombined, Percent, BookOpen, Sparkles, ArrowUp, Trash2, X} from "lucide-react"
import {db} from "./Workspace"
import {detect,localScenario,wantsScenario} from "./languages.mjs"
import {plan, analyze, formatValue} from "./insights.mjs"
import styles from "./Copilot.module.css"

const prompts=[
  "Which products have the highest margin?",
  "Compare profit over the last 30 days",
  "Show the revenue trend over 7 days"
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
  const [broken,fail]=useState(false)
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
    }).catch(()=>{if(!cancelled)fail(true)})
    return ()=>{cancelled=true;observer?.disconnect();chart?.dispose()}
  },[report,light])
  return <div>
    <h2>{report.caption}</h2>
    <div hidden={broken} className={styles.plot} ref={ref}/>
    <details open={broken||undefined}><summary>View figures</summary>
      <Paged compact items={report.points}>{page=>page.map(p=><div className={styles.line} key={p.name}><span>{p.name}</span><strong>{formatValue(report.metric,p.value)}</strong></div>)}</Paged>
    </details>
  </div>
}

export default function Copilot({data,workspace,batch,file,light,onSimulate,onImport}){
  const historyDialog=useRef(null)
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
    if(!question||pending||(!spoken&&form.current.querySelector("[data-capturing]")))return
    const normalized=normalizeQuestion(question)
    const hypothetical=wantsScenario(normalized)
    const previous=lastAnalysis(turns,current)
    const local=plan(question,previous?.params)
    setPending(true);setNotice("")
    const warnings=[]
    try{
      let suggestion={},engine="Local analysis"
      if(gemini&&!local.chat&&!(previous&&local.follow&&!hypothetical)){
        try{
          const {data:{session}}=await db.auth.getSession()
          if(!session)throw Error("Sign in again.")
          suggestion=await post("/planner",{question,kind:hypothetical?"scenario":"analysis"},{Authorization:"Bearer "+session.access_token})
          engine="Gemini · "+suggestion.model
          if(suggestion.scenario){
            onSimulate(suggestion.scenario.params,voiceTurn?.language||suggestion.scenario.language,engine,voiceTurn)
            return
          }
        }catch(e){warnings.push(e.message+" Using local analysis.")}
      }
      if(hypothetical){
        const params=localScenario(normalized)
        if(!params){setNotice("Please specify each percentage change or use Simulation.");return}
        onSimulate(params,voiceTurn?.language||detect(question),warnings.join(" ")||"Local analysis",voiceTurn)
        return
      }
      const params=plan(question,previous?.params,suggestion)
      if(!params.chat&&suggestion.chat&&!docs&&canUseChat(normalized,params)){
        params.chat=suggestion.chat
        params.metric=null
      }
      if(params.chat)engine=local.chat?"Vyntora":"Gemini · "+suggestion.model
      else if(docs)params.docs=true
      if(params.follow)params.scope=previous?.report.scope||[]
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
  const t=current
  return <div className={styles.wrap}>
    <div className={styles.top}>
      <span title={data.length?data[0].day+" – "+data.at(-1).day:undefined}><FileSpreadsheet/>{file||"No sales report"}</span>
      {!data.length&&onImport&&<button className="secondary" onClick={onImport}>Import sales</button>}
      {!!turns.length&&<button className="secondary" onClick={()=>historyDialog.current.showModal()}><History/> History</button>}
    </div>
    {pending&&<div className="loadingReport" role="status"><Sparkles/>{input?"Analyzing your question…":"Updating history…"}<i/><i/></div>}
    <div aria-live="polite">
      {current&&!pending&&<article className={styles.answer} key={t.id}>
        <div className={styles.line}><h2>{t.question}</h2><small>{t.engine}</small></div>
        {t.report.range&&<p>{t.report.range}</p>}
        <div className={styles.summary}><Sparkles/><div>{t.voiceTurn?.language&&t.voiceTurn.language!=="en"&&t.report.total!=null&&<p>{spokenSummary(t)}</p>}{t.report.summary}</div></div>
        {!!t.report.points?.length&&<Chart report={t.report} light={light}/>}
        {t.evidence&&<div className={styles.sources}>
          <h2>Workspace documents</h2>
          <p>{t.evidence.mode}</p>
          {t.evidence.answer} {t.evidence.source&&"["+t.evidence.source+"]"}
          {t.evidence.hits?.map((h,i)=><details key={i} open={i+1===t.evidence.source}>
            <summary>[{i+1}] {h.filename} · p. {h.page}</summary><p>{h.passage}</p>
          </details>)}
        </div>}
        {!t.params.chat&&<button className="secondary" onClick={()=>{draft(t.question)}}>Ask again</button>}
      </article>}
    </div>

    <div className={current?styles.dock:styles.start}>
      {!current&&!pending&&<div className={styles.intro}>
        <div className={styles.orb} aria-hidden="true"><Sparkles/></div>
        <h2>What would you like to <span>explore?</span></h2>
      </div>}
      <form className={styles.composer} onSubmit={submit} ref={form}>
        <textarea aria-label="Business question" placeholder={current?"Ask a follow-up…":"Ask about your business…"} rows={2}
          disabled={pending} value={input} maxLength={500} onChange={e=>setInput(e.target.value)}
          onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();form.current.requestSubmit()}}}/>

        <Voice workspace={workspace} limit={500} pending={pending} onQuestion={(text,token)=>submit(null,text,token)}
          tools={workspace&&<>
            <button type="button" aria-label="Include documents" aria-pressed={docs} onClick={()=>toggle(!docs)}><BookOpen/>Docs</button>
            <button type="button" aria-label="Gemini planner" aria-pressed={gemini} onClick={()=>enable(!gemini)}><Sparkles/>Gemini</button>
          </>}
          turn={current===turns[0]?current?.voiceTurn:undefined} reply={spokenSummary(current)}>
          <button aria-label="Ask" title="Ask" disabled={pending||!input.trim()}><ArrowUp/></button>
        </Voice>
        {gemini&&<small>Gemini receives your question only.</small>}
      </form>
      {notice&&<p className={styles.notice} role="status">{notice}</p>}
      {!data.length&&!current&&<p className={styles.blank}>{onImport?"Import sales for analytics or use Docs to search workspace files.":"Ask an editor to import sales, or use Docs to search workspace files."}</p>}
      {!!data.length&&!current&&!pending&&<div className={styles.ideas}>
        {prompts.slice(0,3).map((q,i)=>{
          const Icon=[Percent,ChartNoAxesCombined,TrendingUp][i]
          return <button key={q} onClick={()=>draft(q)}><Icon/>{q}<ArrowUpRight/></button>
        })}
      </div>}
    </div>
    <dialog ref={historyDialog} aria-label="Question history">
      <section><h2>Recent questions</h2><button className="close" aria-label="Close" onClick={()=>historyDialog.current.close()}><X/></button></section>
      <div className={styles.history}><Paged compact key={turns[0]?.id} items={turns}>{page=>page.map(item=><button key={item.id} aria-current={current===item} onClick={()=>{select(item.id);historyDialog.current.close();window.scrollTo(0,0)}}>{item.question}</button>)}</Paged></div>
      <button className="secondary" disabled={pending} onClick={()=>{historyDialog.current.close();confirm.current.showModal()}}><Trash2/> Clear history</button>
    </dialog>
    <dialog ref={confirm} aria-label="Clear conversation">
      <section><h2>Clear your history for this report?</h2><button className="close" aria-label="Close" onClick={()=>confirm.current.close()}><X/></button></section>
      <p>This removes all your saved questions for this report.</p>
      <footer><button className="secondary" onClick={()=>confirm.current.close()}>Cancel</button><button onClick={clear}>Clear history</button></footer>
    </dialog>
  </div>
}
