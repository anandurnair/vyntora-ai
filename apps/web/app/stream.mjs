// One JSON event per line. Lines may span network chunks or UTF-8 boundaries.
export async function* events(body,prefix=""){
 const reader=body.pipeThrough(new TextDecoderStream()).getReader()
 let buffer=""
 try{
   while(true){
     const {value,done}=await reader.read()
     buffer+=value||""
     const lines=buffer.split("\n")
     buffer=done?"":lines.pop()
     for(const line of lines){
       if(!line.startsWith(prefix))continue
       const raw=line.slice(prefix.length).trim()
       if(raw&&raw!=="[DONE]") yield JSON.parse(raw)
     }
     if(done)return
   }
 }finally{await reader.cancel()}
}

export function streamReply(body,finish){
 const encoder=new TextEncoder()
 return new Response(new ReadableStream({
   async start(controller){
     const emit=item=>controller.enqueue(encoder.encode(JSON.stringify(item)+"\n"))
     let text="",call
     try{
       for await(const event of events(body,"data:")){
         if(event.error)throw Error()
         for(const part of event.candidates?.[0]?.content?.parts||[]){
           if(part.thought)continue
           if(part.functionCall)call=part.functionCall
           if(typeof part.text==="string"&&!call&&text.length<1800){
             text+=part.text.slice(0,1800-text.length)
             emit({text})
           }
         }
       }
       const result=finish({candidates:[{content:{parts:[call?{functionCall:call}:{text}]}}]})
       emit({result:await result.json()})
     }catch{if(controller.desiredSize!==null)emit({error:"Reply interrupted. Please retry."})}
     finally{if(controller.desiredSize!==null)controller.close()}
   }
 }),{headers:{"Content-Type":"application/x-ndjson","Cache-Control":"no-store","X-Accel-Buffering":"no"}})
}
