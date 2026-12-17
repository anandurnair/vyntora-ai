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
    if(String(url).includes('supabase.co'))return Response.json({id:'tester'})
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
