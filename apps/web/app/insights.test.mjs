import {plan,analyze} from "./insights.mjs"
const rows=[
  {day:"2026-01-01",product:"Arc",category:"Audio",units:5,price:10000,cost:5000},
  {day:"2026-01-08",product:"Arc",category:"Audio",units:3,price:10000,cost:6000},
  {day:"2026-01-14",product:"Beam",category:"Home",units:2,price:1000,cost:2000},
]
const ask=q=>analyze(rows,q,plan(q))
let checks=0
function check(ok,message){ if(!ok)throw Error(message); checks++ }
check(ask("Total revenue").summary.includes("₹820"),"paise")
check(ask("Gross margin").summary.includes("42.7%"),"weighted margin")
check(ask("Why did profit drop over 7 days?").summary.includes("Down ₹150"),"prior period")
check(ask("Which products have the highest margin?").points[0].name==="Arc","highest")
check(ask("Lowest profit by category").points[0].name==="Home","lowest")
check(ask("Revenue for Arc").summary.includes("₹800"),"product filter")
check(ask("Revenue trend for 7 days").points.length===2,"trend")
check(ask("Profit for 14 days").summary.includes("Choose"),"unsupported dates")
check(ask("Profit for last month").summary.includes("No records"),"empty month")
check(plan("Find the revenue target in the policy").docs,"combined retrieval")
check(plan("What about 7 days?",plan("profit")).metric==="profit","follow-up")
check(plan("hello",{}, {metric:"delete",group:"SQL"}).metric===null,"unknown tool")
check(analyze([{...rows[0],price:0}],"margin",plan("margin")).summary.includes("undefined"),"zero revenue")
check(ask("Profit last 30 days").summary.includes("Insufficient"),"incomplete comparison")
check(ask("Sales trend").points[0].name==="2026-01-01","chronology")
console.log(checks+" checks passed")
