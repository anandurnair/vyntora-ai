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
GET /api/demo generates 180 days of repeatable sales. POST /api/import accepts raw UTF-8 CSV with the exact header below. Maximum 1 MB and 10,000 rows. Use synthetic data only. There is no authentication or persistent storage yet.

    date,product,category,units,price,cost
    2026-06-01,Arc,Audio,3,100,60

Each row represents units sold on one date. Unit price and unit cost are INR with up to two decimal places. The API returns integer paise. The dashboard sums units times unit price for revenue and subtracts units times unit cost for gross profit. Margin is total gross profit divided by total revenue. Zero revenue gives an undefined margin. Date windows end at the latest date in the file. Only dates with records are plotted. Use distinct product names for distinct products.
