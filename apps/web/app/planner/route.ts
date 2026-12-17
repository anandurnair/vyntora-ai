import {createClient} from "@supabase/supabase-js"

// Only the question leaves Vyntora. Gemini can request one read-only operation.
export async function POST(request:Request){
  const error=(message:string,status:number)=>Response.json({error:message},{status})
  const key=process.env.GEMINI_API_KEY
  const model=process.env.VYNTORA_GEMINI_MODEL
  const users=(process.env.VYNTORA_PLANNER_USERS||"").split(",").map(id=>id.trim())
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL
  const publishable=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if(!key||!url||!publishable||!model||!/^[a-zA-Z0-9.-]+$/.test(model))
    return error("Gemini is not configured on this server.",503)
  const token=request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1]
  if(!token)return error("Sign in first.",401)
  const client=createClient(url,publishable,{auth:{persistSession:false,autoRefreshToken:false}})
  const {data:{user}}=await client.auth.getUser(token)
  if(!user||!users.includes(user.id))return error("Gemini is not enabled for this account.",403)
  const body=await request.json().catch(()=>null)
  if(typeof body?.question!=="string"||!body.question.trim()||body.question.length>500)
    return error("Invalid question.",400)
  const parameters={
    type:"OBJECT",properties:{
      metric:{type:"STRING",enum:["profit","revenue","units","margin","none"]},
      group:{type:"STRING",enum:["product","category","day"]},
      days:{type:"INTEGER",description:"0 for all, 7, 30, 90 or -1 for previous calendar month"},
      documents:{type:"BOOLEAN"},rank:{type:"BOOLEAN"}
    },required:["metric","documents"]
  }
  try{
    const res=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",{
      method:"POST",headers:{"x-goog-api-key":key,"Content-Type":"application/json"},
      cache:"no-store",signal:AbortSignal.timeout(12000),
      body:JSON.stringify({
        contents:[{role:"user",parts:[{text:body.question}]}],
        tools:[{functionDeclarations:[{name:"analyze_report",description:"Choose a supported sales metric and optional document retrieval. Use none when no sales metric applies. Set documents for policies, contracts or targets.",parameters}]}],
        toolConfig:{functionCallingConfig:{mode:"ANY",allowedFunctionNames:["analyze_report"]}}
      })
    })
    if(!res.ok)throw Error()
    const call=(await res.json()).candidates?.[0]?.content?.parts?.find((p:any)=>p.functionCall)?.functionCall
    if(call?.name!=="analyze_report"||!call.args)throw Error()
    const {metric,group,days,documents,rank}=call.args
    return Response.json({
      metric:["revenue","profit","units","margin"].includes(metric)?metric:null,
      group:["category","day","product"].includes(group)?group:null,
      days:[0,7,30,90,-1].includes(days)?days:null,
      documents:documents===true,rank:rank===true
    })
  }catch{return error("Gemini unavailable.",502)}
}
