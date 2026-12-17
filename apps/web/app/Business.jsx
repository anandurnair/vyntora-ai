import {useRef,useEffect,useState} from "react"
import {X,SlidersHorizontal} from "lucide-react"
import {db} from "./Workspace"
import styles from "./Copilot.module.css"

export default function Business({workspace,summary,profile,setProfile,sharing,setSharing,pending}){
  const dialog=useRef(null)
  const [key,setKey]=useState("")
  const [busy,setBusy]=useState(true)
  const [error,notify]=useState("")
  useEffect(()=>{
    let active=true
    async function load(){
      const {data:{session}}=await db.auth.getSession()
      if(!session || !active)return
      const id="vyntora.profile."+session.user.id+"."+workspace
      const {data,error}=await db.from("business_memory").select("industry,audience,goal").eq("workspace_id",workspace).eq("user_id",session.user.id).maybeSingle()
      if(!active)return
      setKey(id)
      if(error)throw error
      if(data)setProfile(data)
      else {
        const legacy=localStorage.getItem(id)
        if(legacy){
          setProfile(JSON.parse(legacy)||{})
          notify("Your existing local profile will sync when you save.")
        }
      }
    }
    load().catch(()=>{if(active)notify("Profile unavailable. Check your connection before saving.")})
      .finally(()=>{if(active)setBusy(false)})
    return ()=>{active=false}
  },[workspace,setProfile])
  async function save(e){
    e.preventDefault()
    const values=new FormData(e.currentTarget)
    const details=Object.fromEntries(["industry","audience","goal"].map(k=>[k,values.get(k).trim()]))
    try{
      setBusy(true)
      const {error}=await db.from("business_memory").upsert({workspace_id:workspace,...details},{onConflict:"workspace_id,user_id"})
      if(error)throw error
      notify("")
      try{localStorage.removeItem(key)}catch{}

    }catch{notify("Could not sync profile. Please retry.");return}finally{setBusy(false)}
    setProfile(details)
    setSharing({sales:values.has("sales"),profile:values.has("profile"),docs:values.has("docs")})
    dialog.current.close()
  }
  return <>
    <button className="secondary" disabled={pending||busy} title="Business context" aria-label="Business context" onClick={()=>{dialog.current.showModal();dialog.current.querySelector("form").reset()}}><SlidersHorizontal/></button>
    <dialog ref={dialog} aria-label="Business context">
      <section><h2>Business context</h2><button className="close" aria-label="Close" onClick={()=>dialog.current.close()}><X/></button></section>
      <form className={styles.business} onSubmit={save}>
        <small>Private to your account in this workspace. Syncs across devices. Clear fields and save to forget them.</small>
        {Object.entries({industry:"Industry or offering",audience:"Target customers",goal:"Current goal"}).map(([k,label])=>
          <label key={k}>{label}<input name={k} maxLength={140} defaultValue={profile[k]||""}/></label>)}
        <strong>Share with Gemini for advice</strong>
        <small>Only while this Copilot view is open and Gemini is on. Answers can appear in private chat history.</small>
        {Object.entries({sales:"Sales summary",profile:"Business profile and goal",docs:"Up to 3 document excerpts when Docs is on"}).map(([k,label])=>
          <label key={k}><input type="checkbox" name={k} disabled={k==="sales"&&!summary} defaultChecked={sharing[k]}/>{label}</label>)}
        {summary&&<details><summary>Preview sales summary</summary><p>{summary.start} – {summary.end} · Revenue {summary.revenue} · Gross profit {summary.grossProfit}</p><p>{summary.categories.join(", ")}</p>Revenue leader · {summary.topRevenue.name} ({summary.topRevenue.amount})<br/>Margin · {summary.margin||"Unavailable"}<br/>{summary.risk&&<p>Largest gross loss · {summary.risk.name} ({summary.risk.grossProfit})</p>}Profit leader · {summary.topGrossProfit.name} ({summary.topGrossProfit.amount})</details>}
        {error&&<small role="alert">{error}</small>}
        <button disabled={!key||busy}>Save preferences</button>
      </form>
    </dialog>
  </>
}
