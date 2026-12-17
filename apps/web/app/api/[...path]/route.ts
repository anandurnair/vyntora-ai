const paths = new Set(["import","import/preview","analytics","knowledge/index","knowledge/query","knowledge/answer"])

export async function POST(request: Request, ctx: {params: Promise<{path:string[]}>}) {
  const path = (await ctx.params).path.join("/")
  if (!paths.has(path)) return Response.json({detail:"Unknown endpoint."},{status:404})
  const token = request.headers.get("authorization")
  const unauthenticated = () => Response.json({detail:"Sign in again to continue."},{status:401})
  if (!token?.match(/^Bearer [^ ]+$/i)) return unauthenticated()
  try {
    const auth = await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL+"/auth/v1/user", {
      headers:{apikey:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,Authorization:token},
      cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)
    })
    if (auth.status>=500 || auth.status===429) throw Error()
    if (!auth.ok || !(await auth.json()).id) return unauthenticated()
  } catch {
    return Response.json({detail:"Authentication unavailable. Please retry."},{status:503})
  }
  const origin = process.env.API_URL || "http://127.0.0.1:8135"
  const key = process.env.VYNTORA_API_SECRET
  if ((process.env.VERCEL && !key) || (key && !origin.startsWith("https://") && !origin.startsWith("http://127.0.0.1:"))) {
    return Response.json({detail:"Backend configuration missing."},{status:503})
  }
  try {
    const upstream = await fetch(new URL("/api/"+path,origin),{
      method:"POST", redirect:"error", cache:"no-store",
      headers:{"content-type":request.headers.get("content-type")||"application/octet-stream",
        ...(path==="import" && request.headers.has("x-sales-columns")
          ? {"x-sales-columns":request.headers.get("x-sales-columns")!} : {}),
        ...(key ? {"x-vyntora-key":key} : {})},
      body:request.body, duplex:"half", signal:AbortSignal.timeout(55000)
    } as RequestInit)
    if (!upstream.headers.get("content-type")?.includes("application/json")) throw Error()
    const headers=new Headers({"content-type":"application/json","cache-control":"no-store"})
    if(upstream.status===429) headers.set("retry-after",upstream.headers.get("retry-after")||"60")
    return new Response(upstream.body,{status:upstream.status,headers})
  } catch {
    return Response.json({detail:"Backend unavailable or waking up. Retry shortly."},{status:503})
  }
}
