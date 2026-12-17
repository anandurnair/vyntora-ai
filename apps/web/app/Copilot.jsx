"use client";
import { events } from "./stream.mjs";
import {
  groupChats,
  chatContext,
  restore,
  project,
  scenarioProduct,
} from "./thread.mjs";
import {
  normalizeQuestion,
  lastAnalysis,
  canUseChat,
} from "./conversation.mjs";
import { Paged } from "./Pagination";
import { spokenSummary } from "./spoken.mjs";
import Voice from "./Voice";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Copy,
  Check,
  RotateCcw,
  Pencil,
  Volume2,
  SquarePen,
  FileSpreadsheet,
  History,
  ArrowUpRight,
  TrendingUp,
  ChartNoAxesCombined,
  Percent,
  BookOpen,
  Sparkles,
  ArrowUp,
  Trash2,
  X,
} from "lucide-react";
import { outlook } from "./outlook.mjs";
import {snapshot,topic,advice} from "./business.mjs";
import Business from "./Business";
import { db, workspaceFetch } from "./Workspace";
import { detect, localScenario, wantsScenario } from "./languages.mjs";
import { plan, formatValue } from "./insights.mjs";
import styles from "./Copilot.module.css";
import Markdown from "react-markdown";

// Render model text without raw HTML, tracking images or active links.
function ChatReply({ children }) {
  return (
    <div className={styles.prose}>
      <Markdown skipHtml disallowedElements={["img", "a"]} unwrapDisallowed>
        {children}
      </Markdown>
    </div>
  );
}

const prompts = [
  "Give me business insights and an action plan",
  "Explain the change in gross profit this week",
  "Forecast revenue and profit for the next 7 days",
  "Show the revenue trend over 7 days",
];

