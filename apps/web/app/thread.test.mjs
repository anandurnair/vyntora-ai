import assert from "node:assert/strict"
import {groupChats,restore,project,scenarioProduct,chatContext} from "./thread.mjs"
import {defaults} from "./simulation.mjs"
const old=restore({id:1,question:"hello",response:{version:1,params:{chat:"Welcome"}}})
assert.equal(old.thread,"legacy")
assert.equal(restore({}),null)
const turns=Array.from({length:6},(_,i)=>({...old,question:String(i),engine:"Gemini",thread:"new"}))
assert.deepEqual(groupChats([...turns,old],"welcome").length,2)
assert.deepEqual(groupChats([...turns,old],"hello"),[["legacy",[old]]])
assert.deepEqual(chatContext([old,{...turns[0],params:{docs:true,chat:"private"}},...turns]).map(t=>t.question),["3","2","1","0"])
const data=["A","Orbit watch"].map(product=>({product,price:10000,cost:5000,units:1}))
const question="What if I increase its price by 10%?"
const product=scenarioProduct(question,data,{params:{group:"product",rank:true},report:{points:[{name:"Orbit watch"}]}})
assert.equal(product,"Orbit watch")
assert.equal(scenarioProduct(question,data),null)
const report=project(data,question,{scenario:{...defaults,price:10},product})
assert.deepEqual(report.scope,[product])
assert.match(report.figures[0][2],/110/)
console.log("Thread checks passed")
