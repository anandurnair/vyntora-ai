import React,{useState as state} from "../web/node_modules/react"
import {createRoot} from "../web/node_modules/react-dom/client"
import {ArrowRight,ArrowUpRight,ArrowUp,ArrowDown,Play,Sparkles,ChartNoAxesCombined,SlidersHorizontal,Layers,Mic,ShieldCheck,LayoutDashboard,Package,CalendarDays,ChevronDown,Menu,X,RotateCcw,BookOpen,Users,Lock,Check,Upload,MousePointerClick,TrendingUp,Store} from "../web/node_modules/lucide-react"
import {baseline,simulate,defaults} from "../web/app/simulation.mjs"
import {analyze,plan,formatValue} from "../web/app/insights.mjs"
const demo=location.pathname.startsWith("/demo")
const beta="https://vyntora-rglxg8zqq-anandurnair20-3645.vercel.app"
const products=[["Arc headphones",3490,1930],["Orbit watch",4490,2250],["Beam lamp",1890,960],["Halo speaker",2690,1590]]
const rows=Array.from({length:60},(_,i)=>products.map(([product,p,c],j)=>({
 product,price:p*100,cost:c*100,category:["Audio","Wearables","Lighting","Audio"][j],day:new Date(Date.UTC(2026,5,i-29)).toISOString().slice(0,10),
 units:Math.max(1,Math.round((10-j*1.9)*(0.65+i*.009+(i>=30?(j-1)*.064:0)+.16*Math.sin(i*.89)+.12*Math.sin(i*2.2+j)+.14*Math.cos(i*.4))))
})))
const calc=(r,settings=defaults)=>simulate(baseline(r.flat()),settings,0)
const fmt=(m,v)=>formatValue(m==="gross"?"profit":m,v)
const metrics={revenue:"Revenue",gross:"Gross profit",margin:"Gross margin",units:"Units sold"}
const tabs=["Overview","Products","Copilot","Simulation"],icons=[LayoutDashboard,Package,Sparkles,SlidersHorizontal]
function Logo(){return <a className="logo" href="/"><img src="/mark.svg" alt=""/>Vyntora</a>}
function Header(){
 const [open,set]=state(false)
 return <header><Logo/>{demo?<><small>Interactive demo</small><a className="btn" href="/">Back to site <ArrowRight/></a></>:<>
 <nav className={open?"open":""} onClick={()=>set(false)}><a href="#product">Product</a><a href="#how">How it works</a><a href="#security">Security</a><a href="#faq">FAQ</a><a className="mobile" href={beta+"/login"}>Sign in</a><a className="mobile" href="/demo/">Try live demo</a></nav>
 <div className="actions"><a className="login" href={beta+"/login"}>Sign in</a><a className="btn desktop-demo" href="/demo/">Try live demo <ArrowRight/></a><a className="btn mobile-signup" href={beta+"/signup"}>Sign up <ArrowRight/></a><button className="mobile" aria-label="Toggle navigation" aria-expanded={open} onClick={()=>set(!open)}>{open?<X/>:<Menu/>}</button></div></>}</header>
}
function Waves(){return <svg className="waves" viewBox="0 0 1500 600" preserveAspectRatio="none" aria-hidden="true">
 <defs><linearGradient id="ink"><stop stopColor="#77baff"/><stop offset=".42" stopColor="#5864ff"/><stop offset="1" stopColor="#bd79ff"/></linearGradient></defs>
 {Array.from({length:78},(_,i)=><path key={i} fill="none" stroke="url(#ink)" strokeWidth=".85" opacity={.14+i*.003} d={'M-10 '+(65+i*3.4)+' C180 '+(30+i*4.7)+' 280 '+(490-i*2.4)+' 660 420 S1130 '+(80+i*5)+' 1510 '+(205-i*1.85)}/>)}</svg>}
