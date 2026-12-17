# Engineering reference

See the [README](../README.md) for setup. Use synthetic data when testing.

## Data contract
In Data management, choose Import sales. Upload a UTF-8 CSV, TSV or single-sheet XLSX, paste a range with headers, or supply an already public Google Sheets tab URL. Google access uses the browser without credentials. If the browser or sheet blocks downloads, paste the range instead. Never make confidential data public for importing. Each import saves a separate snapshot. There is no scheduled sync.

Try [mapped sales](mapped-sales.csv), choose Day first and check for ₹510 revenue and ₹240 gross profit. The invoice IDs are ignored. Review sends the entire source to the API, so remove sensitive columns before uploading. Only mapped fields are saved as sales.

POST /api/import/preview suggests positions using header aliases and shows the first row. POST /api/import accepts six distinct zero-based positions in the x-sales-columns header, e.g. `dmy:2,1,5,3,6,4`. Use mdy: for month first or omit the prefix for ISO dates. Without a mapping header the original field order below is required. Use values only, with ISO dates or Excel date cells. Maximum 1 MB and 10,000 rows. Use synthetic data only. Signed-in workspace imports are saved in Supabase after validation.

    date,product,category,units,price,cost
    2026-06-01,Arc,Audio,3,100,60

Each row represents units sold on one date. Unit price and unit cost are INR with up to two decimal places. The API returns integer paise. The dashboard sums units times unit price for revenue and subtracts units times unit cost for gross profit. Margin is total gross profit divided by total revenue. Zero revenue gives an undefined margin. Date windows end at the latest date in the file. Only dates with records are plotted. Use distinct product names for distinct products.

## Connect accounts
For a fresh Supabase instance apply the SQL in supabase/migrations in filename order once. Skip this step on an instance with these migrations already installed. Enable email and password authentication. Add http://localhost:3000 and your deployed origin to the allowed redirect URLs in Authentication → URL Configuration.

Create apps/web/.env.local using the project Connect panel and restart Next.js. Set the same variables before building a hosted frontend. Use only the public publishable key here.

    NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE_ME

Allow your app origin and its /reset URL in Supabase Auth redirect URLs. Visit /signup to register. Use /login to sign in, /forgot for password recovery and /profile for account and workspace settings. Confirm your email if prompted. Create a workspace and upload the CSV example above. Refresh and check for ₹300 revenue and ₹120 gross profit. Each file creates a separate report. The newest loads by default and the picker offers the most recent 100 reports. Only normalized rows and metadata are stored, not the raw file.

Owners can grant access by verified account email. Editors can import, viewers can read and export. Refresh after membership changes. Test isolation with two accounts in separate browser profiles. The SQL fixtures in tests/isolation.sql are for a disposable local database only.

The hosted API requires a shared secret. Configure HTTPS, request limits and abuse protection before taking production uploads. Database access uses the browser session and row-level security. No service key is needed.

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

Open Knowledge in your workspace, add a text document, then ask a question about it and check the source passage.

For persistent search use a signed-in workspace. Existing installations need the workspace_knowledge migration once. Apply all migrations in order on a new project. Owners and editors can upload and delete. Viewers can search. Only extracted text, page numbers, filenames, metadata and embeddings persist, so treat the database as sensitive. Deletion cascades to passages. Test tests/knowledge.sql only in an isolated disposable database.

- Upload a text PDF (up to 50 pages), Markdown or UTF-8 TXT under 2 MB. No OCR. Split large files at 80 passages. English works best.
- FastAPI extracts overlapping passages, embeds them into 384 dimensions and returns them to the browser. The browser uses the signed-in user's Supabase session to insert each document atomically. Postgres RLS restricts reads and writes by membership.
- pgvector returns up to four passages by cosine similarity (minimum 0.35). Scores are heuristics. Verify important answers against the displayed source text.
- By default MiniLM ranks sentences and returns a direct excerpt. For generative RAG, run Ollama on the API machine, pull an installed model such as qwen2.5:3b and set VYNTORA_OLLAMA_MODEL=qwen2.5:3b before starting FastAPI. The local generator receives the question and passages. On timeout or invalid citation the service falls back to extractive search. Generated answers may be incorrect.
- This is a development setup. The stateless inference endpoints do not have database credentials. Without a local API secret they accept unauthenticated requests and process one request per worker at a time. Before public deployment add authentication, rate limits and sandboxed PDF processing with memory and time limits. Use synthetic documents for testing.

## Module 3 — Business copilot

Open Copilot in the sidebar. Choose a sales report from Overview first. The copilot uses that full report independently of the dashboard filters. No Gemini key is needed for the local rules and calculations.

