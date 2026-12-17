import assert from "node:assert/strict"
import {outlook} from "./outlook.mjs"
const rows=Array.from({length:28},(_,i)=>({
  day:new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10),
  product:"Arc",units:1,price:i<21?10000:11000,cost:i<21?6000:9000
}))
const ask=q=>outlook(rows,q)?.chat
const why=ask("why is my profit decreasing despite increasing revenue?")
assert.match(why,/₹280 to ₹140/)
assert.match(why,/Arc \(-₹140\)/)
assert.match(why,/\+₹70.*\+₹210/)
const next=ask("forecast revenue and profit for the next 7 days")
assert.match(next,/2026-01-29 to 2026-02-04/)
assert.match(next,/₹723.33.*₹70/)
assert.match(next,/₹233.33.*₹140/)
assert.equal(outlook(rows,"what about profit?","forecast").chat,next)
assert.match(outlook(rows.filter((_,i)=>i!==15),"forecast sales").chat,/28 consecutive/)
assert.match(ask("forecast sales next month"),/I can forecast/)
assert.equal(ask("what if sales increase by 10%"),undefined)
assert.equal(ask("show my revenue"),undefined)
assert.match(outlook([],"forecast revenue").chat,/Import/)
