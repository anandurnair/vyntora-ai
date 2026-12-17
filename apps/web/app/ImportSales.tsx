import Picker from "./Picker";
import { useEffect, useRef, useState } from "react";
import { Download, FileSpreadsheet, X } from "lucide-react";
import { workspaceFetch } from "./Workspace";

type Preview = {header:string[], sample:string[], mapping:number[]};
type Props = {
  workspace:string; busy:boolean; err:string; clear:()=>void;
  close:()=>void; save:(file:File, mapping:string)=>void;
};
const labels = ["Date", "Product", "Category", "Units", "Unit price (₹)", "Unit cost (₹)"];

async function readSheet(link:string, signal:AbortSignal) {
  const url = new URL(link.trim());
  const id = url.pathname.match(/^\/spreadsheets\/d\/([\w-]+)(?:\/|$)/)?.[1];
  const gid = url.searchParams.get("gid") || new URLSearchParams(url.hash.slice(1)).get("gid") || "0";
  if(url.origin!=="https://docs.google.com" || !id || !/^\d+$/.test(gid))
    throw Error("Use a Google Sheets link copied from the browser address bar.");
  const res = await fetch("https://docs.google.com/spreadsheets/d/"+id+"/gviz/tq?tqx=out:csv&headers=1&gid="+gid,
    {credentials:"omit",referrerPolicy:"no-referrer",signal}).catch(()=>null);
  if(!res?.ok || !res.headers.get("content-type")?.includes("csv") || !res.body)
    throw Error("Unable to read this tab. Copy the cells and use Paste instead.");
  const stream = res.body.getReader();
  let size = 0;
  const parts:BlobPart[] = [];
  while(true){
    const {done,value} = await stream.read();
    if(done) break;
    if((size+=value.byteLength)>1000000){
      await stream.cancel();
      throw Error("Select fewer rows and paste up to 1 MB.");
    }
    parts.push(new Uint8Array(value));
  }
  return new File(parts,"Google Sheets.csv",{type:"text/csv"});
}