Try "Which products have the highest margin?", "What about 30 days?", "Compare profit over 7 days" or "Show the revenue trend". Use exact product or category names. The active scope is shown with each result. Verify that scope before using an answer. The parser supports a limited set of questions, not arbitrary SQL, forecasts or causal inference. Periods end on the latest report date. Last month is the calendar month preceding that date. Partial windows may contain gaps. Profit is gross profit. Margin divides total gross profit by total sales. Loss warnings and cost checks are arithmetic suggestions.

The signed-in report comes from the existing Supabase read_sales RPC. Calculations run in the browser using integer paise. The Include documents option runs the Module 2 search against the active workspace and shows cited evidence alongside the sales calculation. It does not automatically interpret a policy as a numeric target. With no local generator installed, the document answer is an excerpt.

Apply the copilot_history migration once after the earlier migrations. Signed-in conversations with a saved report store questions and validated plan fields, not retrieved document text. Use New chat to start a separate thread and History to search and reopen chats for this report. Older unthreaded messages stay together. Earlier messages load in groups of ten. Regeneration and edits append a new exchange. Ask again to refresh citations. Clear history deletes all of your questions for that report. Membership and ownership are required to access history. Treat questions as sensitive.

### Optional Gemini function calling
In apps/web/.env.local configure server-only GEMINI_API_KEY, VYNTORA_GEMINI_MODEL (a Gemini model supporting function calling) and VYNTORA_PLANNER_USERS (comma-separated Supabase Auth UUIDs). Restart Next.js. Leave these unset to disable external planning. Never use NEXT_PUBLIC for the Gemini key. Sign in with an allowed account and select Gemini planner. Conversational requests send your question and up to four prior Gemini text exchanges from this chat to Google. Avoid sensitive details. Raw sales rows are excluded. Open Business context (sliders beside History) to save a private Supabase profile and goal per user and workspace. Local business advice uses the selected full report. Optional Gemini sharing resets on leaving Copilot. Choose summary (dates, totals, up to six categories and leading products), profile, or excerpts separately. Excerpts require Docs and include at most three passages of 600 characters each. Treat model recommendations as hypotheses. Private report history can include details quoted in replies. Clearing profile fields does not erase chat history. Prior Gemini advice is eligible for context only while its sharing categories are enabled. Document replies are excluded from model history. Gemini prose streams into the conversation. Try asking which product earned the most revenue and then “What if I increase its price by 10%?” to compare actual and simulated results over the full report. Greetings and common follow-ups run locally. Gemini can answer conversational questions directly or request analysis or simulation. Report follow-ups use the selected report history locally. Chat messages and replies are stored in private history when a report is active. The browser executes the calculation and falls back to local rules on failure. Configure provider spending caps separately from the application quotas.

From apps/web run `node app/insights.test.mjs` and `npm run build`. With both servers running, test suggested prompts, check chart figures against Overview, switch reports and confirm private history with two accounts. Verify citations after deleting a source.

## Module 4 — Business simulation

Select a report in Overview, then choose Simulation. It uses the whole report, regardless of dashboard date and category filters. Try “What if prices rise 10% and volume drops 5%?” in Copilot or Simulation. The local parser recognizes simple whole percentages for selling price, sales volume, unit cost, operating expenses and target gross margin. Separate changes with “and”. Each prompt starts from baseline, so check the displayed assumptions before comparing.

- Selling price and volume multiply revenue. Unit cost and volume multiply cost of goods. Aggregate totals round to paise. Fractional volume represents expected units at a constant product mix.
- Operating expenses are optional fixed costs for the full period in INR. Gross profit excludes these expenses. Enter zero explicitly if there are none. Break-even units round up using the average contribution per projected unit and require positive contribution.
- The gross margin target assumes unchanged projected volume and cost. Required revenue equals projected cost of goods divided by one minus the target margin fraction. Volume alone cannot increase margin at an unchanged mix.
- Compare up to three sets of assumptions in memory. They share the same base expenses and reset on report change or reload. No writes to sales records or schema changes.
- In a signed-in workspace, Explain with Gemini sends aggregate amounts and assumptions to the same authorized server route as the planner. This optional action shares financial totals with Google. Check any advice against the calculated figures. Calculations and prompt parsing run locally even when Gemini is unavailable.

Run node app/simulation.test.mjs from apps/web for financial checks. Use node planner.test.mjs on Node 24 for mocked AI route tests.

### Multilingual scenarios

Simulation detects English, Malayalam, Manglish (Malayalam in Latin letters), Hindi and Tamil. Use Response language to choose the summary and optional Gemini explanation language. The rest of the interface remains in English.

