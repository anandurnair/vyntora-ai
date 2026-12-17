import assert from 'node:assert/strict'
import {POST} from './app/planner/route.ts'
Object.assign(process.env,{
  NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'test',
  GEMINI_API_KEY:'private-value',
  VYNTORA_GEMINI_MODEL:'models/test-model',
  VYNTORA_PLANNER_USERS:'tester'
})
for(const [status,expected] of [[400,'API key'],[403,'denied'],[404,'test-model'],[429,'quota'],[503,'503'],[200,'profit']]){
  global.fetch=async url=>{
    if(String(url).endsWith("/consume_ai"))return Response.json(true)
    if(String(url).includes('supabase.co'))return Response.json({id:'tester'})
    if(String(url).includes("models?"))return Response.json({models:[]})
    assert.ok(String(url).endsWith('/models/test-model:generateContent'))
    const functionCall={name:'analyze_report',args:{metric:'profit'}}
    return Response.json(status===200?{candidates:[{content:{parts:[{functionCall}]}}]}:
      {error:{message:'private-value',details:[{reason:status===400?'API_KEY_INVALID':'other'}]}},{status})
  }
  const result=await POST(new Request('http://localhost/planner',{method:'POST',headers:{authorization:'Bearer test'},body:JSON.stringify({question:'Total profit?'})}))
  const body=await result.text()
  assert.ok(body.includes(expected),body)
  assert.ok(!body.includes('private-value'))
}
console.log('6 planner checks passed')

process.env.VYNTORA_GEMINI_MODEL="gemini-2.5-flash"
let calls=0
global.fetch=async (url,options)=>{
  if(String(url).endsWith("/consume_ai"))return Response.json(true)
  if(String(url).includes('supabase.co'))return Response.json({id:'tester'})
  calls++
  if(url.includes('2.5-flash:'))return Response.json({}, {status:404})
  if(url.includes('models?')){
    assert.equal(options.body,undefined)
    return Response.json({models:['gemini-2.5-flash','gemini-9-pro','gemini-9-flash-image','gemini-flash-latest']
      .map(id=>({name:'models/'+id,supportedGenerationMethods:['generateContent']}))})
  }
  assert.ok(url.endsWith('/gemini-flash-latest:generateContent'))
  const functionCall={name:'analyze_report',args:{metric:'profit'}}
  return Response.json({candidates:[{content:{parts:[{functionCall}]}}]})
}
const response=await POST(new Request('http://localhost/planner',{method:'POST',headers:{authorization:'Bearer test'},body:JSON.stringify({question:'Total profit?'})}))
assert.equal((await response.json()).model,'gemini-flash-latest')
assert.equal(calls,3)
console.log("Flash discovery and retry passed")

const request=()=>new Request('http://localhost/planner',{method:'POST',headers:{authorization:'Bearer test'},body:JSON.stringify({question:'Total profit?'})})
assert.equal((await POST(request())).status,200)
assert.equal(calls,4,'Skip the missing model and catalog on subsequent requests')
process.env.VYNTORA_GEMINI_MODEL='gemini-1-flash'
const signals=new Set()
global.fetch=async(url,options)=>{
  if(String(url).endsWith("/consume_ai"))return Response.json(true)
  if(String(url).includes('supabase.co'))return Response.json({id:'tester'})
  signals.add(options.signal)
  if(url.includes('1-flash:'))return Response.json({}, {status:404})
  if(url.includes('models?'))return Response.json({models:[{name:'models/gemini-3-flash',supportedGenerationMethods:['generateContent']}]})
  throw new DOMException('expired','TimeoutError')
}
const retry=await POST(request())
assert.equal(signals.size,3)
assert.equal(retry.status,504)
assert.match((await retry.json()).error,/retrying with gemini-3-flash/)
console.log('Model cache, independent timeouts and retry diagnostics passed')

process.env.VYNTORA_GEMINI_MODEL='test-model'
for(const [initial,retryAfter,next,expectedCalls] of [[503,'0',200,2],[503,'0',503,2],[503,'60',503,1],[429,'0',429,1]]){
  let attempts=0
  global.fetch=async url=>{
    if(String(url).endsWith("/consume_ai"))return Response.json(true)
    if(String(url).includes('supabase.co'))return Response.json({id:'tester'})
    const status=++attempts===1?initial:next
    const functionCall={name:'analyze_report',args:{metric:'profit'}}
    return Response.json(status===200?{candidates:[{content:{parts:[{functionCall}]}}]}:{},
      {status,headers:{'Retry-After':retryAfter}})
  }
  const result=await POST(request())
  assert.equal(attempts,expectedCalls)
  assert.equal(result.status,next)
  if(next===200)assert.equal((await result.json()).metric,'profit')
}
console.log('Transient recovery, retry limit, backoff and quota tests passed')

global.fetch=async(url,options)=>{
  if(String(url).endsWith("/consume_ai"))return Response.json(true)
  if(String(url).includes("supabase.co"))return Response.json({id:"tester"})
  const payload=JSON.parse(options.body)
  assert.ok(payload.systemInstruction)
  assert.equal(payload.tools,undefined)
  return Response.json({candidates:[{content:{parts:[{text:"Check purchase costs."}]}}]})
}
const simulation=await POST(new Request("http://localhost/planner",{method:"POST",headers:{authorization:"Bearer test"},body:JSON.stringify({kind:"simulation",question:"Scenario totals"})}))
assert.equal((await simulation.json()).explanation,"Check purchase costs.")
console.log("Simulation explanation passed")