export default function ImportSales({workspace,busy,err,clear,close,save}:Props){
  const [mode,change] = useState("File");
  const [text,edit] = useState("");
  const [file,pick] = useState<File>();
  const [preview,show] = useState<Preview>();
  const [order,setOrder] = useState("");
  const [checking,check] = useState(false);
  const [problem,warn] = useState("");
  const job = useRef<AbortController|null>(null);
  useEffect(()=>()=>job.current?.abort(),[]);
  const raw = preview?.sample[preview.mapping[0]]?.trim() || "";
  const parts = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  const format = order || (parts ? (Number(parts[2])>12 ? "mdy:" : "dmy:") : "iso");
  const iso = parts && format!=="iso"
    ? [parts[3],parts[format==="dmy:"?2:1].padStart(2,"0"),parts[format==="dmy:"?1:2].padStart(2,"0")].join("-")
    : raw.split(/[T ]/)[0];
  const date = new Date(iso+"T00:00:00Z");
  const validDate = !isNaN(date.getTime()) && date.toISOString().slice(0,10)===iso;
  const ready = preview && !preview.mapping.includes(-1) && new Set(preview.mapping).size===6;
  async function review(){
    clear(); warn(""); check(true);
    const task = new AbortController();
    job.current=task;
    const timer=setTimeout(()=>task.abort(),65000);
    try {
      const source = mode==="File" ? file : mode==="Paste"
        ? new File([text],"Pasted sales.csv",{type:"text/csv"})
        : await readSheet(text,task.signal);
      if(!source?.size || source.size>1000000) throw Error("Provide sales data up to 1 MB.");
      const res=await workspaceFetch("/api/import/preview",{method:"POST",body:source,signal:task.signal});
      const result=await res.json().catch(()=>null);
      if(!res.ok || !result?.header) throw Error(result?.detail||"Could not read the data. Retry shortly.");
      pick(source); setOrder(""); show(result);
    } catch(e){
      warn(task.signal.aborted?"Request timed out. Try again.":e instanceof Error?e.message:"Check the source.");
    } finally { clearTimeout(timer); check(false); }
  }
  return <form className="salesMap" onSubmit={e=>{
    e.preventDefault();
    if(busy||checking)return;
    if(!preview)void review();
    else if(ready&&validDate&&file)save(file,(format==="iso"?"":format)+preview.mapping.join(","));
  }}>
    <section><h2 id="import-title">{preview?"Match columns":"Import sales"}</h2>
      <button className="close" type="button" aria-label="Close import" disabled={busy} onClick={close}><X/></button>
    </section>
    {preview?<>
      <p>{file?.name} · Review the first row before saving to {workspace}.</p>
      <div className="columnMap">{labels.map((label,i)=>{
        const value=preview.mapping[i];
        return <label key={label}>{label}
          <Picker name={label} disabled={busy} value={String(value)}
            options={[{value:"-1",label:"Choose a column"},...preview.header.map((h,j)=>({
              value:String(j),label:h||"Untitled",description:"Column "+(j+1)+" · "+(preview.sample[j]||"Empty")
            }))]}
            onChange={v=>{
              clear();
              const mapping=preview.mapping.slice();
              mapping[i]=Number(v);
              if(i===0)setOrder("");
              show({...preview,mapping});
            }}/>
          <small>{value<0?"Required":preview.sample[value]||"Empty cell"}</small>
        </label>
      })}</div>
      <label className="dateOrder">Date format
        <Picker name="Date format" disabled={busy} value={format}
          onChange={v=>{clear();setOrder(v)}}
          options={[
            {value:"iso",label:"Year first · YYYY-MM-DD",description:"ISO or Excel dates"},
            {value:"dmy:",label:"Day first · DD/MM/YYYY"},
            {value:"mdy:",label:"Month first · MM/DD/YYYY"}
          ]}/>
      </label>
      <small aria-live="polite" className="dateHint">{!ready?"Select six different columns to continue.":validDate?
        "First sale date · "+date.toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"})+(parts&&Number(parts[1])<=12&&Number(parts[2])<=12?" — check the day and month.":""):
        "Check the date column and format for row 2."}</small>
    </>:<>
      <section className="sourceTabs">{["File","Paste","Google Sheets"].map(name=>
        <button key={name} type="button" disabled={checking} aria-pressed={mode===name} onClick={()=>{
          if(mode!==name){change(name);edit("");pick(undefined);warn("");clear();}
        }}>{name}</button>)}</section>
      {mode==="File"?<label className="upload"><FileSpreadsheet/>
        <strong>{file?.name||"Choose CSV, TSV or Excel"}</strong>
        <span>One sheet · Values only</span>
        <input type="file" aria-label="Sales CSV or Excel" accept=".csv,.tsv,.xlsx" disabled={checking}
          onChange={e=>{pick(e.target.files?.[0]);warn("");}}/>
      </label>:<label>
        {mode==="Paste"?"Copy rows with headers from your spreadsheet":"Link to an already public Google Sheets tab"}
        <textarea rows={mode==="Paste"?5:2} required value={text} disabled={checking}
          placeholder={mode==="Paste"?"Paste cells here":"https://docs.google.com/spreadsheets/d/…"}
          onChange={e=>{edit(e.target.value);warn("");}}/>
        {mode==="Google Sheets"&&<small>One-time import. For private data, use Paste and keep the sheet private.</small>}
      </label>}
      <p>Up to 1 MB · 10,000 rows. Review sends the data for validation. Imported reports are visible to everyone in {workspace}.</p>
      <a download="sales-template.csv" href="data:text/csv,date,product,category,units,price,cost%0A"><Download/>Download template</a>
    </>}
    {(problem||err)&&<p role="alert">{problem||err}</p>}
    <footer>
      <button type="button" className="secondary" disabled={busy} onClick={()=>{
        if(preview){show(undefined);clear();}else close();
      }}>{preview?"Back":"Cancel"}</button>
      <button disabled={busy||checking||(preview?!ready||!validDate:mode==="File"?!file:!text.trim())}>
        {busy?"Importing…":checking?"Reading…":preview?"Import sales":"Review columns"}
      </button>
    </footer>
  </form>
}
