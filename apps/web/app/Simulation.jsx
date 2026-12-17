"use client";
import Voice from "./Voice";
import { useMemo, useRef, useState } from "react";
import {
  TrendingUp,
  Wallet,
  Percent,
  ChartColumn,
  FileSpreadsheet,
  RotateCcw,
  Sparkles,
  Bookmark,
  ArrowRight,
  Trash2,
  SlidersHorizontal,
} from "lucide-react";
import { baseline, controls, defaults, simulate } from "./simulation.mjs";
import { languages, localScenario, detect } from "./languages.mjs";
import { db } from "./Workspace";
import s from "./Simulation.module.css";

const metrics = [
  ["revenue", "Revenue"],
  ["gross", "Gross profit"],
  ["margin", "Gross margin"],
  ["operating", "Operating profit"],
];
const money = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: n % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(n / 100);
const display = (key, n) =>
  n == null ? "—" : key === "margin" ? n.toFixed(2) + "%" : money(n);
const signed = (n) => (n > 0 ? "+" : "") + n + "%";
const initial = { params: defaults, expenses: "", saved: [] };
const examples = [
  "Raise prices by 10% and reduce volume by 5%",
  "Cut unit cost by 8%",
  "Increase operating expenses by 20%",
];
export default function Simulation({ data, file, workspace, state, update }) {
  const { params, expenses, saved } = state || initial;
  const [useAI, setAI] = useState(false);
  const language = state?.language || "en";
  const [choice, choose] = useState("auto");
  const labels = languages[language];
  const [question, setQuestion] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, wait] = useState(false);
  const [answer, setAnswer] = useState("");
  const generation = useRef(0);
  const base = useMemo(() => baseline(data), [data]);
  const fixed = Math.round(Number(expenses) * 100);
  const before = simulate(base, defaults, fixed);
  const after = simulate(base, params, fixed);
  const changed = Object.keys(controls).some((k) => params[k] !== defaults[k]);
  const delta = after.operating - before.operating;
  const groups = [
    ["revenue", "Revenue"],
    ["cogs", "Cost of goods"],
    ["gross", "Gross profit"],
    ["operating", "Operating profit"],
  ];
  const vals = groups.flatMap(([k]) => [before[k], after[k]]);
  const low = Math.min(0, ...vals),
    high = Math.max(1, ...vals);
  const pos = (v) => (100 * (v - low)) / (high - low);
  function change(
    next,
    amount = expenses,
    lang = language,
    source = "",
    voiceTurn = null,
  ) {
    generation.current++;
    setAnswer("");
    wait(false);
    setNotice("");
    update({
      params: next,
      expenses: amount,
      saved,
      language: lang,
      source,
      voiceTurn,
    });
  }
  async function apply(q, voiceTurn = null) {
    const id = ++generation.current;
    let values,
      lang = detect(q),
      source = "Local analysis";
    setNotice("");
    if (useAI && workspace) {
      wait(true);
      try {
        const {
          data: { session },
        } = await db.auth.getSession();
        if (!session) throw Error("Sign in first.");
        const res = await fetch("/planner", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + session.access_token,
          },
          body: JSON.stringify({ kind: "scenario", question: q }),
        });
        const result = await res.json();
        if (!res.ok) throw Error(result.error);
        values = result.scenario.params;
        lang = result.scenario.language;
        source = "Gemini planner · " + result.model;
      } catch (e) {
        source = e.message + " Using local analysis.";
      } finally {
        if (id === generation.current) wait(false);
      }
    }
    if (id !== generation.current) return;
    values = values || localScenario(q);
    if (!values) {
      setNotice("No changes applied. " + languages[lang][4]);
      return;
    }
    change(
      values,
      expenses,
      choice === "auto" ? voiceTurn?.language || lang : choice,
      source,
      voiceTurn,
    );
    setQuestion("");
  }
  function keep() {
    if (saved.some((x) => JSON.stringify(x) === JSON.stringify(params))) {
      setNotice("Already in your comparison.");
      return;
    }
    update({ ...state, params, expenses, saved: [...saved, params] });
    setNotice("Added to the comparison below.");
  }
  async function explain() {
    const id = ++generation.current;
    wait(true);
    setAnswer("");
    try {
      const {
        data: { session },
      } = await db.auth.getSession();
      if (!session) throw Error("Sign in again.");
      const question = JSON.stringify({
        changesPercent: params,
        baseExpensesINR: expenses || "unknown",
        currentAndProjectedINR: Object.fromEntries(
          metrics
            .filter(
              ([k]) => k !== "margin" && (expenses !== "" || k !== "operating"),
            )
            .map(([k]) => [k, [before[k] / 100, after[k] / 100]]),
        ),
      });
      const res = await fetch("/planner", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + session.access_token,
        },
        body: JSON.stringify({ kind: "simulation", question, language }),
      });
      const output = await res.json();
      if (id === generation.current)
        setAnswer(
          res.ok ? output.explanation + " · " + output.model : output.error,
        );
    } catch {
      if (id === generation.current)
        setAnswer(
          "Explanation unavailable. Your calculations are still available.",
        );
    } finally {
      if (id === generation.current) wait(false);
    }
  }
  return (
    <div className={s.root}>
      <section>
        <div className={s.report}>
          <FileSpreadsheet />
          <div>
            <strong>{file}</strong>
            <p>
              {data[0].day} – {data.at(-1).day}
            </p>
          </div>
        </div>
        <div className={s.buttons}>
          <button
            className="secondary"
            onClick={() => {
              change(defaults);
              setQuestion("");
            }}
          >
            <RotateCcw />
            Reset
          </button>
          <button
            onClick={keep}
            disabled={!after.safe || !changed || saved.length >= 3}
          >
            <Bookmark />
            Save scenario
          </button>
        </div>
      </section>
      <article className={s.ask}>
        <div className={s.languages}>
          <h2>
            <Sparkles /> Ask a what-if question
          </h2>
          <label>
            <span className={s.sr}>Response language</span>
            <select
              value={choice}
              onChange={(e) => {
                choose(e.target.value);
                if (e.target.value !== "auto")
                  change(params, expenses, e.target.value);
              }}
            >
              <option value="auto">Auto language</option>
              {Object.entries(languages).map(([code, words]) => (
                <option key={code} value={code}>
                  {code === "manglish" ? "Manglish" : words[0]}
                </option>
              ))}
            </select>
          </label>
          {workspace && (
            <button
              type="button"
              className="secondary"
              aria-pressed={useAI}
              onClick={() => setAI(!useAI)}
            >
              <Sparkles />
              Gemini {useAI ? "on" : "off"}
            </button>
          )}
        </div>
        {useAI && <p>Apply sends your question to Gemini.</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!e.currentTarget.querySelector("[data-capturing]"))
              apply(question);
          }}
        >
          <input
            aria-label="What-if question"
            maxLength={300}
            disabled={pending}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="What if prices rise by 15%?"
          />
          <Voice
            workspace={workspace}
            limit={300}
            pending={pending}
            turn={state?.voiceTurn}
            onQuestion={(text, token) => {
              setQuestion(text);
              apply(text, token);
            }}
            reply={
              after.safe
                ? [
                    labels[1],
                    money(after.revenue),
                    labels[2],
                    money(after.gross),
                    labels[3],
                    display("margin", after.margin),
                  ].join(". ")
                : ""
            }
          >
            <button disabled={!question.trim() || pending}>
              {pending ? "Working…" : "Apply"} <ArrowRight />
            </button>
          </Voice>
        </form>
        <div className={s.buttons}>
          {examples.map((q) => (
            <button
              className="secondary"
              key={q}
              disabled={pending}
              onClick={() => apply(q)}
            >
              {q}
            </button>
          ))}
        </div>
        {after.safe && (state?.source || language !== "en") && (
          <div className={s.reply} role="status">
            {state?.source && (
              <small>
                {state.source} · {labels[4]}
              </small>
            )}
            <div lang={language === "manglish" ? "ml-Latn" : language}>
              {labels[1]} <b>{money(after.revenue)}</b> · {labels[2]}{" "}
              <b>{money(after.gross)}</b> · {labels[3]}{" "}
              <b>{display("margin", after.margin)}</b>
            </div>
          </div>
        )}
        {notice && <p role="status">{notice}</p>}
      </article>
      <div className={s.grid}>
        <article className={s.panel}>
          <h2>
            <SlidersHorizontal />
            Assumptions
          </h2>
          <p>All products · Fixed product mix</p>
          {Object.entries(controls).map(([k, [title, min, max]]) => (
            <div key={k}>
              {k === "overhead" && (
                <label className={s.fixed}>
                  Base operating expenses (₹)
                  <input
                    inputMode="decimal"
                    placeholder="Enter full-period expenses"
                    value={expenses}
                    onChange={(e) => {
                      if (
                        /^\d{0,10}(\.\d{0,2})?$/.test(e.target.value) &&
                        e.target.value !== "."
                      )
                        change(params, e.target.value);
                    }}
                  />
                </label>
              )}
              <label className={s.slider}>
                <span>
                  {title}{" "}
                  <b>{k === "target" ? params[k] + "%" : signed(params[k])}</b>
                </span>
                <input
                  style={{
                    "--fill": ((params[k] - min) / (max - min)) * 100 + "%",
                  }}
                  type="range"
                  aria-label={title}
                  min={min}
                  max={max}
                  value={params[k]}
                  onChange={(e) =>
                    change({ ...params, [k]: Number(e.target.value) })
                  }
                />
              </label>
            </div>
          ))}
        </article>
        {!after.safe ? (
          <article role="alert">
            These changes exceed the supported money range. Reduce the
            percentages.
          </article>
        ) : (
          <div className={s.results}>
            <div className={s.cards}>
              {metrics.map(([k, title], index) => {
                const Icon = [TrendingUp, Wallet, Percent, ChartColumn][index];
                const missing = k === "operating" && expenses === "";
                const diff =
                  after[k] == null || before[k] == null
                    ? null
                    : after[k] - before[k];
                return (
                  <article key={k}>
                    <span>
                      <Icon />
                      {title}
                    </span>
                    <strong>{missing ? "—" : display(k, after[k])}</strong>
                    {missing ? (
                      <p>Enter base expenses</p>
                    ) : (
                      <p>
                        From {display(k, before[k])}{" "}
                        {diff != null && (
                          <b
                            className={diff > 0 ? s.up : diff < 0 ? s.down : ""}
                          >
                            {diff > 0 ? "+" : ""}
                            {k === "margin"
                              ? diff.toFixed(2) + " pp"
                              : money(diff)}
                          </b>
                        )}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
            <article>
              <section>
                <h2>Financial impact</h2>
                <div className={s.legend}>
                  <i />
                  Actual <i />
                  Scenario
                </div>
              </section>
              {groups
                .filter(([k]) => k !== "operating" || expenses !== "")
                .map(([k, title]) => (
                  <div className={s.row} key={k}>
                    <span>{title}</span>
                    <div>
                      {[before[k], after[k]].map((v, i) => (
                        <div className={s.bar} key={i}>
                          <div>
                            <i
                              style={{
                                left: pos(Math.min(0, v)) + "%",
                                width: Math.abs(pos(v) - pos(0)) + "%",
                                background: v < 0 ? "var(--loss)" : undefined,
                              }}
                            />
                          </div>
                          <span>{money(v)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              <p>
                Projected volume is{" "}
                {after.units.toLocaleString("en-IN", {
                  maximumFractionDigits: 2,
                })}{" "}
                units. Volume changes do not automatically change prices or
                fixed expenses.
              </p>
            </article>
            <article>
              <h2>Decision guide</h2>
              <p>
                {expenses === "" ? "Gross" : "Operating"} profit{" "}
                {delta === 0
                  ? "is unchanged"
                  : (delta > 0 ? "increases" : "decreases") +
                    " by " +
                    money(Math.abs(delta))}{" "}
                under these assumptions.
              </p>
              <p>
                <b>Break-even volume · </b>
                {expenses === ""
                  ? "Enter fixed operating expenses for this period."
                  : after.breakEven === null
                    ? "No positive contribution per unit."
                    : after.breakEven.toLocaleString("en-IN") +
                      " units at the projected average contribution."}
              </p>
              <p>
                <b>{params.target}% gross margin · </b>
                {after.extra === null
                  ? after.margin !== null
                    ? "Already reached."
                    : "Requires positive sales and volume."
                  : after.extra === 0
                    ? "Already reached."
                    : money(after.extra) +
                      " more revenue needed at projected volume and cost. Increase prices or reduce unit costs. Selling more at the same mix alone won’t raise margin."}
              </p>
              {workspace && (
                <>
                  <button
                    className="secondary"
                    disabled={pending}
                    onClick={explain}
                  >
                    <Sparkles />
                    {pending ? "Explaining…" : "Explain with Gemini"}
                  </button>
                  <p>
                    Shares assumptions and aggregate figures with Gemini.
                    Product names and sales rows stay private.
                  </p>
                  {answer && <div role="status">{answer}</div>}
                </>
              )}
            </article>
          </div>
        )}
      </div>
      {!!saved.length && (
        <article>
          <h2>Compare scenarios · {saved.length}/3</h2>
          <p>
            Saved for this session and report. All scenarios share base
            expenses.
          </p>
          <div className={s.compare}>
            {saved.map((item, i) => {
              const result = simulate(base, item, fixed);
              return (
                <div key={i}>
                  <section>
                    <h2>Scenario {i + 1}</h2>
                    <button
                      className="secondary"
                      aria-label={"Remove scenario " + (i + 1)}
                      onClick={() => {
                        update({
                          ...state,
                          params,
                          expenses,
                          saved: saved.filter((_, j) => i !== j),
                        });
                        setNotice("");
                      }}
                    >
                      <Trash2 />
                    </button>
                  </section>
                  <p>
                    Price {signed(item.price)} · Volume {signed(item.volume)} ·
                    Cost {signed(item.cost)} · Expenses {signed(item.overhead)}{" "}
                    · Target {item.target}%
                  </p>
                  {metrics.map(([k, title]) => (
                    <section key={k}>
                      {title}
                      <b>
                        {k === "operating" && expenses === ""
                          ? "—"
                          : display(k, result[k])}
                      </b>
                    </section>
                  ))}
                  <button
                    className="secondary"
                    onClick={() => {
                      change(item);
                      window.scrollTo(0, 0);
                    }}
                  >
                    Load scenario
                  </button>
                </div>
              );
            })}
          </div>
        </article>
      )}
    </div>
  );
}
