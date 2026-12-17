# Vyntora public site

**Production now uses apps/web.** The Next.js routes / and /demo share the same build as /login, /signup and /dashboard. Edit apps/web/app/Showcase.jsx and showcase.css for the current site. The separate deployment below is legacy only.

Run npm ci in apps/web, then npm ci and npm run build in apps/showcase. Deploy vercel.json with the generated public directory to the Vercel project vyntora. The demo uses sample data only.

Deploy apps/web to the vyntora-ai production project first. The public site proxies account, dashboard, Next assets and server routes to that project's production alias. The server validates Supabase bearer tokens before forwarding processing requests to Render.

In Supabase Authentication URL Configuration, allow https://vyntora-azure.vercel.app/dashboard and https://vyntora-azure.vercel.app/reset. Use https://vyntora-azure.vercel.app/dashboard as the production Site URL. Keep localhost entries separately for development. Check both email links in a clean browser before launch.
