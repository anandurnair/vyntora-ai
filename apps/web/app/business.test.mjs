import assert from "node:assert/strict"
import {snapshot,topic,advice} from "./business.mjs"
import {chatContext} from "./thread.mjs"
import {plan} from "./insights.mjs"
const s=snapshot([
  {product:"A",category:"Audio",day:"2026-02-01",price:10000,units:2,cost:9500},
  {product:"B",category:"Audio",day:"2026-01-01",price:7500,units:1,cost:2000}
])
assert.equal(snapshot([]),null)
assert.equal(s.start,"2026-01-01")
assert.equal(s.revenue,"₹275")
assert.equal(s.grossProfit,"₹65")
assert.equal(s.topRevenue.name,"A")
assert.equal(s.topGrossProfit.name,"B")
for (const [q,expected] of [["how can i improve my business","growth"],["finding the customers","customers"],["show total revenue",""]]){
  assert.equal(topic(q,plan(q)),expected)
}
assert.match(advice(s,{audience:"students"},"customers"),/demo of A with students/)
const turns=[{question:"q",params:{chat:"secret",shared:["sales","profile"]},engine:"Gemini"}]
assert.deepEqual(chatContext(turns,["sales"]),[])
assert.equal(chatContext(turns,["sales","profile"]).length,1)
turns[0].params.docs=true
assert.deepEqual(chatContext(turns,["sales","profile"]),[])
console.log("Business context passed")
const loss=snapshot([{product:"Lamp",category:"Home",day:"2026-01-01",price:100,units:3,cost:150}])
assert.equal(loss.margin,"-50.0%")
assert.match(advice(loss,{},"insights"),/Lamp recorded/)
for(const [q,expected] of [["what about pricing","pricing"],["and new customers","customers"],["give me insights","insights"],["last week",""]])
  assert.equal(topic(q,plan(q),"growth"),expected)
