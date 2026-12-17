const paths = new Set(["import","analytics","knowledge/index","knowledge/query","knowledge/answer"])

export async function POST(request: Request, ctx: {params: Promise<{path:string[]}>}) {
  const path = (await ctx.params).path.join("/")
  if (!paths.has(path)) return Response.json({detail:"Unknown endpoint."},{status:404})
  const origin = process.env.API_URL || "http://127.0.0.1:8135"
  const key = process.env.VYNTORA_API_SECRET
  if ((process.env.VERCEL && !key) || (key && !origin.startsWith("https://") && !origin.startsWith("http://127.0.0.1:"))) {
    return Response.json({detail:"Backend configuration missing."},{status:503})
  }
  try {
    const upstream = await fetch(new URL("/api/"+path,origin),{
      method:"POST", redirect:"error", cache:"no-store",
      headers:{"content-type":request.headers.get("content-type")||"application/octet-stream",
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
