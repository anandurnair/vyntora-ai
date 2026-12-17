"use client";
import { useEffect, useState } from "react";
import {
  Upload,
  Download,
  FileSpreadsheet,
  ArrowUpRight,
  History,
} from "lucide-react";
import { db } from "./Workspace";
import { Pagination } from "./Pagination";

type Report = { id: string; filename: string; created_at: string };
type Props = {
  workspace: string;
  active: string;
  file: string;
  total: number;
  filtered: number;
  filter: string;
  viewer: boolean;
  busy: boolean;
  error: string;
  open: () => void;
  load: (id: string) => void;
  download: (full: boolean) => void;
  overview: () => void;
};
export default function DataPage({
  workspace,
  active,
  file,
  total,
  filtered,
  filter,
  viewer,
  busy,
  error,
  open,
  load,
  download,
  overview,
}: Props) {
  const [index, move] = useState(0),
    [retry, refresh] = useState(0);
  const [history, setHistory] = useState<{
    rows: Report[];
    count: number;
  } | null>(null);
  const [failed, fail] = useState(false);
  const [full, choose] = useState(true);
  useEffect(() => choose(true), [active]);
  const size = 10;
  useEffect(() => {
    const request = new AbortController();
    fail(false);
    setHistory(null);
    db!
      .from("sales_imports")
      .select("id,filename,created_at", { count: "exact" })
      .eq("workspace_id", workspace)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(index * size, (index + 1) * size - 1)
      .abortSignal(request.signal)
      .then(({ data, error, count }) => {
        if (request.signal.aborted) return;
        if (error) {
          fail(true);
          return;
        }
        if (!data.length && index) {
          move(0);
          return;
        }
        setHistory({ rows: data, count: count ?? data.length });
      });
    return () => request.abort();
  }, [workspace, index, retry, active]);
  return (
    <div className="dataPage">
      <article className="dataAction">
        <Upload />
        <h2>Import sales</h2>
        <p>
          {viewer
            ? "Only editors and owners can import reports."
            : "Upload a CSV or Excel file with up to 10,000 rows and 1 MB."}
        </p>
        <button disabled={viewer || busy} onClick={open}>
          Choose file
        </button>
      </article>
      <article className="dataAction">
        <Download />
        <h2>Export CSV</h2>
        <p>{file || "Select a report to export sales."}</p>
        <div>
          {!!total && (
            <select
              aria-label="Export scope"
              value={full ? "all" : "filtered"}
              onChange={(e) => choose(e.target.value === "all")}
            >
              <option value="all">Full report ({total})</option>
              {filter && (
                <option value="filtered">
                  {filter} ({filtered})
                </option>
              )}
            </select>
          )}
          <button
            disabled={busy || !(full ? total : filtered)}
            onClick={() => download(full)}
          >
            Download CSV
          </button>
        </div>
      </article>
      <article className="reportHistory">
        <h2>
          <History /> Import history
        </h2>
        {error && <p role="alert">{error}</p>}
        {busy && <p role="status">Loading sales…</p>}
        {failed ? (
          <p role="alert">
            History unavailable.{" "}
            <button className="secondary" onClick={() => refresh(retry + 1)}>
              Retry
            </button>
          </p>
        ) : !history ? (
          <p role="status">Loading reports…</p>
        ) : !history.count ? (
          <div className="empty">
            <FileSpreadsheet />
            <h2>No imports yet</h2>
            <p>Reports added to this workspace will appear here.</p>
          </div>
        ) : (
          <>
            {history.rows.map((r) => (
              <div key={r.id} className="reportLine">
                <FileSpreadsheet />
                <div>
                  <strong>{r.filename}</strong>
                  <p>{new Date(r.created_at).toLocaleString()}</p>
                </div>
                {r.id === active ? (
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={overview}
                  >
                    View report <ArrowUpRight />
                  </button>
                ) : (
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => load(r.id)}
                  >
                    Select
                  </button>
                )}
              </div>
            ))}
            <Pagination
              count={history.count}
              index={index}
              size={size}
              move={move}
            />
          </>
        )}
      </article>
    </div>
  );
}