function Graph({days,metric}){
 const [hover,set]=state(null)
 const vals=days.map(r=>calc(r)[metric])
 const lo=Math.min(...vals)*.92,hi=Math.max(...vals)*1.04
 const pts=vals.map((v,i)=>[i*640/(vals.length-1),162-150*(v-lo)/(hi-lo)])
 const path=pts.reduce((s,[x,y],i)=>{if(!i)return 'M0 '+y;const [a,b]=pts[i-1],m=(a+x)/2;return s+' C'+m+' '+b+' '+m+' '+y+' '+x+' '+y},'')
 const ix=hover??Math.floor(vals.length*.77)
 return <div className="graph" onPointerLeave={()=>set(null)} onPointerMove={e=>{let b=e.currentTarget.getBoundingClientRect();set(Math.max(0,Math.min(vals.length-1,Math.round((e.clientX-b.left)/b.width*(vals.length-1)))) )}}>
 <svg viewBox="0 0 640 182" preserveAspectRatio="none" role="img" aria-label={metrics[metric]+" daily trend"}><defs><linearGradient id="area" x2="0" y2="1"><stop stopColor="#7368ff" stopOpacity=".35"/><stop offset="1" stopColor="#7368ff" stopOpacity=".015"/></linearGradient></defs>
 {[15,65,115,165].map(y=><path key={y} d={'M0 '+y+'h640'} stroke="#e2e6f2" strokeDasharray="4 4"/>)}
 <path d={path+" V182H0Z"} fill="url(#area)"/><path className="draw" d={path} fill="none" stroke="#5854f8" strokeWidth="3"/>
 <path stroke="#7d78ec" strokeDasharray="4 3" d={'M'+pts[ix][0]+' 0V182'}/><circle cx={pts[ix][0]} cy={pts[ix][1]} r="6" stroke="white" strokeWidth="3" fill="#534af4"/></svg>
 <small style={{left:Math.max(16,Math.min(84,pts[ix][0]/6.4))+'%'}}>Jun {31-days.length+ix} · {fmt(metric,vals[ix])}</small>
 <div>{[0,.25,.5,.75,1].map(f=><span key={f}>Jun {31-days.length+Math.round((days.length-1)*f)}</span>)}</div></div>
}
function Sim({days}){
 const [params,set]=state({...defaults,price:10})
 const result=calc(days,params)
 return <div className="split"><article><h3>Change assumptions</h3>{Object.entries({price:"Selling price",volume:"Units sold",cost:"Unit cost"}).map(([k,label])=><label key={k}>{label} <b>{params[k]}%</b><input aria-label={label} type="range" min="-40" max="40" value={params[k]} onChange={e=>set({...params,[k]:+e.target.value})}/></label>)}<button className="outline" onClick={()=>set(defaults)}><RotateCcw/> Reset</button></article><article className="insight"><h3>Projected gross profit</h3><strong>{fmt("gross",result.gross)}</strong><p>Current gross profit is {fmt("gross",calc(days).gross)}. This scenario assumes the same product mix and excludes operating expenses.</p><h3>Projected revenue</h3><strong>{fmt("revenue",result.revenue)}</strong></article></div>
}
function Chat({days}){
 const [thread,save]=state([]),[q,set]=state("")
 function ask(t){if(!t.trim())return;const p=plan(t,thread.at(-1)?.p);save([...thread,{q:t,p,a:analyze(days.flat(),t,p).summary}]);set("")}
 return <article className="chat"><h3><Sparkles/> Copilot · Sample report</h3><p>Try a question about revenue, margin, profit or units. This demo uses local calculations.</p>
 {thread.slice(-3).map((t,i)=><div key={i}><b>{t.q}</b><p>{t.a}</p></div>)}
 <div className="chips">{["Which product earned the most profit?","What is my gross margin?","Show total revenue"].map(t=><button key={t} onClick={()=>ask(t)}>{t}</button>)}</div>
 <form onSubmit={e=>{e.preventDefault();ask(q)}}><input placeholder="Ask about sales…" aria-label="Ask about sales" value={q} maxLength={250} onChange={e=>set(e.target.value)}/><button className="btn" aria-label="Send"><ArrowUp/></button></form></article>
}
function Board(){
 const [tab,set]=state(Math.max(0,tabs.indexOf(location.hash.slice(1)))),[n,range]=state(30),[metric,pick]=state("revenue")
 const days=rows.slice(-n),current=calc(days),prev=calc(rows.slice(-2*n,-n))
 const items=products.map(([name],i)=>({name,...calc(days.map(day=>day[i]))})).sort((a,b)=>b.gross-a.gross)
 return <div className="frame" id="preview"><div className="board"><aside><Logo/>{tabs.map((t,i)=>{const Icon=icons[i];return <button key={t} aria-pressed={tab===i} onClick={()=>set(i)}><Icon/>{t}</button>})}<small><Store/> Nova Retail</small></aside>
 <section className="panel"><div className="bar"><h2>{tabs[tab]}</h2><div><small>Sample data</small><label className="period"><CalendarDays/>Last {n} days <ChevronDown/><select aria-label="Report period" value={n} onChange={e=>range(+e.target.value)}>{[7,14,30].map(d=><option key={d} value={d}>Last {d} days</option>)}</select></label></div></div>
 {tab===0&&<><div className="stats">{Object.entries(metrics).map(([k,label])=>{const pct=Number(((current[k]/prev[k]-1)*100).toFixed(1)),Arrow=pct>=0?ArrowUp:ArrowDown;return <button title="Change chart metric" key={k} aria-pressed={metric===k} onClick={()=>pick(k)}>{label}<strong>{fmt(k,current[k])}</strong><small><em className={pct<0?"down":""}><Arrow/>{Math.abs(pct).toFixed(1)}%</em> vs prior period</small></button>})}</div>
 <div className="split"><article><h3>{metrics[metric]} trend</h3><Graph key={n+metric} days={days} metric={metric}/></article>
 <article className="insight"><h3><Sparkles/> Copilot insight</h3><p><b>{items[0].name}</b> earned {fmt("gross",items[0].gross)}, or {(100*items[0].gross/current.gross).toFixed(1)}% of gross profit. What if you raised prices by 10%?</p><button onClick={()=>set(3)}>Test a scenario <ArrowRight/></button></article></div></>}
 {tab===1&&<article className="products"><h3>Products by gross profit</h3>{items.map(i=><div key={i.name}>{i.name}<b>{fmt("gross",i.gross)}</b><div style={{width:i.gross/items[0].gross*100+'%'}}/></div>)}</article>}
 {tab===2&&<Chat key={n} days={days}/>}{tab===3&&<Sim days={days}/>}</section></div></div>
}
const features=[
 [ChartNoAxesCombined,"Sales analytics","Compare revenue and gross margin across products and time periods.","Overview"],
 [Sparkles,"Business Copilot","Ask which products earn the most and follow up with a different time period.","Copilot"],
 [SlidersHorizontal,"Scenario planning","Test changes in price, volume and costs before committing to a decision.","Simulation"],
 [BookOpen,"Document search","Retrieve relevant passages from uploaded policies and reports with page references."],
 [Mic,"Voice questions","Speak a question in English, Hindi, Tamil or Malayalam and listen to the reply."],
 [Users,"Team workspaces","Give colleagues viewer or editor access while keeping your chat history private."]]
