# Vyntora
Sales analytics for a fictional electronics retailer. Module 1 is in development. Try the seeded dataset or import synthetic sales to explore revenue, gross profit and category mix.

## Local setup
Use Python 3.11+ and Node 22+. In one terminal run

    cd apps/api
    python -m venv .venv
    source .venv/bin/activate
    pip install -r requirements.txt
    python -m unittest
    python -m uvicorn main:app --port 8135

In another terminal run

    cd apps/web
    npm ci
    npm run dev

Open http://localhost:3000. Next.js proxies /api to FastAPI. Set API_URL before building for another backend. Run npm run build and npm start to test production mode.

## Data contract
GET /api/demo generates 180 days of repeatable sales. POST /api/import accepts raw UTF-8 CSV or single-sheet XLSX with the exact header below. Use values only, with ISO dates or Excel date cells. Maximum 1 MB and 10,000 rows. Use synthetic data only. Guest imports are temporary. Signed-in workspace imports are saved in Supabase after validation.

    date,product,category,units,price,cost
    2026-06-01,Arc,Audio,3,100,60

Each row represents units sold on one date. Unit price and unit cost are INR with up to two decimal places. The API returns integer paise. The dashboard sums units times unit price for revenue and subtracts units times unit cost for gross profit. Margin is total gross profit divided by total revenue. Zero revenue gives an undefined margin. Date windows end at the latest date in the file. Only dates with records are plotted. Use distinct product names for distinct products.

## Connect accounts
For a fresh Supabase instance apply the SQL in supabase/migrations in filename order once. Skip this step on an instance with these migrations already installed. Enable email and password authentication. Add http://localhost:3000 and your deployed origin to the allowed redirect URLs in Authentication → URL Configuration.

Create apps/web/.env.local using the project Connect panel and restart Next.js. Set the same variables before building a hosted frontend. Use only the public publishable key here.

    NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE_ME

Choose Sign in → Create account. Confirm your email if prompted. Create a workspace and upload the CSV example above. Refresh and check for ₹300 revenue and ₹120 gross profit. Each file creates a separate report. The newest loads by default and the picker offers the most recent 100 reports. Only normalized rows and metadata are stored, not the raw file.

Owners can grant access by verified account email. Editors can import, viewers can read and export. Refresh after membership changes. Test isolation with two accounts in separate browser profiles. The SQL fixtures in tests/isolation.sql are for a disposable local database only.

The FastAPI validation endpoint remains public and stateless. Configure HTTPS, request limits and abuse protection before taking production uploads. Database access uses the browser session and row-level security. No service key is needed.

## Analytics
POST /api/analytics takes a JSON array of [ISO date, category, units, unit price in paise, unit cost in paise] rows. It returns revenue, gross profit and units by category and across all categories (empty category). Positive day counts indicate current 7, 30 or 90 day windows. Negative counts indicate the immediately preceding window. Zero represents the full report.

The dashboard requests these metrics once on load or import, including when reopening saved reports. FastAPI receives those fields for calculation without storing them. Names of products are omitted from analytics requests. Charts, tables and margin formatting remain in the browser. Restart both services after updating the Python dependencies.

## Module 2 — Knowledge

Use Python 3.11 or 3.12. From apps/api with the virtual environment active, run

    python -m pip install -r requirements.txt
    python download_model.py
    python -m unittest
    python -m uvicorn main:app --port 8135

The downloader verifies SHA-256 hashes for the quantized Xenova/all-MiniLM-L6-v2 ONNX export and tokenizer from Hugging Face (~24 MB). Model files stay in apps/api/.models. The API runs inference locally on CPU. No model key is needed.

Start the web app as above. Open Knowledge in the sidebar, choose Try a sample policy in demo mode, then Find answer. Expect a 30-day return window with the first page linked. Demo documents remain in browser memory until leaving Knowledge. Demo inference sends the upload and questions to your FastAPI server.

For persistent search use a signed-in workspace. Existing installations need the workspace_knowledge migration once. Apply all migrations in order on a new project. Owners and editors can upload and delete. Viewers can search. Only extracted text, page numbers, filenames, metadata and embeddings persist, so treat the database as sensitive. Deletion cascades to passages. Test tests/knowledge.sql only in an isolated disposable database.

- Upload a text PDF (up to 50 pages), Markdown or UTF-8 TXT under 2 MB. No OCR. Split large files at 80 passages. English works best.
- FastAPI extracts overlapping passages, embeds them into 384 dimensions and returns them to the browser. The browser uses the signed-in user's Supabase session to insert each document atomically. Postgres RLS restricts reads and writes by membership.
- pgvector returns up to four passages by cosine similarity (minimum 0.35). Demo mode uses the equivalent in-memory dot product. Scores are heuristics. Verify important answers against the displayed source text.
- By default MiniLM ranks sentences and returns a direct excerpt. For generative RAG, run Ollama on the API machine, pull an installed model such as qwen2.5:3b and set VYNTORA_OLLAMA_MODEL=qwen2.5:3b before starting FastAPI. The local generator receives the question and passages. On timeout or invalid citation the service falls back to extractive search. Generated answers may be incorrect.
- This is a development setup. The stateless inference endpoints do not have database credentials. They accept unauthenticated requests for the demo and process one request per worker at a time. Before public deployment add authentication, rate limits and sandboxed PDF processing with memory and time limits. Use synthetic documents for testing.
