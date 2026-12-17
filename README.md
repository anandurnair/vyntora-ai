# Vyntora AI

**Sales analytics, document search and what-if planning for small businesses.**

[Open Vyntora](https://vyntora-azure.vercel.app/) · [Application source](https://github.com/anandurnair/vyntora-ai/tree/feature/module-3-copilot) · [Sample sales CSV](docs/sample-sales.csv) · [Architecture](#architecture)
> **Branch guide** — This page describes the deployed application on [feature/module-3-copilot](https://github.com/anandurnair/vyntora-ai/tree/feature/module-3-copilot). The default branch contains the earlier analytics and knowledge release. See [main setup](docs/main-setup.md) to run that version.


Which product earned the most money? Which kept the highest margin? Vyntora lets a team answer both from a spreadsheet, check a policy against its source, and test a price change before committing to it.

## Try it with two sales

Sign in, create a workspace and upload the [sample CSV](docs/sample-sales.csv) in **Data management**. Select that report in **Overview**.

| Where | What to try | Expected result |
| --- | --- | --- |
| Overview | Check the report totals | ₹540 revenue, ₹240 gross profit, 44.44% gross margin |
| Copilot | Which product generated the most revenue? | Arc leads with ₹300 |
| Copilot | Which product has the highest margin? | Orbit leads at 50%, compared with Arc at 40% |
| Simulation | Raise all prices by 10% and hold volume and costs fixed | Revenue rises to ₹594 and gross profit to ₹294 |

To test **Knowledge**, upload a text file containing “Our minimum gross margin is 45%.” Ask for the minimum margin and inspect the cited passage. The sample report falls just short of that target.

## Architecture

```mermaid
flowchart TB
    UI["Browser · React and ECharts<br/>Reports, chat and scenario calculations"]
    WEB["Next.js · Vercel<br/>Authenticated API proxy and planner"]
    DB[("Supabase<br/>Auth · PostgreSQL · pgvector")]
    API["FastAPI · Render<br/>File validation, analytics and MiniLM"]
    AI["Google Gemini<br/>Optional planning, chat and transcription"]
    LOCAL["Ollama · optional<br/>Document answer generation"]
    UI <-->|"Session, workspace rows and vector search"| DB
    UI <-->|"Processing and planner requests"| WEB
    WEB -->|"Session and quota checks"| DB
    WEB <-->|"Shared secret over HTTPS"| API
    WEB -.->|"Question and enabled context or audio"| AI
    API -.->|"Retrieved passages"| LOCAL
    classDef primary fill:#253da8,color:#fff,stroke:#243382
    classDef service fill:#edf2ff,color:#152856,stroke:#8398d3
    classDef optional fill:#e4f7f2,color:#104b42,stroke:#48a596
    class UI primary
    class WEB,DB,API service
    class AI,LOCAL optional
```

[Diagram source](docs/architecture.mmd) · Dashed connections are optional.

**Sales.** Next.js checks the session before forwarding uploads to FastAPI. The browser saves validated rows through Supabase under the user's workspace permissions. FastAPI computes dashboard aggregates. Copilot and Simulation use the full selected report, independent of dashboard filters. Money is represented in integer paise.

**Retrieval.** FastAPI splits text into overlapping passages and produces 384-dimensional MiniLM embeddings. The browser stores them in PostgreSQL and retrieves up to four matches using pgvector cosine similarity. The default answer quotes the source. An optional Ollama model can generate an answer from retrieved passages.

**AI and privacy.** Local rules handle supported questions and calculations without a Gemini key. With Gemini enabled, the planner can interpret requests or return conversational advice. It can receive recent chat context, explicitly enabled summaries, business details or document excerpts. Voice transcription sends recorded audio to Google when selected. The planner excludes raw sales rows. Simulations show the effect of assumptions, not a demand forecast.

## Run locally

Use Node.js 24, Python 3.12 and a fresh Supabase project. The commands below assume a POSIX shell.

```bash
git clone --branch feature/module-3-copilot https://github.com/anandurnair/vyntora-ai.git
cd vyntora-ai
```

### 1. Configure Supabase

Apply the [SQL migrations](https://github.com/anandurnair/vyntora-ai/tree/feature/module-3-copilot/supabase/migrations) once in filename order. Enable email/password sign-in. Allow both `http://localhost:3000/dashboard` and `http://localhost:3000/reset` in Auth redirect settings. For public registration, [configure SMTP](https://supabase.com/docs/guides/auth/auth-smtp).

Create `apps/web/.env.local` with your project's public values.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
```

### 2. Start FastAPI

```bash
cd apps/api
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python download_model.py
python -m uvicorn main:app --port 8135
```

Check [API health](http://127.0.0.1:8135/health). Keep the local server bound to loopback.

### 3. Start Next.js

In a second terminal from the repository root, run the following and open [localhost:3000](http://localhost:3000).

```bash
cd apps/web
npm ci
npm run dev
```

To enable Gemini, add `GEMINI_API_KEY`, `VYNTORA_GEMINI_MODEL` and `VYNTORA_PLANNER_USERS` (comma-separated Supabase user UUIDs) to the server environment and restart Next.js. Keep secrets out of Git and client-side variables.

## Verification

Run from the repository root with the Python environment active and web dependencies installed.

```bash
(cd apps/api && python -m unittest)
(cd apps/web && node --test app/*.test.mjs planner.test.mjs && npm run build)
```

Run SQL isolation and quota fixtures only in a disposable test project.

## Deployment

Deploy `apps/api` using the Render blueprint and `apps/web` on Vercel from the application branch. Set Vercel's `API_URL` to the HTTPS Render origin and copy Render's `VYNTORA_API_SECRET` into the matching server-only Vercel variable. Configure the Supabase variables before building and allow the production dashboard and reset URLs.

[Engineering reference](docs/engineering.md) covers file limits, workspace roles, multilingual scenarios, voice controls and quotas.
