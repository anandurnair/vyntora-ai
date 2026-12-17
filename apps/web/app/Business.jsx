import {useRef,useEffect,useState} from "react"
import {X,SlidersHorizontal} from "lucide-react"
import styles from "./Copilot.module.css"

export default function Business({workspace,summary,profile,setProfile,sharing,setSharing,pending}){
  const dialog=useRef(null)
  const [key,setKey]=useState("")
  const [error,notify]=useState("")
  useEffect(()=>{
    let active=true
    import("./Workspace").then(({db})=>db.auth.getSession()).then(({data})=>{
      if(!active||!data.session?.user?.id)return
      const id="vyntora.profile."+data.session.user.id+"."+workspace
      setKey(id)
      setProfile(JSON.parse(localStorage.getItem(id)||"{}")||{})
    }).catch(()=>notify("Saved profile unavailable on this device."))
    return ()=>{active=false}
  },[workspace,setProfile])
  function save(e){
    e.preventDefault()
    const values=new FormData(e.currentTarget)
    const details=Object.fromEntries(["industry","audience","goal"].map(k=>[k,values.get(k).trim()]))
    try{
      if(key)localStorage.setItem(key,JSON.stringify(details))
    }catch{notify("Could not save on this device.");return}
    setProfile(details)
    setSharing({sales:values.has("sales"),profile:values.has("profile"),docs:values.has("docs")})
    dialog.current.close()
  }
  return <>
    <button className="secondary" disabled={pending} title="Business context" aria-label="Business context" onClick={()=>{dialog.current.showModal();dialog.current.querySelector("form").reset()}}><SlidersHorizontal/></button>
    <dialog ref={dialog} aria-label="Business context">
      <section><h2>Business context</h2><button className="close" aria-label="Close" onClick={()=>dialog.current.close()}><X/></button></section>
      <form className={styles.business} onSubmit={save}>
        <small>Private to your account and workspace on this browser. Clear fields and save to forget them.</small>
        {Object.entries({industry:"Industry or offering",audience:"Target customers",goal:"Current goal"}).map(([k,label])=>
          <label key={k}>{label}<input name={k} maxLength={140} defaultValue={profile[k]||""}/></label>)}
        <strong>Share with Gemini for advice</strong>
        <small>Only while this Copilot view is open and Gemini is on. Answers can appear in private chat history.</small>
        {Object.entries({sales:"Sales summary",profile:"Business profile and goal",docs:"Up to 3 document excerpts when Docs is on"}).map(([k,label])=>
          <label key={k}><input type="checkbox" name={k} disabled={k==="sales"&&!summary} defaultChecked={sharing[k]}/>{label}</label>)}
        {summary&&<details><summary>Preview sales summary</summary><p>{summary.start} – {summary.end} · Revenue {summary.revenue} · Gross profit {summary.grossProfit}</p><p>{summary.categories.join(", ")}</p>Revenue leader · {summary.topRevenue.name} ({summary.topRevenue.amount})<br/>Profit leader · {summary.topGrossProfit.name} ({summary.topGrossProfit.amount})</details>}
        {error&&<small role="alert">{error}</small>}
        <button disabled={!key}>Save preferences</button>
      </form>
    </dialog>
  </>
}
