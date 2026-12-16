"use client";
import { useEffect, useState, useRef } from "react";
import {
  Sun,
  Moon,
  Upload,
  Layers,
  IndianRupee,
  ChartNoAxesCombined,
  Percent,
  Package,
  Database,
  PanelLeft,
  LayoutDashboard,
  ChartPie,
  ChartSpline,
  Store,
  Menu,
  X,
  ChevronRight,
  Download,
  CircleHelp,
  CalendarDays,
  Filter,
  ArrowUpRight,
  ArrowDownRight,
  Headphones,
  Watch,
  Speaker,
  Lamp,
  Usb,
  Activity,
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
const lightColors = ["#7354e3", "#008c79", "#347acb", "#cb6814", "#c94386"];
const darkColors = ["#9982ff", "#3dd8bb", "#68aaff", "#ffaf76", "#ff85b4"];
function Trend({ rows, light }: { rows: Row[]; light: boolean }) {
  const colors = light ? lightColors : darkColors;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let gone = false,
      dispose = () => {};
    import("echarts").then((ec) => {
      if (gone || !ref.current) return;
      const chart = ec.init(ref.current);
      const days = group(rows, "day");
      chart.setOption({
        grid: { left: 55, right: 18, top: 20, bottom: 32 },
        tooltip: {
          renderMode: "richText",
          trigger: "axis",
          valueFormatter: money,
        },
        xAxis: {
          type: "category",
          boundaryGap: false,
          data: days.map((x) => x.name),
          axisLabel: {
            color: light ? "#59647b" : "#9b9bb3",
            formatter: (d: string) => pretty(d),
          },
          axisLine: { show: false },
          axisTick: { show: false },
        },
        yAxis: {
          type: "value",
          axisLabel: {
            color: light ? "#59647b" : "#9b9bb3",
            formatter: (v: number) =>
              "₹" +
              Intl.NumberFormat("en", { notation: "compact" }).format(v / 100),
          },
          splitLine: {
            lineStyle: { color: light ? "#dde2ed" : "#292938", type: "dashed" },
          },
        },
        series: ["Revenue", "Gross profit"].map((name, i) => ({
          name,
          type: "line",
          showSymbol: days.length < 3,
          smooth: 0.33,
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
  }, [rows, light, colors]);
  return <div ref={ref} style={{ height: 260 }} />;
}

const pretty = (date: string) =>
  new Date(date + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const sections = ["Overview", "Sales trends", "Products", "Categories"];
const itemIcons: Record<string, typeof Package> = {
  "Arc headphones": Headphones,
  "Orbit watch": Watch,
  "Halo speaker": Speaker,
  "Beam lamp": Lamp,
  "Link hub": Usb,
  "Pulse band": Activity,
};
function Spark({ values, color }: { values: number[]; color: string }) {
  const series = values.slice(-30);
  if (series.length < 2) return null;
  const low = Math.min(...series),
    range = Math.max(...series) - low || 1;
  const points = series
    .map((v, i) =>
      [(96 * i) / (series.length - 1), 31 - (28 * (v - low)) / range].join(","),
    )
    .join(" ");
  return (
    <svg className="spark" viewBox="0 0 96 36" aria-hidden>
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}
export default function Page() {
  const [light, setLight] = useState(false);
  const colors = light ? lightColors : darkColors;
  useEffect(() => {
    setLight(document.documentElement.dataset.theme === "light");
  }, []);
  function toggleTheme() {
    const theme = light ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
    setLight(!light);
    try {
      localStorage.setItem("vyntora-theme", theme);
    } catch {}
  }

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

  const [view, go] = useState(0),
    [mini, collapse] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null),
    help = useRef<HTMLDialogElement>(null);
  const by = ["product", "day", "product", "category"][view] as
    "product" | "day" | "category";
  const daily = group(rows, "day");
  const prior = total(
    data.filter((r) => {
      const age = (Date.parse(end) - Date.parse(r.day)) / 86400000;
      return age >= days && age < days * 2 && (!cat || cat === r.category);
    }),
  );
  const compare =
    days &&
    data.length &&
    Date.parse(end) - Date.parse(data[0].day) >= (days * 2 - 1) * 86400000 &&
    prior.units;
  function change(i: number) {
    const a = [t.revenue, t.profit, parseFloat(t.margin), t.units][i],
      b = [prior.revenue, prior.profit, parseFloat(prior.margin), prior.units][
        i
      ];
    if (!compare || !Number.isFinite(a + b) || (!b && i !== 2))
      return <span>Current period</span>;
    const d = i === 2 ? a - b : (100 * (a - b)) / Math.abs(b);
    return (
      <>
        <mark className={d < 0 ? "loss" : ""}>
          {d < 0 ? <ArrowDownRight /> : <ArrowUpRight />}
          {Math.abs(d).toFixed(1)}
          {i === 2 ? " pp" : "%"}
        </mark>
        <span>vs prior {days}d</span>
      </>
    );
  }
  function exportData() {
    const csv = [
      "date,product,category,units,price,cost",
      ...rows.map((r) =>
        [
          r.day,
          ...[r.product, r.category].map(
            (x) =>
              '"' + x.replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"',
          ),
          r.units,
          r.price / 100,
          r.cost / 100,
        ].join(","),
      ),
    ].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "vyntora-sales.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const menu = (
    <nav aria-label="Workspace">
      <strong>
        <i /> <span>Vyntora</span>
        <button
          className="mobile"
          aria-label="Close menu"
          onClick={() => drawer.current?.close()}
        >
          <X />
        </button>
      </strong>
      <div className="workspace">
        <Store />
        <div>
          {file || "Nova Retail"}
          <small>{file ? "Imported file" : "Demo workspace"}</small>
        </div>
      </div>
      <h3>Analytics</h3>
      {[LayoutDashboard, ChartSpline, Package, ChartPie].map((Icon, i) => (
        <button
          key={i}
          title={sections[i]}
          aria-current={view === i ? "page" : undefined}
          onClick={() => {
            go(i);
            drawer.current?.close();
            window.scrollTo(0, 0);
          }}
        >
          <Icon />
          <span>{sections[i]}</span>
        </button>
      ))}
      <h3>Data</h3>
      <button
        title="Import sales"
        disabled={busy}
        onClick={() => {
          drawer.current?.close();
          error("");
          dialog.current?.showModal();
        }}
      >
        <Database />
        <span>Import sales</span>
      </button>
      <button
        title="Export CSV"
        disabled={!rows.length}
        onClick={() => {
          exportData();
          drawer.current?.close();
        }}
      >
        <Download />
        <span>Export CSV</span>
      </button>
      <button
        className="help"
        title="Metrics guide"
        onClick={() => {
          drawer.current?.close();
          help.current?.showModal();
        }}
      >
        <CircleHelp />
        <span>Metrics guide</span>
      </button>
      <div className="profile">
        <u>AN</u>
        <div>
          Anandu R Nair<small>Demo profile</small>
        </div>
      </div>
    </nav>
  );
  return (
    <div className={mini ? "shell mini" : "shell"}>
      <aside>{menu}</aside>
      <dialog className="drawer" ref={drawer} aria-label="Navigation">
        {menu}
      </dialog>
      <div className="content">
        <header>
          <button
            className="desktop"
            aria-label="Toggle sidebar"
            aria-expanded={!mini}
            onClick={() => collapse(!mini)}
          >
            <PanelLeft />
          </button>
          <button
            className="mobile"
            aria-label="Open menu"
            onClick={() => drawer.current?.showModal()}
          >
            <Menu />
          </button>
          <span>Analytics</span>
          <ChevronRight />
          {sections[view]}
          <small>{file ? "CSV session" : "Demo data"}</small>
          <button
            className="theme"
            title={light ? "Switch to dark mode" : "Switch to light mode"}
            aria-label="Light mode"
            aria-pressed={light}
            onClick={toggleTheme}
          >
            {light ? <Moon /> : <Sun />}
          </button>
        </header>
        <main>
          <section>
            <div>
              <h1>{view ? sections[view] : "Sales overview"}</h1>
              <p>
                {rows.length
                  ? pretty(rows[0].day) +
                    " " +
                    rows[0].day.slice(0, 4) +
                    " – " +
                    pretty(rows.at(-1)!.day) +
                    " " +
                    rows.at(-1)!.day.slice(0, 4)
                  : "No records"}
              </p>
            </div>
            <div className="tools">
              <label>
                <Filter />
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
              </label>
              <label>
                <CalendarDays />
                <select
                  aria-label="Period"
                  value={days}
                  onChange={(e) => period(+e.target.value)}
                >
                  {[7, 30, 90, 0].map((n) => (
                    <option key={n} value={n}>
                      {n ? "Last " + n + " days" : "All dates"}
                    </option>
                  ))}
                </select>
              </label>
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
                      <div className="delta">
                        {change(i)}
                        <Spark
                          color={colors[i]}
                          values={daily.map(
                            (d) =>
                              [
                                d.revenue,
                                d.profit,
                                parseFloat(d.margin) || 0,
                                d.units,
                              ][i],
                          )}
                        />
                      </div>
                    </article>
                  ),
                )}
              </div>
              {view < 2 && (
                <div className={view ? "charts full" : "charts"}>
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
                    <Trend rows={rows} light={light} />
                  </article>
                  {!view && (
                    <article>
                      <h2>Revenue by category</h2>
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
                                ? ((x.revenue / t.revenue) * 100).toFixed(1) +
                                  "%"
                                : "—"}
                            </span>
                          </div>
                        ))}
                      </div>
                    </article>
                  )}
                </div>
              )}
              <article id="products">
                <h2>
                  <Layers />
                  {
                    [
                      "Product performance",
                      "Daily breakdown",
                      "Product performance",
                      "Category performance",
                    ][view]
                  }
                </h2>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>
                          {["Product", "Date", "Product", "Category"][view]}
                        </th>
                        <th>Units</th>
                        <th>Revenue {view !== 1 ? "↓" : ""}</th>
                        <th>Cost of goods</th>
                        <th>Gross profit</th>
                        <th>Margin</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group(rows, by)
                        .sort((a, b) =>
                          view === 1
                            ? b.name.localeCompare(a.name)
                            : b.revenue - a.revenue,
                        )
                        .map((x) => (
                          <tr key={x.name}>
                            <td>
                              <div className="product">
                                {by === "product" &&
                                  (() => {
                                    const Icon = Object.hasOwn(
                                      itemIcons,
                                      x.name,
                                    )
                                      ? itemIcons[x.name]
                                      : Package;
                                    return <Icon />;
                                  })()}
                                {x.name}
                              </div>
                            </td>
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
              Use a sample UTF-8 CSV up to 1 MB. Prices and costs are per unit
              in INR. The API validates your file without saving it. Refresh to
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
          <dialog ref={help}>
            <h2>Metrics guide</h2>
            <p>
              Revenue is units sold × unit price. Gross profit subtracts the
              cost of goods sold. Gross margin divides gross profit by revenue.
            </p>
            <p>
              Windows end at the latest sale in the file. Changes compare the
              preceding equal period. Margin changes use percentage points (pp).
              Sparklines show up to 30 recorded days.
            </p>
            <button onClick={() => help.current?.close()}>Close</button>
          </dialog>
        </main>
      </div>
    </div>
  );
}
