from datetime import datetime
from zipfile import ZipFile
from openpyxl import load_workbook
from starlette.concurrency import run_in_threadpool
from collections import defaultdict, deque
from time import monotonic
from fastapi.responses import JSONResponse
import json


import csv
import io
import re
from datetime import date
from decimal import Decimal
from fastapi import FastAPI, HTTPException, Request

from knowledge import router as knowledge_router
import os
import secrets

app = FastAPI(title="Vyntora", docs_url=None, redoc_url=None, openapi_url=None)
api_secret = os.environ.get("VYNTORA_API_SECRET")
if os.environ.get("RENDER") and not api_secret:
    raise RuntimeError("VYNTORA_API_SECRET is required on Render")


@app.get("/health")
def health():
    return {"ok": True}

app.include_router(knowledge_router)

# Per-worker overload protection. Paid model usage is enforced separately in Postgres.
windows = {"knowledge": (60, deque()), "import": (20, deque()), "analytics": (240, deque())}


def admit(bucket, now):
    limit, arrivals = windows[bucket]
    while arrivals and now - arrivals[0] >= 60:
        arrivals.popleft()
    if len(arrivals) >= limit:
        return False
    arrivals.append(now)
    return True


@app.middleware("http")
async def limit_processing(request: Request, call_next):
    if api_secret and request.url.path != "/health" and not secrets.compare_digest(
        request.headers.get("x-vyntora-key", "").encode(), api_secret.encode()
    ):
        return JSONResponse({"detail": "Access denied."}, status_code=403)
    bucket = request.url.path.split("/")[2:3]
    if request.method == "POST" and bucket and bucket[0] in windows and not admit(bucket[0], monotonic()):
        return JSONResponse({"detail": "Processing limit reached. Retry in a minute."},
                            status_code=429, headers={"Retry-After": "60"})
    return await call_next(request)

columns = ["date", "product", "category", "units", "price", "cost"]


aliases = [
    {"date", "orderdate", "invoicedate", "saledate", "transactiondate", "createdat"},
    {"product", "item", "productname", "itemname", "lineitemname", "sku"},
    {"category", "productcategory", "department", "producttype", "itemgroup"},
    {"units", "qty", "quantity", "unitssold", "lineitemquantity"},
    {"price", "unitprice", "sellingprice", "rate", "lineitemprice", "salesprice"},
    {"cost", "unitcost", "purchaseprice", "costperitem", "costprice"},
]


def parse(text, mapping=None, preview=False):
    text = text.lstrip("\ufeff")
    first = text.partition("\n")[0]
    separator = max((",", "\t", ";"), key=first.count)
    reader = csv.reader(io.StringIO(text, newline=""), delimiter=separator, strict=True)
    rows = []
    try:
        header = next(reader, [])
        if not 6 <= len(header) <= 64 or any(len(h)>160 for h in header):
            raise HTTPException(422, "Provide 6 to 64 columns with a header row.")
        if preview:
            sample = next((row for row in reader if row), None)
            if not sample or len(sample) != len(header):
                raise HTTPException(422, "Check the first sales row against the headers.")
            keys = [re.sub("[^a-z0-9]", "", h.lower()) for h in header]
            suggestions = []
            for names in aliases:
                matches = [i for i, k in enumerate(keys) if k in names]
                suggestions.append(matches[0] if len(matches)==1 else -1)
            return dict(header=header, sample=[v[:80] for v in sample], mapping=suggestions)
        if mapping is not None:
            order = "iso"
            if mapping.startswith(("dmy:", "mdy:")):
                order, mapping = mapping.split(":", 1)
            if not re.fullmatch(r"[0-9]{1,2}(,[0-9]{1,2}){5}", mapping):
                raise HTTPException(422, "Choose six source columns.")
            indices = list(map(int, mapping.split(",")))
            if len(set(indices)) != 6 or max(indices) >= len(header):
                raise HTTPException(422, "Choose a different source column for each field.")
        elif header != columns:
            raise HTTPException(422, "Expected columns in order: " + ", ".join(columns))
        for row in reader:
            if not row:
                continue
            if len(row) != len(header):
                raise HTTPException(422, f"Column count differs from the header near line {reader.line_num}.")
            if mapping is not None:
                row = [row[i] for i in indices]
            day, product, category, units, price, cost = map(str.strip, row)
            line = reader.line_num
            if len(rows) >= 10000:
                raise HTTPException(422, "Split the file into reports of up to 10,000 sales.")
            try:
                if mapping is not None:
                    if order != "iso" and re.fullmatch(r"\d{1,2}[/.-]\d{1,2}[/.-]\d{4}", day):
                        fmt = "%d/%m/%Y" if order == "dmy" else "%m/%d/%Y"
                        day = datetime.strptime(re.sub(r"[.-]", "/", day), fmt).date().isoformat()
                    if re.fullmatch(r"\d{4}-\d{2}-\d{2}[T ].+", day):
                        day = datetime.fromisoformat(day).date().isoformat()
                    price, cost = (v.removeprefix("₹").strip() for v in (price, cost))
                if date.fromisoformat(day).isoformat() != day:
                    raise ValueError()
            except ValueError:
                raise HTTPException(422, f"Invalid date on line {line}. Check the date order or use YYYY-MM-DD.")
            for field, value in (("Product", product), ("Category", category)):
                if not 0 < len(value) <= 60:
                    raise HTTPException(422, f"{field} on line {line} must contain 1–60 characters.")
            if not re.fullmatch(r"[1-9][0-9]{0,4}", units):
                raise HTTPException(422, f"Units on line {line} must be a whole number from 1 to 99,999.")
            for field, value in (("Unit price", price), ("Unit cost", cost)):
                if not re.fullmatch(r"[0-9]{1,6}(\.[0-9]{1,2})?", value):
                    raise HTTPException(422, f"{field} on line {line} must be 0 to 999999.99 without commas.")
            rows.append(dict(day=day, product=product, category=category, units=int(units),
                             price=int(Decimal(price)*100), cost=int(Decimal(cost)*100)))
    except (ValueError, csv.Error):
        raise HTTPException(422, f"Check the CSV quoting near line {reader.line_num}.")
    if not rows or sum(r["units"]*max(r["price"],r["cost"]) for r in rows)>2**53-1:
        raise HTTPException(422, "Empty file or total exceeds supported range.")
    return sorted(rows, key=lambda r:r["day"])


