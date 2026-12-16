import csv
import io
import random
import re
from datetime import date, timedelta
from decimal import Decimal
from fastapi import FastAPI, HTTPException, Request

app = FastAPI(title="Vyntora")
columns = ["date", "product", "category", "units", "price", "cost"]


def parse(text):
    reader = csv.reader(io.StringIO(text.lstrip("\ufeff")), strict=True)
    rows = []
    try:
        if next(reader, []) != columns:
            raise HTTPException(422, "Expected columns in order: " + ", ".join(columns))
        for row in reader:
            if not row:
                continue
            day, product, category, units, price, cost = map(str.strip, row)
            valid = (date.fromisoformat(day).isoformat() == day and
                     all(0 < len(s) <= 60 for s in (product, category)) and
                     re.fullmatch(r"[1-9][0-9]{0,4}", units) and
                     all(re.fullmatch(r"[0-9]{1,6}(\.[0-9]{1,2})?", m) for m in (price, cost)))
            if not valid or len(rows) >= 10000:
                raise ValueError()
            rows.append(dict(day=day, product=product, category=category, units=int(units),
                             price=int(Decimal(price)*100), cost=int(Decimal(cost)*100)))
    except (ValueError, csv.Error):
        raise HTTPException(422, f"Check fields near line {reader.line_num}. Maximum 10,000 rows.")
    if not rows or sum(r["units"]*max(r["price"],r["cost"]) for r in rows)>2**53-1:
        raise HTTPException(422, "Empty file or total exceeds supported range.")
    return sorted(rows, key=lambda r:r["day"])


@app.get("/api/demo")
def demo():
    rng = random.Random(27)
    rows = []
    for i in range(180):
        day = date(2026, 1, 2) + timedelta(days=i)
        for product, category, price, cost in [
            ("Arc headphones","Audio",3490,1980+i*4),
            ("Halo speaker","Audio",1690,870),
            ("Orbit watch","Wearables",2790,1700),
            ("Pulse band","Wearables",1290,730),
            ("Beam lamp","Home",1900,890),
            ("Link hub","Accessories",1190,520)]:
            units = int(rng.randint(2,10)*(1+i/320)*(1.35 if day.weekday()>4 else 1))
            rows.append(dict(day=str(day),product=product,category=category,units=units,
                             price=price*100,cost=cost*100))
    return rows


@app.post("/api/import")
async def upload(request: Request):
    data = bytearray()
    async for part in request.stream():
        if len(data)+len(part)>1000000:
            raise HTTPException(413,"Choose a CSV under 1 MB.")
        data.extend(part)
    try:
        return parse(data.decode())
    except UnicodeError:
        raise HTTPException(422,"Save as UTF-8 CSV.")
