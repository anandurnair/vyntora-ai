# Private beta

Use the feature/module-3-copilot branch for both services. Keep the frontend behind Vercel Authentication on a protected preview. Do not promote to a public domain until access has been reviewed.

1. Create a Render Blueprint for this branch using render.yaml. Confirm the free plan. The build verifies both MiniLM files. Check that GET /health succeeds and a direct POST /api/analytics returns 403.
2. Import apps/web as a Next.js project in Vercel. Set API_URL to the HTTPS Render origin without /api. Copy the generated VYNTORA_API_SECRET from Render to the same server-only variable on Vercel. Never prefix it with NEXT_PUBLIC. Use only trusted preview branches.
3. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY for this deployment. Add GEMINI_API_KEY, VYNTORA_GEMINI_MODEL and VYNTORA_PLANNER_USERS for AI. Add the protected preview origin and its /reset path to Supabase redirect URLs.
4. Verify private access from a signed-out browser, then test login, a small import, document search and Gemini on the preview. Render free instances can sleep. Retry after warm-up. Vercel function payload limits may reject large reports before FastAPI.