async def bounded_body(request, limit):
    data = bytearray()
    async for part in request.stream():
        if len(data) + len(part) > limit:
            raise HTTPException(413, "Request exceeds size limit.")
        data.extend(part)
    return bytes(data)


def excel(data, mapping=None, preview=False):
    stream = io.BytesIO(data)
    with ZipFile(stream) as package:
        files = package.infolist()
        if (len(files) > 150 or sum(f.file_size for f in files) > 12000000
                or any(f.filename.lower().endswith(".bin") for f in files)):
            raise HTTPException(422, "Use a smaller workbook without macros.")
    book = load_workbook(stream, read_only=True, keep_links=False)
    try:
        if len(book.sheetnames) != 1 or not book.worksheets:
            raise HTTPException(422, "Provide exactly one worksheet.")
        sheet = book.worksheets[0]
        sheet.reset_dimensions()
        output = io.StringIO()
        writer = csv.writer(output)
        for i, row in enumerate(sheet.rows, 1):
            if i > 10001 or len(row) > 64:
                raise HTTPException(422, "Expected up to 64 columns and up to 10,000 sales.")
            values = []
            for cell in row:
                if cell.data_type in ("f", "e"):
                    raise HTTPException(422, f"Replace formulas or errors with values on row {i}.")
                v = cell.value
                values.append(v.date() if isinstance(v, datetime) else v)
            if any(v is not None for v in values):
                writer.writerow(values)
            if output.tell() > 4000000:
                raise HTTPException(422, "Worksheet exceeds text limit.")
        return parse(output.getvalue(), mapping, preview)
    finally:
        book.close()


def decode_sales(data, mapping=None, preview=False):
    if data.startswith(b"PK"):
        try:
            return excel(data, mapping, preview)
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(422, "Cannot read workbook. Save as XLSX without encryption.") from exc
    try:
        return parse(data.decode(), mapping, preview)
    except UnicodeError:
        raise HTTPException(422, "Save as UTF-8 CSV or XLSX.")


@app.post("/api/import/preview")
async def preview_sales(request: Request):
    return await run_in_threadpool(decode_sales, await bounded_body(request, 1000000), None, True)


@app.post("/api/import")
async def upload(request: Request):
    return await run_in_threadpool(decode_sales, await bounded_body(request, 1000000),
                                   request.headers.get("x-sales-columns"))


def summarize(body):
    # Only dates, category and numeric fields are needed for KPI comparisons.
    try:
        rows = json.loads(body)
        if not isinstance(rows, list) or not 1 <= len(rows) <= 10000:
            raise ValueError
        end = max(date.fromisoformat(row[0]) for row in rows)
        totals = defaultdict(lambda: dict(revenue=0, profit=0, units=0))
        exposure = 0
        for day, category, units, price, cost in rows:
            if (not isinstance(category, str) or not 1 <= len(category) <= 60
                    or any(type(x) is not int for x in (units, price, cost))
                    or not 1 <= units <= 99999 or min(price,cost) < 0
                    or max(price,cost) > 99999999):
                raise ValueError
            exposure += units * max(price,cost)
            if exposure > 2**53-1:
                raise ValueError
            age = (end - date.fromisoformat(day)).days
            for period in (0, 7, 30, 90):
                if period and age >= period * 2:
                    continue
                window = -period if period and age >= period else period
                for key in ("", category):
                    item = totals[window, key]
                    item["units"] += units
                    item["revenue"] += price * units
                    item["profit"] += (price - cost) * units
        return [dict(days=d, category=c, **v) for (d,c),v in totals.items()]
    except (ValueError, TypeError, KeyError, IndexError, RecursionError, OverflowError):
        raise HTTPException(422, "Invalid sales for analysis.")


@app.post("/api/analytics")
async def analytics(request: Request):
    return await run_in_threadpool(summarize, await bounded_body(request, 5000000))
