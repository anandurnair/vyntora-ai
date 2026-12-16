"use client";
import { createClient, type User } from "@supabase/supabase-js";
import { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  Store,
  LogIn,
  LogOut,
  Settings2,
  X,
  Plus,
  History,
  UserRound,
} from "lucide-react";
import Picker from "./Picker";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const db = url && key ? createClient(url, key) : null;

type Space = { id: string; name: string; role: string };
export type Account = {
  space: Space | null;
  profile: string;
  open: () => void;
};
export function Accounts({
  children,
}: {
  children: (account: Account) => React.ReactNode;
}) {
  const [user, identify] = useState<User | null>(null),
    [spaces, list] = useState<Space[]>([]),
    [active, select] = useState(""),
    [profile, setProfile] = useState(""),
    [mode, change] = useState("login"),
    [busy, wait] = useState(false),
    [notice, notify] = useState(""),
    [ready, init] = useState(!db);
  const modal = useRef<HTMLDialogElement>(null);
  const space = spaces.find((s) => s.id === active) || null;
  function open() {
    notify("");
    change(user ? "settings" : "login");
    modal.current?.showModal();
  }
  function switchTo(id: string) {
    if (user) localStorage.setItem("workspace:" + user.id, id);
    select(id);
    modal.current?.close();
  }
  useEffect(() => {
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((event, session) => {
      identify(session?.user ?? null);
      if (!session) {
        init(true);
        select("");
        list([]);
        setProfile("");
      }
      if (event === "SIGNED_IN" && session) modal.current?.close();
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const uid = user?.id;
  useEffect(() => {
    if (!uid || !db) return;
    let current = true;
    const client = db;
    init(false);
    async function refresh() {
      const [members, person] = await Promise.all([
        client
          .from("workspace_members")
          .select("role,workspaces(id,name)")
          .eq("user_id", uid!),
        client
          .from("profiles")
          .select("display_name")
          .eq("id", uid!)
          .maybeSingle(),
      ]);
      if (!current) return;
      init(true);
      if (members.error || person.error) {
        list([]);
        select("");
        notify("Workspace unavailable. Refresh to retry.");
        modal.current?.showModal();
        return;
      }
      const available = members.data.map((m) => ({
        ...(m.workspaces as unknown as { id: string; name: string }),
        role: m.role,
      }));
      list(available);
      setProfile(
        person.data?.display_name || user?.email?.split("@")[0] || "Account",
      );
      const saved = localStorage.getItem("workspace:" + uid);
      select(
        saved === ""
          ? ""
          : available.find((w) => w.id === saved)?.id || available[0]?.id || "",
      );
      if (!available.length) {
        change("create");
        notify("");
        modal.current?.showModal();
      }
    }
    refresh();
    return () => {
      current = false;
    };
  }, [uid]);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!db) return;
    const fields = new FormData(e.currentTarget);
    const value = (k: string) => String(fields.get(k) || "").trim();
    wait(true);
    notify("");
    try {
      if (!user) {
        const credentials = {
          email: value("email"),
          password: String(fields.get("password")),
        };
        const result =
          mode === "signup"
            ? await db.auth.signUp({
                ...credentials,
                options: { emailRedirectTo: location.origin },
              })
            : await db.auth.signInWithPassword(credentials);
        if (result.error) throw result.error;
        if (!result.data.session) {
          change("login");
          notify("Check your email to confirm your account, then sign in.");
        }
      } else if (mode === "create") {
        const name = value("business");
        if (!name) throw Error("Enter a workspace name.");
        const { data, error } = await db.rpc("new_workspace", { title: name });
        if (error) throw error;
        list([...spaces, { id: data, name, role: "owner" }]);
        switchTo(data);
      } else if (mode === "team" && space) {
        const { error } = await db.rpc("manage_member", {
          w: space.id,
          address: value("email"),
          access_level: value("role"),
        });
        if (error) throw error;
        notify("Access updated. Ask the member to refresh their dashboard.");
      } else {
        const name = value("profile");
        if (!name) throw Error("Enter your display name.");
        const { error } = await db
          .from("profiles")
          .upsert({ id: user.id, display_name: name });
        if (error) throw error;
        setProfile(name);
        notify("Profile saved.");
      }
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : (err as { message: string }).message || "Please try again.",
      );
    } finally {
      wait(false);
    }
  }
  const title = !user
    ? mode === "signup"
      ? "Create account"
      : "Sign in"
    : mode === "create"
      ? "Create workspace"
      : mode === "team"
        ? "Manage access"
        : "Your account";
  return (
    <>
      {ready ? (
        children({ space, profile: user ? profile : "", open })
      ) : (
        <main role="status">Opening Vyntora…</main>
      )}
      <dialog className="account" ref={modal} aria-labelledby="account-title">
        <section>
          <h2 id="account-title">{title}</h2>
          <button
            className="close"
            aria-label="Close account"
            onClick={() => modal.current?.close()}
          >
            <X />
          </button>
        </section>
        {!db ? (
          <p>
            Demo mode is available. Configure the Supabase URL and publishable
            key to enable accounts.
          </p>
        ) : (
          <>
            <form key={title} onSubmit={submit}>
              {!user ? (
                <>
                  <p>Keep your sales reports in a private workspace.</p>
                  <label>
                    Email
                    <input
                      type="email"
                      name="email"
                      autoComplete="email"
                      required
                    />
                  </label>
                  <label>
                    Password
                    <input
                      name="password"
                      type="password"
                      required
                      minLength={mode === "signup" ? 8 : 1}
                      autoComplete={
                        mode === "signup" ? "new-password" : "current-password"
                      }
                    />
                  </label>
                  <button disabled={busy}>
                    {title}
                    <ArrowRight />
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      change(mode === "signup" ? "login" : "signup");
                      notify("");
                    }}
                  >
                    {mode === "signup"
                      ? "Already registered? Sign in"
                      : "Create account"}
                  </button>
                </>
              ) : mode === "create" ? (
                <>
                  <p>
                    Start with an empty workspace. Demo sales will stay
                    separate.
                  </p>
                  <label>
                    Business name
                    <input
                      name="business"
                      required
                      maxLength={80}
                      placeholder="Business or team name"
                    />
                  </label>
                  <button disabled={busy}>
                    <Plus />
                    Create workspace
                  </button>
                </>
              ) : mode === "team" ? (
                <>
                  <p>
                    Set access for an existing verified user in {space?.name}.
                    Editors can import sales. Viewers can read and export.
                  </p>
                  <label>
                    Member email
                    <input name="email" type="email" required />
                  </label>
                  <label>
                    Access
                    <select name="role">
                      <option value="viewer">Viewer</option>
                      <option value="editor">Editor</option>
                      <option value="remove">Remove access</option>
                    </select>
                  </label>
                  <button disabled={busy}>Update access</button>
                </>
              ) : (
                <>
                  <p>{user.email}</p>
                  <label>
                    Display name
                    <input
                      name="profile"
                      defaultValue={profile}
                      maxLength={80}
                      required
                    />
                  </label>
                  <button disabled={busy}>Save profile</button>
                  <h3>Workspaces</h3>
                  {spaces.map((s) => (
                    <button
                      key={s.id}
                      className="secondary"
                      type="button"
                      onClick={() => switchTo(s.id)}
                    >
                      <Store />
                      {s.name} · {s.role}
                      {s.id === active ? " ✓" : ""}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      change("create");
                      notify("");
                    }}
                  >
                    <Plus />
                    New workspace
                  </button>
                  {space?.role === "owner" && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => {
                        change("team");
                        notify("");
                      }}
                    >
                      <Settings2 />
                      Manage access
                    </button>
                  )}
                </>
              )}
            </form>
            {user && mode !== "settings" && (
              <button
                className="secondary"
                onClick={() => {
                  change("settings");
                  notify("");
                }}
              >
                Back to account
              </button>
            )}
            {notice && <p role="status">{notice}</p>}
            <footer>
              <button className="secondary" onClick={() => switchTo("")}>
                Explore demo
              </button>
              {user && (
                <button
                  onClick={async () => {
                    const result = await db!.auth.signOut({ scope: "local" });
                    if (result.error) notify(result.error.message);
                    else modal.current?.close();
                  }}
                >
                  <LogOut />
                  Sign out
                </button>
              )}
            </footer>
          </>
        )}
      </dialog>
    </>
  );
}
export function AccountButton({ account }: { account: Account }) {
  const title = account.profile ? "Account and workspaces" : "Sign in";
  return (
    <button title={title} aria-label={title} onClick={account.open}>
      {account.profile ? <UserRound /> : <LogIn />}
      <span>{account.profile || title}</span>
    </button>
  );
}
export function Snapshots({
  id,
  active,
  onSelect,
}: {
  id: string;
  active: string;
  onSelect: (id: string) => void;
}) {
  const [files, set] = useState<
    { id: string; filename: string; created_at: string }[]
  >([]);
  useEffect(() => {
    let valid = true;
    db!
      .from("sales_imports")
      .select("id,filename,created_at")
      .eq("workspace_id", id)
      .order("created_at", { ascending: false })
      .limit(100)
      .then(({ data }) => {
        if (valid) set(data || []);
      });
    return () => {
      valid = false;
    };
  }, [id, active]);
  if (!files.length) return null;
  return (
    <Picker
      name="Recent imports"
      value={active}
      onChange={onSelect}
      icon={History}
      options={files.map((f) => ({
        value: f.id,
        label: f.filename,
        description: new Date(f.created_at).toLocaleString(),
      }))}
    />
  );
}
