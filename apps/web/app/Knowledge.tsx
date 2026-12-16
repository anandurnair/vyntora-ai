"use client";
import { useEffect, useRef, useState } from "react";
import { FileText, Upload, Search, Trash2, BookOpen, X } from "lucide-react";
import { db, type Account } from "./Workspace";

type Chunk = { page: number; passage: string; embedding: number[] };
type Doc = { id: string; filename: string; chunks?: Chunk[] };
type Hit = { filename: string; page: number; passage: string; score: number };
type Result = {
  question: string;
  answer: string;
  mode: string;
  source?: number;
  hits: Hit[];
};
async function api(action: string, body: BodyInit) {
  const response = await fetch("/api/knowledge/" + action, {
    method: "POST",
    body,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw Error(
      data?.detail || "Knowledge service unavailable. Check FastAPI.",
    );
  return data;
}
export default function Knowledge({ account }: { account: Account }) {
  const w = account.space?.id,
    canEdit = account.space?.role !== "viewer";
  const [docs, list] = useState<Doc[]>([]),
    [question, ask] = useState(""),
    [result, show] = useState<Result>(),
    [busy, wait] = useState(""),
    [error, warn] = useState(""),
    [target, remove] = useState<Doc>();
  const file = useRef<HTMLInputElement>(null),
    confirmation = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!w) return;
    let active = true;
    wait("Loading documents…");
    db!
      .from("documents")
      .select("id,filename")
      .eq("workspace_id", w)
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) warn(error.message);
        else list(data || []);
        wait("");
      });
    return () => {
      active = false;
    };
  }, [w]);
  async function run(label: string, fn: () => Promise<void>) {
    if (busy) return;
    warn("");
    wait(label);
    show(undefined);
    try {
      await fn();
    } catch (e) {
      warn(e instanceof Error ? e.message : "Please try again.");
    } finally {
      wait("");
    }
  }
  function add(f: File) {
    run("Extracting text and indexing passages…", async () => {
      if (
        !/\.(pdf|txt|md)$/i.test(f.name) ||
        f.size > 2000000 ||
        f.name.length > 200
      )
        throw Error(
          "Choose a PDF, TXT or MD file up to 2 MB with a short name.",
        );
      const chunks: Chunk[] = await api("index", f);
      if (w) {
        const { data, error } = await db!.rpc("index_document", {
          w,
          filename: f.name,
          chunks,
        });
        if (error) throw Error(error.message);
        list([{ id: data, filename: f.name }, ...docs]);
      } else
        list([{ id: crypto.randomUUID(), filename: f.name, chunks }, ...docs]);
    });
  }
  function search() {
    run("Searching passages…", async () => {
      const vector: number[] = await api("query", JSON.stringify({ question }));
      let hits: Hit[];
      if (w) {
        const { data, error } = await db!.rpc("search_documents", {
          w,
          query_vector: vector,
        });
        if (error) throw Error(error.message);
        hits = data;
      } else {
        hits = docs
          .flatMap((d) =>
            (d.chunks || []).map((c) => ({
              filename: d.filename,
              page: c.page,
              passage: c.passage,
              score: c.embedding.reduce((s, v, i) => s + v * vector[i], 0),
            })),
          )
          .filter((h) => h.score >= 0.35)
          .sort((a, b) => b.score - a.score)
          .slice(0, 4);
      }
      const reply = await api(
        "answer",
        JSON.stringify({ question, sources: hits.map((h) => h.passage) }),
      );
      show({ ...reply, question, hits });
    });
  }
  return (
    <div className="knowledge">
      <h1>Knowledge</h1>
      <p>
        {w
          ? "Search documents shared with your workspace."
          : "Demo files clear when you leave this page. Switch to a workspace to save them."}
      </p>
      <div className="kbgrid">
        <article>
          <h2>
            <Search /> Ask your documents
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (question.trim() && docs.length) search();
            }}
          >
            <textarea
              aria-label="Question"
              rows={3}
              maxLength={500}
              value={question}
              onChange={(e) => ask(e.target.value)}
              placeholder="What is our refund policy?"
            />
            <button disabled={!!busy || !docs.length || !question.trim()}>
              Find answer
            </button>
          </form>
          {busy && <p role="status">{busy}</p>}
          {error && <p role="alert">{error}</p>}
          {result ? (
            <div aria-live="polite" className="kbresult">
              <strong>{result.question}</strong>
              <p>{result.mode}</p>
              <div>
                {result.answer}{" "}
                {result.source && (
                  <a href={"#passage-" + result.source}>[{result.source}]</a>
                )}
              </div>
              {result.hits.length > 0 && <h2>Matching passages</h2>}
              {result.hits.map((h, i) => (
                <details
                  key={i}
                  id={"passage-" + (i + 1)}
                  open={result.source === i + 1}
                >
                  <summary>
                    [{i + 1}] {h.filename} · p. {h.page}
                  </summary>
                  <p>{h.passage}</p>
                </details>
              ))}
            </div>
          ) : (
            !busy && (
              <div className="kbhint">
                <BookOpen />
                <h2>
                  {docs.length
                    ? "Ready for questions"
                    : "Start with a document"}
                </h2>
                <p>
                  {docs.length
                    ? "Check each answer against the linked passages."
                    : canEdit
                      ? "Add a policy, contract or business report, then ask a specific question."
                      : "An editor or owner can add documents here."}
                </p>
              </div>
            )
          )}
        </article>
        <article>
          <h2>
            <FileText /> Documents ({docs.length})
          </h2>
          {canEdit && (
            <>
              <input
                hidden
                type="file"
                ref={file}
                accept=".pdf,.txt,.md"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) add(f);
                }}
              />
              <button
                className="kbadd"
                disabled={!!busy}
                onClick={() => file.current?.click()}
              >
                <Upload /> Add document
              </button>
              <p>Text PDF, TXT or Markdown · 2 MB max</p>
              {!w && (
                <button
                  disabled={!!busy}
                  className="secondary"
                  onClick={() => {
                    ask("How long do customers have to return a purchase?");
                    add(
                      new File(
                        [
                          "Customers may return purchases within 30 days of delivery. Refunds are processed within five business days.",
                        ],
                        "Sample policy.txt",
                      ),
                    );
                  }}
                >
                  Try a sample policy
                </button>
              )}
            </>
          )}
          {docs.map((d) => (
            <div className="kbdoc" key={d.id}>
              {d.filename}
              {canEdit && (
                <button
                  disabled={!!busy}
                  aria-label={"Delete " + d.filename}
                  className="secondary"
                  onClick={() => {
                    remove(d);
                    confirmation.current?.showModal();
                  }}
                >
                  <Trash2 />
                </button>
              )}
            </div>
          ))}
        </article>
      </div>
      <dialog ref={confirmation} aria-label="Delete document">
        <section>
          <h2>Delete document?</h2>
          <button
            className="close"
            aria-label="Close"
            onClick={() => confirmation.current?.close()}
          >
            <X />
          </button>
        </section>
        <p>
          This removes {target?.filename} and all its passages
          {w ? " for everyone in this workspace" : ""}.
        </p>
        <footer>
          <button
            className="secondary"
            onClick={() => confirmation.current?.close()}
          >
            Cancel
          </button>
          <button
            onClick={() => {
              confirmation.current?.close();
              if (target)
                run("Removing document…", async () => {
                  if (w) {
                    const { error, data } = await db!
                      .from("documents")
                      .delete()
                      .eq("workspace_id", w)
                      .eq("id", target.id)
                      .select("id");
                    if (error || !data?.length)
                      throw Error(
                        error?.message || "Could not delete this document.",
                      );
                  }
                  list(docs.filter((d) => d.id !== target.id));
                });
            }}
          >
            Delete
          </button>
        </footer>
      </dialog>
    </div>
  );
}
