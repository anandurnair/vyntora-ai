"use client";
import Knowledge from "./Knowledge";
import Copilot from "./Copilot";
import Simulation from "./Simulation";
import { BookOpen, Sparkles, SlidersHorizontal } from "lucide-react";
import Picker from "./Picker";
import { useEffect, useState, useRef } from "react";
import {
  Sun,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  FileSpreadsheet,
  Moon,
  Upload,
  Layers,
  IndianRupee,
  ChartNoAxesCombined,
  Percent,
  Package,
  Database,
  PanelLeftClose,
  PanelLeftOpen,
  LayoutDashboard,
  ChartPie,
  ChartSpline,
  Store,
  Menu,
  X,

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
const lightColors = ["#385fe8", "#009785", "#9262dc", "#e79931", "#be4376"];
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
        animation: !matchMedia("(prefers-reduced-motion: reduce)").matches,
        textStyle: { fontFamily: "Inter Variable, sans-serif" },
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
          smooth: 0.26,
          color: colors[i],
          lineStyle: { width: 2.6 },
          areaStyle: {
            color: new ec.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: colors[i] + (light ? "40" : "70") },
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
const sections = [
  "Overview",
  "Sales trends",
  "Products",
  "Categories",
  "Knowledge",
  "Copilot",
  "Simulation",
];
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
import {
  Accounts,
  AccountButton,
  db,
  Snapshots,
  type Account,
} from "./Workspace";
export default function Page() {
  return (
    <Accounts>
      {(account) => (
        <Dashboard key={account.space?.id || "demo"} account={account} />
      )}
    </Accounts>
  );
}
function Dashboard({ account }: { account: Account }) {
  const space = account.space,
    viewer = space?.role === "viewer";
  const [scenarioState,saveScenarios] = useState<any>(null);
  const [batch, setBatch] = useState("");
  const [light, setLight] = useState(true);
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
  const [selected, pick] = useState<File>();
  const [sort, order] = useState({ column: 2, dir: -1 });
  const request = useRef<AbortController | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  type KPI = {
    days: number;
    category: string;
    units: number;
    revenue: number;
    profit: number;
  };
  const [metrics, updateMetrics] = useState<KPI[]>([]);
  async function analyze(input: Row[], signal: AbortSignal): Promise<KPI[]> {
    const response = await fetch("/api/analytics", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        input.map((r) => [r.day, r.category, r.units, r.price, r.cost]),
      ),
    });
    if (!response.ok)
      throw Error("Sales analysis failed. Check the API and retry.");
    return response.json();
  }
  async function load(f?: File, requested?: string) {
    request.current?.abort();
    const task = new AbortController();
    request.current = task;
    wait(true);
    error("");
    try {
      if (f && f.size > 1000000) throw Error("Choose a file under 1 MB.");
      if (space && !f) {
        let query = db!
          .from("sales_imports")
          .select("id,filename")
          .eq("workspace_id", space.id);
        if (requested) query = query.eq("id", requested);
        const { data: info, error: failure } = await query
          .order("created_at", { ascending: false })
          .limit(1)
          .abortSignal(task.signal)
          .maybeSingle();
        if (failure) throw Error(failure.message);
        if (task.signal.aborted) return;
        if (!info) {
          set([]);
          label("");
          setBatch("");
          return;
        }
        const read = await db!
          .rpc("read_sales", { w: space.id, batch: info.id })
          .abortSignal(task.signal);
        if (read.error || !read.data)
          throw Error(read.error?.message || "Import unavailable");
        if (task.signal.aborted) return;
        const stats = await analyze(read.data, task.signal);
        if (task.signal.aborted) return;
        updateMetrics(stats);
        set(read.data);
        label(info.filename);
        setBatch(info.id);
        choose("");
        period(0);
        return;
      }
      const res = await fetch(f ? "/api/import" : "/api/demo", {
        signal: task.signal,
        ...(f ? { method: "POST", body: f } : {}),
      });
      if (!res.ok)
        throw Error(
          (await res.json().catch(() => null))?.detail ||
            "Unable to load sales. Please try again.",
        );
      const result = await res.json();
      if (task.signal.aborted) return;
      const stats = await analyze(result, task.signal);
      if (task.signal.aborted) return;
      if (space && f) {
        const saved = await db!.rpc("save_sales", {
          w: space.id,
          filename: f.name,
          entries: result,
        });
        if (saved.error) throw Error(saved.error.message);
        if (task.signal.aborted) return;
        setBatch(saved.data);
      }
      updateMetrics(stats);
      set(result);
      label(f?.name || "");
      choose("");
      period(f ? 0 : 30);
      dialog.current?.close();
    } catch (e) {
      if (!task.signal.aborted)
        error(e instanceof Error ? e.message : "Failed to load data");
    } finally {
      if (request.current === task) wait(false);
    }
  }
  useEffect(() => {
    load();
    return () => request.current?.abort();
  }, []);
  const end = data.at(-1)?.day || "2000-01-01";
  const rows = data.filter(
    (r) =>
      (!days || Date.parse(end) - Date.parse(r.day) < days * 86400000) &&
      (!cat || r.category === cat),
  );
  function metric(window: number) {
    const item = metrics.find((m) => m.days === window && m.category === cat);
    if (!item) return total([]);
    return {
      ...item,
      margin: item.revenue
        ? ((item.profit / item.revenue) * 100).toFixed(1) + "%"
        : "—",
    };
  }
  const t = metric(days),
    cats = group(rows, "category").sort((a, b) => b.revenue - a.revenue);
  let offset = 0;
  const mix =
    cats.length > 5
      ? [
          ...cats.slice(0, 4),
          {
            name: "All remaining",
            revenue: cats.slice(4).reduce((a, x) => a + x.revenue, 0),
          },
        ]
      : cats;
  const ring = mix
    .map((x, i) => {
      const start = offset;
      offset += (100 * x.revenue) / t.revenue;
      return colors[i % 5] + " " + start + "% " + offset + "%";
    })
    .join(",");

  const [view, go] = useState(0),
    [mini, collapse] = useState(false);
  const title = ["Sales overview", "Sales trends", "Products", "Categories", "Knowledge", "Business copilot", "Business simulation"][view];
  useEffect(() => { document.title = title + " · Vyntora" }, [title]);
  const drawer = useRef<HTMLDialogElement>(null),
    help = useRef<HTMLDialogElement>(null);
  const by = ["product", "day", "product", "category"][view] as
    "product" | "day" | "category";
  const columns = [
    ["Product", "Date", "Product", "Category"][view],
    "Units",
    "Revenue",
    "Cost of goods",
    "Gross profit",
    "Margin",
  ];
  type Summary = ReturnType<typeof group>[number];
  function compareRow(a: Summary, b: Summary) {
    if (sort.column === 0) return sort.dir * a.name.localeCompare(b.name);
    if (sort.column === 5 && (!a.revenue || !b.revenue))
      return Number(!a.revenue) - Number(!b.revenue);
    const value = (x: Summary) =>
      [
        0,
        x.units,
        x.revenue,
        x.revenue - x.profit,
        x.profit,
        x.profit / x.revenue,
      ][sort.column];
    return sort.dir * (value(a) - value(b));
  }
  const daily = group(rows, "day");
  const prior = metric(-days);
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
          <span className="sr">
            {d < 0 ? "Down" : d > 0 ? "Up" : "Unchanged"}
          </span>
          {d < 0 ? <ArrowDownRight /> : d > 0 ? <ArrowUpRight /> : null}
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
          className="desktop"
          aria-expanded={!mini}
          title={mini ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={mini ? "Expand sidebar" : "Collapse sidebar"}
          onClick={() => collapse(!mini)}
        >
          {mini ? <PanelLeftOpen /> : <PanelLeftClose />}
        </button>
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
          {space?.name || file || "Nova Retail"}
          <small>
            {space ? space.role : file ? "Imported file" : "Demo workspace"}
          </small>
        </div>
      </div>
      <h3>Analytics</h3>
      {[LayoutDashboard, ChartSpline, Package, ChartPie, BookOpen, Sparkles, SlidersHorizontal].map(
        (Icon, i) => (
          <button
            key={i}
            title={sections[i]}
            aria-label={sections[i]}
            aria-current={view === i ? "page" : undefined}
            onClick={() => {
              order({ column: i === 1 ? 0 : 2, dir: -1 });
              go(i);
              drawer.current?.close();
              window.scrollTo(0, 0);
            }}
          >
            <Icon />
            <span>{sections[i]}</span>
          </button>
        ),
      )}
      <h3>Data</h3>
      <button
        title="Import sales"
        disabled={viewer || busy}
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
        <AccountButton
          account={{
            ...account,
            open: () => {
              drawer.current?.close();
              account.open();
            },
          }}
        />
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
            className="mobile"
            aria-label="Open menu"
            onClick={() => drawer.current?.showModal()}
          >
            <Menu />
          </button>
          <h1>{title}</h1>
          <small>
            {space ? space.role : file ? "Temporary import" : "Demo data"}
          </small>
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
          {(view===5 || view===6) && busy ? <div className="loadingReport" role="status">Loading report…<i/><i/></div>
          : (view===5||view===6)&&err&&!data.length ? <article className="empty" role="alert"><h2>Report unavailable</h2><button onClick={()=>load()}>Retry</button></article>
          : view===6&&!data.length ? <article className="empty"><Database/><h2>Add sales to start a simulation</h2>{viewer?<p>Ask an editor to import a report.</p>:<button onClick={()=>dialog.current?.showModal()}>Import sales</button>}</article>
          : view === 6 ? (
              <Simulation data={data} file={file} workspace={space?.id}
                state={scenarioState?.data===data?scenarioState.value:null}
                update={(value)=>saveScenarios({data,value})}/>
          ) : view === 5 ? (

              <Copilot key={batch || file || "demo"} data={data}
                workspace={space?.id} batch={batch} file={file} light={light}
                onImport={viewer?undefined:()=>{error("");dialog.current?.showModal()}}
                onSimulate={(params,language,source,voiceTurn)=>{
                  const previous=scenarioState?.data===data?scenarioState.value:null
                  saveScenarios({data,value:{expenses:"",saved:[],...previous,params,language,source,voiceTurn}})
                  go(6)
                  window.scrollTo(0,0)
                }} />
          ) : view === 4 ? (
            <Knowledge account={account} />
          ) : (
            <>
              <section>
                <div>
                  <strong className="reportName">{file || (space ? "Workspace sales" : "Nova Retail")}</strong>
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
                  <Picker
                    name="Category"
                    icon={Filter}
                    value={cat ? "cat:" + cat : "all"}
                    onChange={(v) => choose(v === "all" ? "" : v.slice(4))}
                    options={[
                      { value: "all", label: "All categories" },
                      ...Array.from(new Set(data.map((r) => r.category)))
                        .sort()
                        .map((label) => ({ label, value: "cat:" + label })),
                    ]}
                  />
                  <Picker
                    name="Period"
                    icon={CalendarDays}
                    value={String(days)}
                    onChange={(v) => period(Number(v))}
                    options={[7, 30, 90, 0].map((n) => {
                      const start = n
                        ? new Date(Date.parse(end) - (n - 1) * 86400000)
                            .toISOString()
                            .slice(0, 10)
                        : data[0]?.day;
                      const format = (d: string) =>
                        pretty(d) + " " + d.slice(0, 4);
                      return {
                        value: String(n),
                        label: n ? "Last " + n + " days" : "All dates",
                        description:
                          data.length && start
                            ? format(start) + " – " + format(end)
                            : undefined,
                      };
                    })}
                  />
                  <button
                    disabled={viewer || busy}
                    onClick={() => {
                      error("");
                      dialog.current?.showModal();
                    }}
                  >
                    <Upload />
                    Import sales
                  </button>
                </div>
              </section>
              {space && (
                <div className="snapshots">
                  <span>{file || space.name}</span>
                  <Snapshots
                    key={batch}
                    id={space.id}
                    active={batch}
                    onSelect={(id) => load(undefined, id)}
                  />
                </div>
              )}
              {!space && file && (
                <button onClick={() => load()}>Restore demo</button>
              )}
              {err && !dialog.current?.open && <p role="alert">{err}</p>}
              {busy ? (
                <div className="loadingReport" role="status">Loading sales…<i/><i/></div>
              ) : space && !data.length && !err ? (
                <article className="empty">
                  <Database/><h2>Welcome to {space.name}</h2>{!viewer&&<button onClick={()=>dialog.current?.showModal()}>Import sales</button>}
                  <p>
                    {viewer && "An editor or owner can import sales here."}
                  </p>
                </article>
              ) : !rows.length ? (
                <article className="empty">
                  <h2>
                    {err ? "Sales unavailable" : "No sales for these filters"}
                  </h2>
                  <button
                    onClick={() => {
                      if (!data.length) load();
                      else {
                        choose("");
                        period(0);
                      }
                    }}
                  >
                    {data.length ? "Reset filters" : "Retry"}
                  </button>
                </article>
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
                                : "var(--line)",
                            }}
                          >
                            <div>
                              {cats.length}
                              <span>
                                {cats.length === 1 ? "Category" : "Categories"}
                              </span>
                            </div>
                          </div>
                          <div className="legend">
                            {mix.map((x, i) => (
                              <div className="key" key={i}>
                                <em style={{ background: colors[i % 5] }} />
                                {x.name}
                                <span>
                                  {t.revenue
                                    ? ((x.revenue / t.revenue) * 100).toFixed(
                                        1,
                                      ) + "%"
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
                    <Picker
                      name="Sort by"
                      className="sort"
                      icon={ArrowUpDown}
                      value={sort.column + ":" + sort.dir}
                      onChange={(v) => {
                        const [column, dir] = v.split(":").map(Number);
                        order({ column, dir });
                      }}
                      options={columns.flatMap((c, i) =>
                        [-1, 1].map((d) => ({
                          value: i + ":" + d,
                          label: c + (d === 1 ? " ↑" : " ↓"),
                          description:
                            i === 0
                              ? view === 1
                                ? d === 1
                                  ? "Oldest first"
                                  : "Newest first"
                                : d === 1
                                  ? "A to Z"
                                  : "Z to A"
                              : d === 1
                                ? "Low to high"
                                : "High to low",
                        })),
                      )}
                    />
                    <div
                      className="scroll"
                      tabIndex={0}
                      aria-label="Sales breakdown"
                      role="region"
                    >
                      <table>
                        <thead>
                          <tr>
                            {columns.map((c, i) => (
                              <th
                                key={i}
                                scope="col"
                                aria-sort={
                                  sort.column === i
                                    ? sort.dir === 1
                                      ? "ascending"
                                      : "descending"
                                    : undefined
                                }
                              >
                                <button
                                  onClick={() =>
                                    order({
                                      column: i,
                                      dir:
                                        sort.column === i
                                          ? -sort.dir
                                          : i === 0
                                            ? 1
                                            : -1,
                                    })
                                  }
                                >
                                  {c}
                                  {sort.column !== i ? (
                                    <ArrowUpDown />
                                  ) : sort.dir === 1 ? (
                                    <ArrowUp />
                                  ) : (
                                    <ArrowDown />
                                  )}
                                </button>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {group(rows, by)
                            .sort(compareRow)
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
                                <td data-label="Units">
                                  {x.units.toLocaleString("en-IN")}
                                </td>
                                <td data-label="Revenue">{money(x.revenue)}</td>
                                <td data-label="Cost of goods">
                                  {money(x.revenue - x.profit)}
                                </td>
                                <td data-label="Gross profit">
                                  {money(x.profit)}
                                </td>
                                <td data-label="Margin">{x.margin}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </article>
                </>
              )}
            </>
          )}
          <dialog
            ref={dialog}
            aria-labelledby="import-title"
            onCancel={(event) => {
              if (busy && space) event.preventDefault();
            }}
            onClose={() => {
              request.current?.abort();
              pick(undefined);
              error("");
              dialog.current?.querySelector("form")?.reset();
            }}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (selected && !busy) load(selected);
              }}
            >
              <section>
                <h2 id="import-title">Import sales</h2>
                <button
                  type="button"
                  className="close"
                  aria-label="Close import"
                  disabled={busy && !!space}
                  onClick={() => dialog.current?.close()}
                >
                  <X />
                </button>
              </section>
              <p>
                {space
                  ? "Validated sales will be saved as a new report visible to all workspace members."
                  : "Use sample data only. This temporary import clears when you refresh."}
              </p>
              <label className="upload">
                <FileSpreadsheet />
                <strong>
                  {selected?.name || "Choose CSV or Excel (.xlsx)"}
                </strong>
                <span>
                  {selected
                    ? "Click to change file"
                    : "One sheet · Values only · Up to 1 MB · 10,000 rows"}
                </span>
                <input
                  aria-label="Sales CSV or Excel"
                  type="file"
                  accept=".csv,.xlsx"
                  disabled={viewer || busy}
                  onChange={(e) => {
                    pick(e.target.files?.[0]);
                    error("");
                  }}
                />
              </label>
              <a
                download="sample.csv"
                href="data:text/csv,date,product,category,units,price,cost%0A2026-06-01,Arc,Audio,3,100,60"
              >
                <Download />
                Download template
              </a>
              {err && <p role="alert">{err}</p>}
              <footer>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy && !!space}
                  onClick={() => dialog.current?.close()}
                >
                  Cancel
                </button>
                <button disabled={viewer || busy || !selected}>
                  {busy ? "Importing…" : "Import sales"}
                </button>
              </footer>
            </form>
          </dialog>
          <dialog ref={help} aria-labelledby="guide-title">
            <section>
              <h2 id="guide-title">Metrics guide</h2>
              <button
                aria-label="Close guide"
                className="close"
                onClick={() => help.current?.close()}
              >
                <X />
              </button>
            </section>
            <dl>
              {[
                ["Revenue", "Units sold × unit price, summed across sales."],
                [
                  "Gross profit",
                  "Revenue minus the cost of goods sold, before operating expenses.",
                ],
                [
                  "Gross margin",
                  "Gross profit divided by revenue. A dash means revenue is zero.",
                ],
                [
                  "Period changes",
                  "The selected period ends on the latest sales date in the file. Changes compare the previous period of equal length. Margin changes are in percentage points (pp).",
                ],
                [
                  "Mini charts",
                  "Each line shows up to 30 recorded days on its own scale.",
                ],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <footer>
              <button onClick={() => help.current?.close()}>Done</button>
            </footer>
          </dialog>
        </main>
      </div>
    </div>
  );
}
