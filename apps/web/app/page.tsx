"use client";
import { useEffect, useState, useRef } from "react";
import {
  Upload,
  Layers,
  IndianRupee,
  ChartNoAxesCombined,
  Percent,
  Package,
  Database,
} from "lucide-react";
type Row = {
  day: string;
  product: string;
  category: string;
  price: number;
  cost: number;
  units: number;
};
const money = (n: number) =>
  "₹" + (n / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
function total(rows: Row[]) {
  let revenue = 0,
    profit = 0,
    units = 0;
  for (const r of rows) {
    units += r.units;
    revenue += r.price * r.units;
    profit += (r.price - r.cost) * r.units;
  }
  return {
    revenue,
    profit,
    units,
    margin: revenue ? ((profit / revenue) * 100).toFixed(1) + "%" : "—",
  };
}
function group(rows: Row[], key: "category" | "day" | "product") {
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    if (!groups.has(r[key])) groups.set(r[key], []);
    groups.get(r[key])!.push(r);
  }
  return Array.from(groups, ([name, items]) => ({ name, ...total(items) }));
}
const colors = ["#9c8aff", "#43d9c0", "#68aaff", "#ffaf76", "#ff85b4"];
function Trend({ rows }: { rows: Row[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let gone = false,
      dispose = () => {};
    import("echarts").then((ec) => {
      if (gone || !ref.current) return;
      const chart = ec.init(ref.current);
      const days = group(rows, "day");
      chart.setOption({
        grid: { left: 65, right: 18, top: 20, bottom: 32 },
        tooltip: {
          renderMode: "richText",
          trigger: "axis",
          valueFormatter: money,
        },
        xAxis: {
          type: "category",
          boundaryGap: false,
          data: days.map((x) => x.name),
          axisLabel: { color: "#9b9bb3", formatter: (d: string) => d.slice(5) },
          axisLine: { show: false },
          axisTick: { show: false },
        },
        yAxis: {
          type: "value",
          axisLabel: {
            color: "#9b9bb3",
            formatter: (v: number) =>
              "₹" +
              Intl.NumberFormat("en", { notation: "compact" }).format(v / 100),
          },
          splitLine: { lineStyle: { color: "#292938", type: "dashed" } },
        },
        series: ["Revenue", "Gross profit"].map((name, i) => ({
          name,
          type: "line",
          showSymbol: days.length < 3,
          smooth: 0.23,
          color: colors[i],
          lineStyle: { width: 2.6 },
          areaStyle: {
            color: new ec.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: colors[i] + "70" },
              { offset: 1, color: colors[i] + "00" },
            ]),
          },
          data: days.map((x) => (i ? x.profit : x.revenue)),
        })),
      });
      const obs = new ResizeObserver(() => chart.resize());
      obs.observe(ref.current);
      dispose = () => {
        obs.disconnect();
        chart.dispose();
      };
    });
    return () => {
      gone = true;
      dispose();
    };
  }, [rows]);
  return <div ref={ref} style={{ height: 260 }} />;
}
export default function Page() {
  const [data, set] = useState<Row[]>([]),
    [days, period] = useState(30),
    [cat, choose] = useState(""),
    [err, error] = useState(""),
    [file, label] = useState(""),
    [busy, wait] = useState(true);
  const dialog = useRef<HTMLDialogElement>(null);
  async function load(f?: File) {
    wait(true);
    error("");
    try {
      if (f && f.size > 1000000) throw Error("Choose a file under 1 MB.");
      const res = await fetch(
        f ? "/api/import" : "/api/demo",
        f ? { method: "POST", body: f } : undefined,
      );
      if (!res.ok) throw Error((await res.json()).detail);
      set(await res.json());
      label(f?.name || "");
      choose("");
      period(f ? 0 : 30);
      dialog.current?.close();
    } catch (e) {
      error(e instanceof Error ? e.message : "Failed to load data");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    load();
  }, []);
  const end = data.at(-1)?.day || "2000-01-01";
  const rows = data.filter(
    (r) =>
      (!days || Date.parse(end) - Date.parse(r.day) < days * 86400000) &&
      (!cat || r.category === cat),
  );
  const t = total(rows),
    cats = group(rows, "category").sort((a, b) => b.revenue - a.revenue);
  let offset = 0;
  const ring = cats
    .map((x, i) => {
      const start = offset;
      offset += (100 * x.revenue) / t.revenue;
      return colors[i % 5] + " " + start + "% " + offset + "%";
    })
    .join(",");
  return (
    <>
      <header>
        <nav>
          <strong>
            <i />
            Vyntora
          </strong>
          <a href="#overview">Overview</a>
          <a href="#products">Products</a>
          <small>
            <Database size={15} />
            {file ? "CSV session" : "Demo data"}
          </small>
        </nav>
      </header>
      <main id="overview">
        <section>
          <div>
            <h1>Sales overview</h1>
            <p>
              {file || "Nova Retail"}　/　
              {rows.length
                ? rows[0].day + " – " + rows.at(-1)?.day
                : "No records"}
            </p>
          </div>
          <div className="tools">
            <select
              aria-label="Category"
              value={cat}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">All categories</option>
              {Array.from(new Set(data.map((x) => x.category))).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select
              aria-label="Period"
              value={days}
              onChange={(e) => period(+e.target.value)}
            >
              {[7, 30, 90, 0].map((n) => (
                <option key={n} value={n}>
                  {n ? n + " days" : "All dates"}
                </option>
              ))}
            </select>
            <button
              disabled={busy}
              onClick={() => {
                error("");
                dialog.current?.showModal();
              }}
            >
              <Upload />
              Import CSV
            </button>
          </div>
        </section>
        {file && <button onClick={() => load()}>Restore demo</button>}
        {err && !dialog.current?.open && <p role="alert">{err}</p>}
        {busy ? (
          <p>Loading sales…</p>
        ) : !rows.length ? (
          <p>No sales found. Try all dates or a different category.</p>
        ) : (
          <>
            <div className="stats">
              {[IndianRupee, ChartNoAxesCombined, Percent, Package].map(
                (Icon, i) => (
                  <article key={i}>
                    <div className="key">
                      <Icon color={colors[i]} />
                      {
                        [
                          "Revenue",
                          "Gross profit",
                          "Gross margin",
                          "Units sold",
                        ][i]
                      }
                    </div>
                    <b>
                      {
                        [
                          money(t.revenue),
                          money(t.profit),
                          t.margin,
                          t.units.toLocaleString("en-IN"),
                        ][i]
                      }
                    </b>
                  </article>
                ),
              )}
            </div>
            <div className="charts">
              <article>
                <section>
                  <h2>Sales trend</h2>
                  <div className="key">
                    <em />
                    Revenue
                    <em style={{ background: colors[1] }} />
                    Gross profit
                  </div>
                </section>
                <Trend rows={rows} />
              </article>
              <article>
                <h2>Revenue mix</h2>
                <div
                  className="ring"
                  style={{
                    background: t.revenue
                      ? "conic-gradient(" + ring + ")"
                      : "#333",
                  }}
                >
                  <div>
                    {cats.length}
                    <span>Categories</span>
                  </div>
                </div>
                <div className="legend">
                  {cats.map((x, i) => (
                    <div className="key" key={x.name}>
                      <em style={{ background: colors[i % 5] }} />
                      {x.name}
                      <span>
                        {t.revenue
                          ? ((x.revenue / t.revenue) * 100).toFixed(1) + "%"
                          : "—"}
                      </span>
                    </div>
                  ))}
                </div>
              </article>
            </div>
            <article id="products">
              <h2>
                <Layers />
                Product performance
              </h2>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Units</th>
                      <th>Revenue ↓</th>
                      <th>Cost of goods</th>
                      <th>Gross profit</th>
                      <th>Margin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group(rows, "product")
                      .sort((a, b) => b.revenue - a.revenue)
                      .map((x) => (
                        <tr key={x.name}>
                          <td>{x.name}</td>
                          <td>{x.units}</td>
                          <td>{money(x.revenue)}</td>
                          <td>{money(x.revenue - x.profit)}</td>
                          <td>{money(x.profit)}</td>
                          <td>{x.margin}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </article>
          </>
        )}
        <dialog ref={dialog}>
          <h2>Import sales</h2>
          <p>
            Use a sample UTF-8 CSV up to 1 MB. Prices and costs are per unit in
            INR. The API validates your file without saving it. Refresh to
            reset.
          </p>
          <a
            download="sample.csv"
            href="data:text/csv,date,product,category,units,price,cost%0A2026-06-01,Arc,Audio,3,100,60"
          >
            Download template
          </a>
          <input
            type="file"
            accept=".csv"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) load(f);
              e.target.value = "";
            }}
          />
          {err && <p role="alert">{err}</p>}
          <button
            onClick={() => {
              error("");
              dialog.current?.close();
            }}
          >
            Close
          </button>
        </dialog>
      </main>
    </>
  );
}