const multilingual = (kind,question) => POST(new Request("http://localhost/planner",{method:"POST",headers:{authorization:"Bearer test"},body:JSON.stringify({kind,question,language:"ml"})}))
global.fetch=async(url,options)=>{
  if(String(url).endsWith("/consume_ai"))return Response.json(true)
  if(String(url).includes("supabase.co"))return Response.json({id:"tester"})
  const payload=JSON.parse(options.body)
  if(payload.systemInstruction){
    assert.match(payload.systemInstruction.parts[0].text,/Malayalam/)
    return Response.json({candidates:[{content:{parts:[{text:"ലാഭം കൂടുന്നു"}]}}]})
  }
  assert.ok(payload.tools[0].functionDeclarations.some(d=>d.name==="simulate_changes"))
  const functionCall={name:"simulate_changes",args:{language:"ml",price:10}}
  return Response.json({candidates:[{content:{parts:[{functionCall}]}}]})
}
assert.equal((await (await multilingual("scenario","വില 10% കൂട്ടിയാൽ")).json()).scenario.params.price,10)
assert.equal((await multilingual("scenario","വില 20% കൂട്ടിയാൽ")).status,422)
assert.equal((await (await multilingual("simulation","scenario")).json()).explanation,"ലാഭം കൂടുന്നു")
console.log("Multilingual tool checks passed")

const {wav}=await import('./app/audio.mjs')
const {spokenSummary}=await import('./app/spoken.mjs')
const clip=wav(new Float32Array(16000))
const audio=(body,auth=true)=>POST(new Request("http://localhost/planner",{method:"POST",headers:{"Content-Type":"audio/wav",...(auth?{authorization:"Bearer test"}:{})},body}))
let uploads=0
let detected={language:"ml",transcript:"വില 10% കൂട്ടിയാൽ",query:"Raise prices by 10%"}
global.fetch=async(url,options)=>{
 if(String(url).endsWith("/consume_ai"))return Response.json(true)
 if(String(url).includes("supabase.co"))return Response.json({id:"tester"})
 uploads++
 const payload=JSON.parse(options.body)
 const {mimeType,data}=payload.contents[0].parts[0].inlineData
 assert.equal(mimeType,"audio/wav")
 assert.deepEqual(Buffer.from(data,"base64"),Buffer.from(clip))
 return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(detected)}]}}]})
}
assert.equal((await audio(clip,false)).status,401)
assert.equal((await audio(new ArrayBuffer(8000))).status,400)
assert.equal((await audio(new ArrayBuffer(970000))).status,400)
assert.equal(uploads,0)
const transcript=await (await audio(clip)).json()
assert.equal(transcript.language,"ml")
assert.equal(transcript.query,detected.query)
detected={language:"ml",transcript:"",query:""}
assert.equal((await audio(clip)).status,422)
assert.match(spokenSummary({voiceTurn:{language:"ml"},report:{metric:"profit",total:500},params:{}}),/ലാഭം/)
console.log("Audio checks passed")

global.fetch=async (url,options)=>{
  if(String(url).endsWith("/consume_ai"))return Response.json(true)
  if(String(url).includes("supabase.co"))return Response.json({id:"tester"})
  const payload=JSON.parse(options.body)
  assert.equal(payload.toolConfig.functionCallingConfig.mode,"AUTO")
  assert.equal(payload.contents.length,1)
  return Response.json({candidates:[{content:{parts:[{thought:true,text:"internal"},{text:"How can I help?"}]}}]})
}
const greeting=await multilingual("analysis","Hey")
assert.equal((await greeting.json()).chat,"How can I help?")
console.log("Conversational reply passed")

global.fetch=async (url,options)=>{
  if(String(url).endsWith("/consume_ai"))return Response.json(true)
  if(String(url).includes("supabase.co"))return Response.json({id:"tester"})
  assert.match(String(url),/streamGenerateContent/)
  assert.equal(JSON.parse(options.body).contents.length,3)
  const bytes=new TextEncoder().encode([{thought:true,text:"hidden"},{text:"Hi "},{text:"there 👋"}].map(part=>
    "data: "+JSON.stringify({candidates:[{content:{parts:[part]}}]})+"\n\n").join(""))
  return new Response(new ReadableStream({start(c){
    for(const b of bytes)c.enqueue(Uint8Array.of(b))
    c.close()
  }}),{headers:{"Content-Type":"text/event-stream"}})
}
const streamed=await POST(new Request("http://localhost/planner",{method:"POST",headers:{authorization:"Bearer test"},body:JSON.stringify({kind:"analysis",question:"Help",stream:true,context:[{question:"Hey",answer:"Hi"}]})}))
const lines=(await streamed.text()).trim().split("\n").map(line=>JSON.parse(line))
assert.equal(lines[0].text,"Hi ")
assert.equal(lines.at(-1).result.chat,"Hi there 👋")
console.log("Streaming checks passed")

for(const [allowed,status] of [[false,429],[null,503]]){
  let calls=0
  global.fetch=async url=>{
    if(String(url).endsWith("/consume_ai"))return Response.json(allowed)
    if(String(url).includes("supabase.co"))return Response.json({id:"tester"})
    calls++
    throw Error("Unexpected Gemini request")
  }
  assert.equal((await multilingual("analysis","Hello")).status,status)
  assert.equal(calls,0)
}
console.log("Quota checks passed")
