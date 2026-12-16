# Module 1 · Sales dashboard
Implemented the synthetic dashboard and transient CSV import. Next.js proxies requests to FastAPI. Each import is validated before replacing browser state. Totals, charts and product rows share a filtered set of sales.

Verified the production build, three Python tests and Chromium checks for category and date filtering, invalid input, narrow layout and sample totals. Three units at ₹100 with cost ₹60 each give ₹300 revenue and ₹120 gross profit.

## Engineering questions
- Why integer paise? Decimal parsing avoids floating point rounding during conversion and totals stay within the JavaScript safe integer range.
- Why aggregate in the browser? The demo is limited to 10,000 rows. For larger inputs, move aggregation to indexed database queries.
- Why avoid averaging product margins? Products have different sales volumes. Divide total gross profit by total revenue.

## Next
Email accounts, workspace roles and saved sales reports are implemented. Next verify real email confirmation and test with two live accounts. Then implement document retrieval, the analytics copilot and scenario comparisons. No live deployment yet.