async function post(path, body, headers = {}, progress) {
  const res = await (path.startsWith("/api/") ? workspaceFetch : fetch)(path, {
    method: "POST",
    signal: AbortSignal.timeout(path==="/planner"?85000:30000),
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  if (res.headers.get("content-type")?.includes("ndjson")) {
    for await (const part of events(res.body)) {
      if (part.text) progress?.(part.text);
      if (part.error || part.result?.error)
        throw Error(part.error || part.result.error);
      if (part.result) return part.result;
    }
    throw Error("Reply interrupted.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || data == null)
    throw Error(data?.error || data?.detail || "Service unavailable.");
  return data;
}

async function evidence(w, question) {
  if (!w)
    return {
      answer: "Switch to a signed-in workspace to search saved documents.",
    };
  const query_vector = await post("/api/knowledge/query", { question });
  const { data, error } = await db.rpc("search_documents", { w, query_vector });
  if (error) throw Error(error.message);
  if (!data.length) return { answer: "No matching workspace passages." };
  const reply = await post("/api/knowledge/answer", {
    question,
    sources: data.map((d) => d.passage),
  });
  return { ...reply, hits: data };
}

function Chart({ report, light }) {
  const [broken, fail] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    let chart,
      observer,
      cancelled = false;
    import("echarts")
      .then((ec) => {
        if (cancelled) return;
        const color = light ? "#52637e" : "#bfc9de";
        const trend =
          report.points.length > 0 && report.caption.includes("by day");
        chart = ec.init(ref.current, null, { renderer: "svg" });
        chart.setOption({
          aria: { enabled: true },
          grid: { left: 8, right: 14, top: 14, bottom: 8, containLabel: true },
          tooltip: {
            trigger: "axis",
            renderMode: "richText",
            valueFormatter: (v) => formatValue(report.metric, v),
          },
          xAxis: {
            type: "category",
            data: report.points.map((p) => p.name),
            axisLabel: { color, width: 85, overflow: "truncate" },
          },
          yAxis: {
            type: "value",
            axisLabel: {
              color,
              formatter: (v) => formatValue(report.metric, v),
            },
            splitLine: { lineStyle: { color: light ? "#e1e7f0" : "#394054" } },
          },
          series: [
            {
              type: trend ? "line" : "bar",
              barMaxWidth: 44,
              showSymbol: report.points.length < 12,
              itemStyle: { color: light ? "#3159d9" : "#a292ff" },
              data: report.points.map((p) => p.value),
            },
          ],
        });
        observer = new ResizeObserver(() => chart.resize());
        observer.observe(ref.current);
      })
      .catch(() => {
        if (!cancelled) fail(true);
      });
    return () => {
      cancelled = true;
      observer?.disconnect();
      chart?.dispose();
    };
  }, [report, light]);
  return (
    <div>
      <h2>{report.caption}</h2>
      <div hidden={broken} className={styles.plot} ref={ref} />
      <details open={broken || undefined}>
        <summary>View figures</summary>
        <Paged compact items={report.points}>
          {(page) =>
            page.map((p) => (
              <div className={styles.line} key={p.name}>
                <span>{p.name}</span>
                <strong>{formatValue(report.metric, p.value)}</strong>
              </div>
            ))
          }
        </Paged>
      </details>
    </div>
  );
}

export default function Copilot({
  data,
  workspace,
  batch,
  file,
  light,
  onSimulate,
  onImport,
}) {
  const summary = useMemo(()=>snapshot(data),[data]);
  const [profile,setProfile] = useState({});
  const [sharing,setSharing] = useState({});
  const historyDialog = useRef(null);
  const [thread, select] = useState(""),
    [search, find] = useState(""),
    [visible, show] = useState(10);
  const [asking, ask] = useState(""),
    [partial, stream] = useState(""),
    [copied, copy] = useState("");
  const scroll = useRef(null),
    speaker = useRef(null),
    follow = useRef(true),
    editing = useRef(null);
  const [turns, setTurns] = useState([]),
    [input, setInput] = useState(""),
    [pending, setPending] = useState(false);
  const [notice, setNotice] = useState(""),
    [gemini, enable] = useState(false),
    [docs, toggle] = useState(false);
  const confirm = useRef(null),
    form = useRef(null);
  const saved = !!(workspace && batch);
  const chats = useMemo(() => groupChats(turns, search), [turns, search]);
  const messages = useMemo(
    () => turns.filter((t) => t.thread === thread),
    [turns, thread],
  );
  const rendered = useMemo(
    () =>
      messages
        .slice(0, visible)
        .map((t) =>
          t.report
            ? t
            : {
                ...t,
                report: project(data, t.question, t.params),
                evidence: t.params.docs
                  ? {
                      answer:
                        "Regenerate to retrieve current document passages.",
                    }
                  : null,
              },
        ),
    [messages, visible, data],
  );
  const current = rendered[0];
  useEffect(() => {
    if (!saved) return;
    let active = true;
    setPending(true);
    async function load() {
      const rows = [];
      for (let offset = 0; active; offset += 100) {
        const { data: page, error } = await db
          .from("copilot_turns")
          .select("id,question,response")
          .eq("workspace_id", workspace)
          .eq("report_id", batch)
          .order("created_at", { ascending: false })
          .order("id")
          .range(offset, offset + 99);
        if (error) throw error;
        rows.push(...page.map(restore).filter(Boolean));
        if (page.length < 100) break;
      }
      if (active) {
        setTurns(rows);
        select(rows[0]?.thread || "");
      }
    }
    load()
      .catch(() => {
        if (active) setNotice("History unavailable. Reopen Copilot to retry.");
      })
      .finally(() => {
        if (active) setPending(false);
      });
    return () => {
      active = false;
    };
  }, [workspace, batch, saved]);
  useEffect(() => {
    const node = scroll.current;
    if (node && follow.current) node.scrollTop = node.scrollHeight;
  }, [current, partial, asking, thread]);
  function switchChat(id) {
    historyDialog.current.close();
    follow.current = true;
    editing.current = null;
    show(10);
    select(id);
    setInput("");
    setNotice("");
    find("");
  }
  function draft(q, source = null) {
    editing.current = source;
    setInput(q);
    form.current.querySelector("textarea").focus();
  }
  async function submit(event, spoken, voiceTurn, retry) {
    event?.preventDefault();
    const question = (retry?.question || spoken || input).trim();
    if (
      !question ||
      pending ||
      (!spoken && form.current.querySelector("[data-capturing]"))
    )
      return;
    const origin = retry || (!spoken && editing.current);
    const context = origin
      ? messages.slice(messages.findIndex((t) => t.id === origin.id) + 1)
      : messages;
    const last = lastAnalysis(context, context[0]);
    const previous =
      last && !last.report
        ? { ...last, report: project(data, last.question, last.params) }
        : last;
    const sessionId = thread || crypto.randomUUID();
    editing.current = null;
    follow.current = true;
    ask(question);
    stream("");
    if (!retry) setInput("");
    const normalized = normalizeQuestion(question);
    const insight = outlook(data, normalized, context[0]?.params.outlook);
    const hypothetical = !insight && wantsScenario(normalized);
    const local = plan(question, previous?.params);
    setPending(true);
    setNotice("");
    const warnings = [];
    const priorFocus=context.slice(0,5).find(t=>t.params.focus||t.params.metric||t.params.scenario)?.params.focus
    const focus = !hypothetical && topic(normalized,local,priorFocus);
    let source = null;
    try {
      if (docs && !hypothetical) {
        try { source = await evidence(workspace,question); }
        catch(e){ source = {answer:"Document search unavailable. "+e.message}; }
      }
      const shared = {};
      if (gemini && !hypothetical) {
        if (sharing.sales && summary) shared.sales = summary;
        if (sharing.profile && Object.values(profile).some(Boolean)) shared.profile = profile;
        if (sharing.docs && docs && source?.hits?.length)
          shared.passages = source.hits.slice(0,3).map((h,i)=>({id:i+1,text:h.passage.slice(0,600)}));
      }
      const grounded = !!(Object.keys(shared).length && (focus || (!local.chat && !local.metric && (!local.docs || shared.passages))));
      const useLocal = focus && !grounded && (summary || Object.values(profile).some(Boolean));
      let suggestion = {},
        engine = "Local analysis";
      if (
        gemini &&
        !insight &&
        !useLocal &&
        (grounded || !local.chat || (local.advice && !docs)) &&
        !(previous && local.follow && !hypothetical && !focus)
      ) {
        try {
          const {
            data: { session },
          } = await db.auth.getSession();
          if (!session) throw Error("Sign in again.");
          const conversational =
            grounded || (!hypothetical && !docs && canUseChat(normalized, local));
          suggestion = await post(
            "/planner",
            {
              question,
              kind: hypothetical ? "scenario" : "analysis",
              stream: conversational,
              business: grounded ? {...shared,focus:focus||undefined} : undefined,
              context: conversational ? chatContext(context,grounded ? Object.keys(shared) : []) : [],
            },
            { Authorization: "Bearer " + session.access_token },
            stream,
          );
          engine = "Gemini · " + suggestion.model;
        } catch (e) {
          warnings.push(e.message + " Using local analysis.");
        }
      }
      let params = plan(question, previous?.params, suggestion);
      if (insight) {
        params = insight;
      } else if (grounded && suggestion.chat) {
        params = {chat:suggestion.chat,shared:Object.keys(shared)};
      } else if (focus && (summary || Object.values(profile).some(Boolean))) {
        params = {chat:advice(summary,profile,focus,!!priorFocus),shared:["local"]};
        suggestion = {};
      }
      if (!insight && focus) params.focus = focus;
      if (hypothetical || suggestion.scenario) {
        const scenario =
          suggestion.scenario?.params || localScenario(normalized);
        const product = scenarioProduct(question, data, previous);
        params = !scenario
          ? { chat: "What percentage change should I apply?" }
          : product === null
            ? {
                chat: "Which product do you mean? Include its name and the percentage change.",
              }
            : { scenario, product };
      }
      if (
        !params.chat &&
        suggestion.chat &&
        !docs &&
        canUseChat(normalized, params)
      ) {
        params.chat = suggestion.chat;
        params.metric = null;
      }
      if (params.chat)
        engine = !suggestion.chat ? "Vyntora" : "Gemini · " + suggestion.model;
      else if (docs && !params.scenario) params.docs = true;
      if (params.follow && !params.chat) params.scope = previous?.report.scope || [];
      const report = project(data, question, params);
      if (source && params.chat) params.docs = true;
      if (params.docs && !source) {
        try {
          source = await evidence(workspace, question);
        } catch (e) {
          source = { answer: "Document search unavailable. " + e.message };
        }
      }
      const turn = {
        thread: sessionId,
        voiceTurn,
        id: crypto.randomUUID(),
        question,
        params,
        engine,
        report,
        evidence: source,
      };
      if (saved) {
        const { error } = await db
          .from("copilot_turns")
          .insert({
            workspace_id: workspace,
            report_id: batch,
            question,
            response: { version: 1, params, engine, thread: sessionId },
          });
        if (error)
          warnings.push("Answer shown locally. History could not be saved.");
      }
      select(sessionId);
      setTurns((old) => [turn, ...old]);
      setNotice(warnings.join(" "));
    } catch (e) {
      setInput(question);
      setNotice(e.message);
    } finally {
      setPending(false);
      ask("");
      stream("");
    }
  }
  async function clear() {
    confirm.current.close();
    setPending(true);
    try {
      if (saved) {
        const { error } = await db
          .from("copilot_turns")
          .delete()
          .eq("workspace_id", workspace)
          .eq("report_id", batch);
        if (error) throw Error(error.message);
      }
      setTurns([]);
      switchChat("");
    } catch (e) {
      setNotice(e.message);
    } finally {
      setPending(false);
    }
  }

  const active = !!current || !!asking;
  return (
    <div className={styles.wrap}>
      <div className={styles.top}>
        <span
          title={
            data.length ? data[0].day + " – " + data.at(-1).day : undefined
          }
        >
          <FileSpreadsheet />
          {file || "No sales report"}
        </span>
        {!data.length && onImport && (
          <button className="secondary" onClick={onImport}>
            Import sales
          </button>
        )}
        <div className={styles.tools}>
          <Business {...{workspace,summary,profile,setProfile,sharing,setSharing,pending}}/>
          <button
            className="secondary"
            disabled={pending}
            onClick={() => {
              find("");
              historyDialog.current.showModal();
            }}
          >
            <History />
            History
          </button>
          <button disabled={pending} onClick={() => switchChat("")}>
            <SquarePen />
            New chat
          </button>
        </div>
      </div>
      <div
        className={styles.feed}
        ref={scroll}
        role="log"
        aria-label="Conversation"
        onScroll={(e) => {
          const n = e.currentTarget;
          follow.current = n.scrollHeight - n.scrollTop - n.clientHeight < 90;
        }}
      >
        {pending && !asking && <p role="status">Loading chats…</p>}
        {messages.length > visible && (
          <button
            className="secondary"
            onClick={() => {
              const node = scroll.current;
              const height = node.scrollHeight;
              show((v) => v + 10);
              requestAnimationFrame(
                () => (node.scrollTop += node.scrollHeight - height),
              );
            }}
          >
            Earlier messages
          </button>
        )}
        {rendered
          .slice()
          .reverse()
          .map((t) => (
            <div key={t.id} className={styles.exchange}>
              <div className={styles.mine}>
                <button
                  title="Edit and resend"
                  aria-label="Edit and resend"
                  disabled={pending}
                  onClick={() => draft(t.question, t)}
                >
                  <Pencil />
                </button>
                <div>{t.question}</div>
              </div>
              <div className={styles.answer}>
                <div className={styles.author}>
                  <Sparkles /> Vyntora{" "}
                  <small>{t.engine === "Vyntora" ? "" : t.engine}</small>
                </div>
                {t.report.range && <p>{t.report.range}</p>}
                {t.voiceTurn?.language &&
                  t.voiceTurn.language !== "en" &&
                  t.report.total != null && <p>{spokenSummary(t)}</p>}
                {t.report.figures ? (
                  <article className={styles.forecast}>
                    <h2>{t.params.product || "All products"} · Full report</h2>
                    <p>{t.report.changes.join(" · ")}</p>
                    <div>
                      <b>Metric</b>
                      <b>Actual</b>
                      <b>Scenario</b>
                    </div>
                    {t.report.figures.map((row) => (
                      <div key={row[0]}>
                        {row.map((v, i) => (
                          <span key={i}>{v}</span>
                        ))}
                      </div>
                    ))}
                    <p>
                      Unspecified factors stay fixed. Operating expenses are
                      excluded.
                    </p>
                    {!t.params.product && (
                      <button
                        className="secondary"
                        disabled={pending}
                        onClick={() =>
                          onSimulate(
                            t.params.scenario,
                            detect(t.question),
                            t.engine,
                          )
                        }
                      >
                        Adjust in Simulation <ArrowUpRight />
                      </button>
                    )}
                  </article>
                ) : t.params.chat ? (
                  <ChatReply>{t.report.summary}</ChatReply>
                ) : (
                  <div className={styles.text}>{t.report.summary}</div>
                )}
                {!!t.report.points?.length && (
                  <article>
                    <Chart report={t.report} light={light} />
                  </article>
                )}
                {t.evidence && (
                  <div className={styles.sources}>
                    <h2>Workspace documents</h2>
                    <p>{t.evidence.mode}</p>
                    {t.evidence.answer}{" "}
                    {t.evidence.source && "[" + t.evidence.source + "]"}
                    {t.evidence.hits?.map((h, i) => (
                      <details key={i} open={i + 1 === t.evidence.source}>
                        <summary>
                          [{i + 1}] {h.filename} · p. {h.page}
                        </summary>
                        <p>{h.passage}</p>
                      </details>
                    ))}
                  </div>
                )}
                <div className={styles.actions}>
                  <button
                    title="Copy answer"
                    aria-label="Copy answer"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          [t.report.summary, t.evidence?.answer]
                            .filter(Boolean)
                            .join("\n"),
                        );
                        copy(t.id);
                        setTimeout(() => copy(""), 1800);
                      } catch {
                        setNotice(
                          "Clipboard unavailable. Select the reply to copy it.",
                        );
                      }
                    }}
                  >
                    {copied === t.id ? <Check /> : <Copy />}
                  </button>
                  <button
                    title="Read aloud"
                    aria-label="Read answer aloud"
                    disabled={pending}
                    onClick={() => speaker.current?.(spokenSummary(t))}
                  >
                    <Volume2 />
                  </button>
                  <button
                    title="Regenerate"
                    aria-label="Regenerate"
                    disabled={pending}
                    onClick={() => submit(null, null, null, t)}
                  >
                    <RotateCcw />
                  </button>
                </div>
              </div>
            </div>
          ))}
        {asking && (
          <div className={styles.exchange}>
            <div className={styles.mine}>
              <div>{asking}</div>
            </div>
            <div className={styles.author}>
              <Sparkles /> Vyntora
            </div>
            {partial ? (
              <ChatReply>{partial}</ChatReply>
            ) : (
              <div
                role="status"
                aria-label="Thinking"
                className={styles.typing}
              >
                <i />
                <i />
                <i />
              </div>
            )}
          </div>
        )}
        {!active && !pending && (
          <div className={styles.start}>
            <div className={styles.orb} aria-hidden="true">
              <Sparkles />
            </div>
            <h2>
              What would you like to <span>explore?</span>
            </h2>
            {!data.length && !current && (
              <p className={styles.blank}>
                {onImport
                  ? "Import sales for analytics or use Docs to search workspace files."
                  : "Ask an editor to import sales, or use Docs to search workspace files."}
              </p>
            )}
            {!!data.length && !current && !pending && (
              <div className={styles.ideas}>
                {prompts.slice(0, 3).map((q, i) => {
                  const Icon = [Percent, ChartNoAxesCombined, TrendingUp][i];
                  return (
                    <button key={q} onClick={() => draft(q)}>
                      <Icon />
                      {q}
                      <ArrowUpRight />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
      <div className={styles.dock}>
        <form className={styles.composer} onSubmit={submit} ref={form}>
          <textarea
            aria-label="Business question"
            placeholder={
              current ? "Ask a follow-up…" : "Ask about your business…"
            }
            rows={2}
            disabled={pending}
            value={input}
            maxLength={500}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                form.current.requestSubmit();
              }
            }}
          />

          <Voice
            key={thread || "new"}
            speaker={speaker}
            workspace={workspace}
            limit={500}
            pending={pending}
            onQuestion={(text, token) => submit(null, text, token)}
            tools={
              workspace && (
                <>
                  <button
                    type="button"
                    aria-label="Include documents"
                    aria-pressed={docs}
                    onClick={() => toggle(!docs)}
                  >
                    <BookOpen />
                    Docs
                  </button>
                  <button
                    type="button"
                    aria-label="Gemini planner"
                    aria-pressed={gemini}
                    onClick={() => enable(!gemini)}
                  >
                    <Sparkles />
                    Gemini
                  </button>
                </>
              )
            }
            turn={current?.voiceTurn}
            reply={spokenSummary(current)}
          >
            <button
              aria-label="Ask"
              title="Ask"
              disabled={pending || !input.trim()}
            >
              <ArrowUp />
            </button>
          </Voice>
          {gemini && (
            <small>
              Gemini receives your question and up to four prior Gemini chat
              exchanges. {Object.values(sharing).some(Boolean) ? "Advice sharing enabled · "+[sharing.sales&&"sales summary",sharing.profile&&"profile",sharing.docs&&docs&&"excerpts"].filter(Boolean).join(", ") : "Report sharing off. Use Business context to share."}
            </small>
          )}
        </form>
        {notice && (
          <p className={styles.notice} role="status">
            {notice}
          </p>
        )}
      </div>
      <dialog ref={historyDialog} aria-label="Question history">
        <section>
          <h2>Chat history</h2>
          <button
            className="close"
            aria-label="Close"
            onClick={() => historyDialog.current.close()}
          >
            <X />
          </button>
        </section>
        <input
          className={styles.search}
          type="search"
          aria-label="Search chats"
          placeholder="Search chats"
          value={search}
          onChange={(e) => find(e.target.value)}
        />
        <div className={styles.history}>
          {!chats.length && (
            <p>{search ? "No matching conversations." : "No chats yet."}</p>
          )}
          <Paged compact key={search} items={chats}>
            {(page) =>
              page.map(([id, items]) => (
                <button
                  key={id}
                  aria-current={thread === id}
                  onClick={() => switchChat(id)}
                >
                  {id === "legacy"
                    ? "Previous conversation"
                    : items.at(-1).question}
                  <small>
                    {items.length} {items.length === 1 ? "reply" : "replies"}
                  </small>
                </button>
              ))
            }
          </Paged>
        </div>
        {!!turns.length && (
          <button
            className="secondary"
            onClick={() => {
              historyDialog.current.close();
              confirm.current.showModal();
            }}
          >
            <Trash2 /> Clear history
          </button>
        )}
      </dialog>
      <dialog ref={confirm} aria-label="Clear conversation">
        <section>
          <h2>Clear your history for this report?</h2>
          <button
            className="close"
            aria-label="Close"
            onClick={() => confirm.current.close()}
          >
            <X />
          </button>
        </section>
        <p>This removes all your saved questions for this report.</p>
        <footer>
          <button className="secondary" onClick={() => confirm.current.close()}>
            Cancel
          </button>
          <button onClick={clear}>Clear history</button>
        </footer>
      </dialog>
    </div>
  );
}