function Site(){
return <><Header/><main>
<section className="hero"><Waves/><div className="intro"><span className="pill"><Sparkles/> AI-powered business intelligence</span>
<h1>Your business,<br/><span>in sharper focus.</span></h1>
<p>Turn sales data into clear answers. Spot trends, ask your AI copilot, and test decisions before you make them.</p>
<div className="ctas"><a className="btn" href="/demo/">Try live demo <ArrowRight/></a><a className="outline" href="#how"><Play/> How it works</a></div>
<small>No sign-up required</small></div>
<Board/></section>
<section className="block" id="product"><span className="tag">Product</span><h2>From raw data to a decision.</h2><div className="grid">{features.map(([I,title,body,link])=><article key={title}><I/><h3>{title}</h3><p>{body}</p>{link&&<a href={"/demo/#"+link}>Explore demo <ArrowUpRight/></a>}</article>)}</div></section>
<section className="block" id="how"><span className="tag">How it works</span><h2>Follow one pricing decision.</h2>
<div className="grid">{[[Upload,"Import a report","Upload a CSV or Excel file with dates, products, categories, units, prices and costs."],[Sparkles,"Find your profit leader","Ask Copilot which product made the most gross profit. Check the numbers behind the answer."],[SlidersHorizontal,"Test a price change","Raise prices by 10% and reduce volume by 5%. Compare the projected gross profit with your baseline."]].map(([I,t,b],i)=><article key={t}><span className="tag">0{i+1}</span><h3>{t}</h3><p>{b}</p></article>)}</div>
<a className="btn" href="/demo/#Simulation">Try the simulator <ArrowRight/></a></section>
<section className="block" id="security"><ShieldCheck/><h2>You choose what to share.</h2><p>The public demo runs in your browser with fictional data. In the private workspace, you control whether Gemini receives a sales summary, your profile or selected document excerpts. Voice questions send audio to Gemini.</p></section>
<section className="block" id="faq"><h2>Frequently asked questions</h2>{[
["Do I need an account?","No. The interactive demo is open to everyone. Access to the full workspace and account creation is limited to invited beta users."],
["Does the demo use live AI?","The demo answers supported questions using the same local sales calculations as the full app. Gemini, voice, saved chats and document search are available in the private beta."],
["Can I upload my own data?","Only in a private workspace. The demo uses a fixed sample report and resets when you reload."],
["Are simulations forecasts?","No. They show the effect of the assumptions you choose and do not predict customer demand."]].map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section>
<section className="block end"><h2>Explore Vyntora firsthand.</h2><a className="btn" href="/demo/">Try live demo <ArrowRight/></a></section></main>
<footer><Logo/><a href={beta+"/signup"}>Invited beta users · Sign up <ArrowUpRight/></a></footer></>}
function Demo(){return <><Header/><main className="demo"><h1>Nova Retail</h1><p>Fictional sales through 30 June 2026 · No account or uploads needed</p><Board/></main></>}
createRoot(document.querySelector("#root")).render(demo?<Demo/>:<Site/>)