Try these equivalent scenarios in Simulation or Copilot.

- Increase prices by 10% and reduce volume by 5%
- വില 10% കൂട്ടിയാൽ വിൽപ്പന 5% കുറഞ്ഞാൽ
- Price 10% koottiyal sales 5% kurayum
- कीमत 10% बढ़ाएं और बिक्री 5% घटाएं
- விலையை 10% அதிகரித்து விற்பனையை 5% குறைத்தால்

In a signed-in workspace enable Gemini planner to send only the question to the model for structured scenario interpretation. Without Gemini, the local parser covers common phrases with explicit whole percentages. When a model response conflicts with recognized values, Vyntora can use local interpretation instead. Verify the displayed assumptions, especially for ambiguous requests. The financial calculations run locally. Explain with Gemini is a separate opt-in action sharing aggregate results and assumptions.

Run node app/languages.test.mjs in apps/web for multilingual scenarios and node planner.test.mjs on Node 24 for simulated Gemini calls.

### Voice questions

Open Copilot or Simulation on localhost or HTTPS. In a signed-in workspace the default Speak action uses Gemini Audio with the same server model, API key and user allowlist as the planner. It works independently of the text planner toggle. Use a Gemini model supporting inline audio and structured JSON.

Speak captures one question. After a pause, Send now, or 28 seconds, the browser sends a mono 16 kHz WAV to the authenticated Next.js planner. Stop during recording discards the clip. Once sent, cancellation cannot recall it. Google receives the audio. Vyntora does not persist the recording. Saved report history can retain the English interpretation as a question. Never record sensitive conversations without permission.

Gemini returns a transcript, language and English interpretation. Check these against the displayed assumptions. English, Malayalam, Hindi, Tamil and mixed Malayalam-English (Manglish) are supported for detection. Speech playback uses installed browser voices. Short spoken metric summaries and simulation results follow the detected language. The dashboard, detailed commentary and retrieved documents may remain in English. Browser support, microphone quality and accents affect results.

Voice settings offers manual browser speech recognition.  If Gemini is unavailable, select Try browser voice and repeat the question. Browser speech services may process audio online. Type instead if microphone permission is unavailable.

Run node planner.test.mjs on Node 24 for mocked transcription, authorization and size checks. To test live, ask for total revenue in Malayalam, then a price increase in Hindi without changing language settings.

### Business memory and service limits

Apply the memory_quota migration after copilot_history. The planner refuses requests if the usage check fails. The connected project has this migration. Save existing browser-only preferences once in Copilot → Business context to sync them. Clearing fields and saving removes their values. Losing membership deletes the associated profile. The last successful save wins across devices. External sharing choices stay temporary.

- Each allowlisted account gets 12 planner submissions per UTC minute and 200 per UTC day across instances. Includes voice and simulation. A failed generation consumes a slot. Internal retries count as part of the same submission. This is not a token budget. JSON requests are capped at 48 KiB.
- FastAPI has shared per-worker rolling limits of 20 imports, 60 knowledge calls and 240 analytics calls per minute. Keep the stateless API private behind the Next.js proxy and apply client-specific limits at the gateway. In-process limits reset on restart and cannot prevent one user exhausting the shared pool.
- Run tests/isolation.sql, tests/quota.sql and tests/knowledge.sql separately on a test project. They use synthetic identities and roll back. Run python -m unittest and python eval_rag.py in apps/api after downloading the model. The benchmark tests six English paraphrases and two unrelated questions with local embeddings and extractive answers. It does not measure production accuracy.
- Verify a real provider call with a configured, allowlisted test account. Enable Gemini and sales summary sharing. Ask for business insights and an action plan, then ask about pricing. Check the model attribution, cited products and costs against the active report. Disable sharing and start a new chat before testing unrelated questions.

## Weekly analysis in Copilot

Import [eight weeks of synthetic sales](weekly-sales.csv). Ask “Why is profit falling despite rising revenue?” The last week adds ₹840 in revenue, but Arc costs rise by ₹2,730 and Orbit costs rise by ₹490. Gross profit falls by ₹2,380. This attributes the change to recorded transactions. The report cannot establish why the supplier price changed.

Ask “Forecast revenue for the next 7 days”. The estimate is ₹17,500 for June 26 through July 2, based on three weekly totals of ₹16,660, ₹17,500 and ₹18,340. The five earlier rolling forecasts each miss revenue by ₹1,680. A rising series exposes the lag in this baseline.

Both answers use the full report locally. Each day must have at least one record for the trailing 14 days (comparison) or 28 days (forecast). Up to 12 weeks contribute to error estimates. Past absolute errors describe historical performance, not a confidence interval.
