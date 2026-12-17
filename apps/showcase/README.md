# Vyntora public showcase

The standalone public landing page and interactive demo use sample records and the web app’s local simulation and sales logic. No account or environment variables are needed. The private beta links in main.jsx point to a protected deployment.

Run npm ci in apps/web first, then npm ci and npm run build here. Serve public as the site root. Publish only that directory to the Vercel project vyntora. The protected application uses a separate project named vyntora-ai. Deployments are manual.
