"use client";
import { Paged } from "./Pagination";
import { createClient, type User } from "@supabase/supabase-js";
import { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  Store,
  Eye,
  EyeOff,
  LogOut,
  Settings2,
  X,
  Plus,
  History,
  ChevronRight,
} from "lucide-react";
import Picker from "./Picker";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const db = url && key ? createClient(url, key) : null;

export async function workspaceFetch(path: string, options: RequestInit) {
  if (!db || !path.startsWith("/api/")) throw Error("Workspace unavailable.")
  const {data:{session}} = await db.auth.getSession()
  if (!session) throw Error("Sign in again to continue.")
  const headers = new Headers(options.headers)
  headers.set("Authorization", "Bearer " + session.access_token)
  return fetch(path, {...options,headers,redirect:"error"})
}

type Space = { id: string; name: string; role: string };
export type Account = {
  space: Space;
  profile: string;
  open: () => void;
  leave: () => void;
  panel: React.ReactNode;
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
  const [visible, reveal] = useState(false);
  const [failed, fail] = useState(false);
  const lastUser = useRef("");
  function route(next: string, replace = false) {
    const path =
      next === "home" || next === "create-first"
        ? "/dashboard"
        : "/" +
          (["login", "signup", "forgot", "reset"].includes(next)
            ? next
            : "profile");
    if (location.pathname !== path)
      window.history[replace ? "replaceState" : "pushState"](null, "", path);
    change(next);
    notify("");
    reveal(false);
  }
  useEffect(() => {
    function read() {
      const page = location.pathname.slice(1);
      change(page === "profile" ? "settings" : page === "dashboard" ? "home" : page || "home");
      notify("");
      reveal(false);
    }
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  useEffect(() => {
    if (!ready || !db) return;
    if (!user && !["login", "signup", "forgot"].includes(mode)) {
      route("login", true);
      if (mode === "reset") notify("This reset link is invalid or expired. Request a new one.");
    }
    if (
      user &&
      mode !== "reset" &&
      space &&
      ["login", "signup", "forgot", "create-first"].includes(mode)
    )
      route("home", true);
  }, [ready, user, mode, active]);
  const space = spaces.find((s) => s.id === active) || null;
  function open() {
    window.scrollTo(0, 0);
    route("settings");
  }
  function switchTo(id: string) {
    if (user) localStorage.setItem("workspace:" + user.id, id);
    select(id);
    route("home", true);
  }
  useEffect(() => {
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") route("reset", true);
      if (lastUser.current !== session?.user.id) {
        lastUser.current = session?.user.id || "";
        if (session) {
          init(false);
          list([]);
          select("");
          setProfile("");
        }
      }
      identify(session?.user ?? null);
      if (!session) {
        init(true);
        select("");
        list([]);
        setProfile("");
      }
      if (event === "SIGNED_OUT") {
        fail(false);
        route("login", true);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const uid = user?.id;
  useEffect(() => {
    if (!uid || !db) return;
    let current = true;
    const client = db;
    init(false);
    fail(false);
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
        fail(true);
        return;
      }
      const available = members.data.map((m) => ({
        ...(m.workspaces as unknown as { id: string; name: string }),
        role: m.role,
      }));
      list(available);
      setProfile(
        person.data?.display_name ||
          user?.user_metadata?.full_name ||
          user?.email?.split("@")[0] ||
          "Account",
      );
      const saved = localStorage.getItem("workspace:" + uid);
      select(
        available.find((w) => w.id === saved)?.id || available[0]?.id || "",
      );
      if (!available.length && location.pathname !== "/reset")
        route("create-first", true);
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
      if (mode === "forgot") {
        const { error } = await db.auth.resetPasswordForEmail(value("email"), {
          redirectTo: location.origin + "/reset",
        });
        if (error) throw error;
        notify("If the email is registered, a reset link is on its way.");
      } else if (mode === "reset") {
        const { error } = await db.auth.updateUser({
          password: String(fields.get("password")),
        });
        if (error) throw error;
        route(space ? "home" : "create-first", true);
      } else if (!user) {
        const credentials = {
          email: value("email"),
          password: String(fields.get("password")),
        };
        const result =
          mode === "signup"
            ? await db.auth.signUp({
                ...credentials,
                options: {
                  emailRedirectTo: location.origin + "/dashboard",
                  data: { full_name: value("name") },
                },
              })
            : await db.auth.signInWithPassword(credentials);
        if (result.error) throw result.error;
        if (!result.data.session) {
          route("login", true);
          notify("Already registered? Sign in with your original password or use Forgot password. New here? Check your inbox for a confirmation link.");
        }
      } else if (mode === "create" || !space) {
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
  useEffect(() => {
    const titles: Record<string, string> = {
      login: "Sign in",
      signup: "Create account",
      forgot: "Reset password",
      reset: "New password",
      settings: "My profile",
      team: "Team access",
      create: "New workspace",
      "create-first": "New workspace",
    };
    if (titles[mode]) document.title = titles[mode] + " · Vyntora";
    else if (mode === "home")
      document.title =
        (document.querySelector(".content h1")?.textContent ||
          "Sales overview") + " · Vyntora";
  }, [mode]);
  async function logout() {
    const result = await db!.auth.signOut({ scope: "local" });
    if (result.error) notify(result.error.message);
  }
  const signup = mode === "signup",
    forgot = mode === "forgot",
    reset = mode === "reset" && !!user;
  const setup = !!user && !space && !reset;
  const title = reset
    ? "Choose a new password"
    : setup
      ? "Create a workspace"
      : signup
        ? "Create your account"
        : forgot
          ? "Reset your password"
          : "Welcome back";
  const logo = (
    <div className="identity">
      <i /> Vyntora
    </div>
  );
  const business = (
    <>
      <label>
        Workspace name
        <input
          name="business"
          required
          maxLength={80}
          placeholder="Business or team name"
        />
      </label>
      <button disabled={busy}>
        Create workspace <ArrowRight />
      </button>
    </>
  );
  const message = notice && <p role="status">{notice}</p>;
  if (!db)
    return (
      <main className="gate">
        {logo}
        <h1>Account service unavailable</h1>
        <p>
          Configure the Supabase URL and publishable key before starting
          Vyntora.
        </p>
      </main>
    );
  if (!ready)
    return (
      <main role="status" className="gate">
        {logo}Opening your workspace…
      </main>
    );
  if (failed && user)
    return (
      <main className="gate">
        {logo}
        {message}
        <button onClick={() => location.reload()}>Retry</button>
        <button className="secondary" onClick={logout}>
          Sign out
        </button>
      </main>
    );
  if (!user || !space || reset)
    return (
      <div className="access account">
        <div className="brandPanel">
          {logo}
          <div className="statement">
            <span>BUSINESS INTELLIGENCE</span>
            <h2>
              See the numbers.
              <br />
              Plan your next move.
            </h2>
          </div>
          <svg
            viewBox="0 0 800 640"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {Array.from({ length: 66 }, (_, i) => (
              <path
                key={i}
                d={`M -10 ${180 + i * 7} C 300 ${120 + i * 11} 460 ${780 - i * 9} 820 ${i * 6}`}
                stroke="white"
                strokeOpacity={0.13 + i / 300}
                fill="none"
              />
            ))}
          </svg>
        </div>
        <div className="entry">
          <form key={title} onSubmit={submit}>
            {logo}
            <h1>{title}</h1>
            <p>
              {setup
                ? "Your reports and team will live here."
                : signup
                  ? "Start your first workspace."
                  : forgot
                    ? "Enter your account email to request a link."
                    : reset
                      ? "Use at least eight characters."
                      : "Sign in to your workspace."}
            </p>
            {setup ? (
              business
            ) : (
              <>
                {signup && (
                  <label>
                    Full name
                    <input
                      name="name"
                      autoComplete="name"
                      required
                      maxLength={80}
                      placeholder="Your name"
                    />
                  </label>
                )}
                {!reset && (
                  <label>
                    Email address
                    <input
                      type="email"
                      name="email"
                      autoComplete="email"
                      required
                      placeholder="you@company.com"
                    />
                  </label>
                )}
                {!forgot && (
                  <label>
                    Password
                    <div className="pw">
                      <input
                        type={visible ? "text" : "password"}
                        name="password"
                        required
                        minLength={signup || reset ? 8 : 1}
                        autoComplete={
                          signup || reset ? "new-password" : "current-password"
                        }
                        placeholder={
                          signup || reset
                            ? "At least 8 characters"
                            : "Enter your password"
                        }
                      />
                      <button
                        type="button"
                        aria-label={visible ? "Hide password" : "Show password"}
                        onClick={() => reveal(!visible)}
                      >
                        {visible ? <EyeOff /> : <Eye />}
                      </button>
                    </div>
                  </label>
                )}
                {!signup && !forgot && !reset && (
                  <button
                    className="link forgot"
                    type="button"
                    onClick={() => route("forgot")}
                  >
                    Forgot password?
                  </button>
                )}
                <button disabled={busy}>
                  {busy
                    ? "Please wait…"
                    : signup
                      ? "Create account"
                      : forgot
                        ? "Send reset link"
                        : reset
                          ? "Update password"
                          : "Sign in"}
                  <ArrowRight />
                </button>
              </>
            )}
            {message}
            {user ? (
              <button className="link" type="button" onClick={logout}>
                Sign out
              </button>
            ) : (
              <p className="alternate">
                {signup
                  ? "Already registered?"
                  : forgot
                    ? ""
                    : "New to Vyntora?"}{" "}
                <button
                  type="button"
                  className="link"
                  onClick={() => route(signup || forgot ? "login" : "signup")}
                >
                  {signup || forgot ? "Sign in" : "Create account"}
                </button>
              </p>
            )}
          </form>
        </div>
      </div>
    );
  const settings = ["settings", "team", "create"].includes(mode);
  const panel = settings ? (
    <div className="account settings">
      <article className="profileBanner">
        <div className="portrait">
          {profile
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((word) => word[0])
            .join("")
            .toUpperCase()}
        </div>
        <div>
          <h2>{profile}</h2>
          <p>{user.email}</p>
        </div>
        <button className="secondary" onClick={logout}>
          <LogOut /> Sign out
        </button>
      </article>
      {mode === "settings" ? (
        <>
          <article>
            <h2>Personal details</h2>
            <form onSubmit={submit}>
              <label>
                Display name
                <input
                  name="profile"
                  defaultValue={profile}
                  required
                  maxLength={80}
                />
              </label>
              <button disabled={busy}>Save profile</button>
            </form>
            {message}
          </article>
          <article>
            <h2>Workspaces</h2>
            <Paged compact items={spaces}>
              {(page) =>
                page.map((item) => (
                  <button
                    key={item.id}
                    className="secondary switcher"
                    aria-current={item.id === active}
                    onClick={() => switchTo(item.id)}
                  >
                    <Store />
                    {item.name}
                    <small>{item.role}</small>
                    {item.id === active ? "✓" : <ChevronRight />}
                  </button>
                ))
              }
            </Paged>
            <footer>
              <button className="secondary" onClick={() => route("create")}>
                <Plus />
                New workspace
              </button>
              {space.role === "owner" && (
                <button className="secondary" onClick={() => route("team")}>
                  <Settings2 />
                  Manage access
                </button>
              )}
            </footer>
          </article>
        </>
      ) : (
        <article className="workspaceForm">
          <h2>{mode === "create" ? "New workspace" : "Manage access"}</h2>
          <form onSubmit={submit}>
            {mode === "create" ? (
              business
            ) : (
              <>
                <p>Add or update a verified member of {space.name}.</p>
                <label>
                  Member email
                  <input type="email" name="email" required />
                </label>
                <label>
                  Access
                  <AccessPicker/>
                </label>
                <button disabled={busy}>Update access</button>
              </>
            )}
          </form>
          {message}
          <button className="secondary" onClick={() => route("settings")}>
            Back to profile
          </button>
        </article>
      )}
    </div>
  ) : null;
  return children({ space, profile, open, panel, leave: () => route("home") });
}
export function AccountButton({ account }: { account: Account }) {
  return (
    <button
      aria-current={account.panel ? "page" : undefined}
      title="My profile"
      aria-label="My profile"
      onClick={account.open}
    >
      <u>{account.profile.slice(0, 1).toUpperCase()}</u>
      <span>
        {account.profile}
        <small>My profile</small>
      </span>
    </button>
  );
}
export function Snapshots({
  fallback,
  id,
  active,
  onSelect,
}: {
  fallback: string;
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
  if (files.length < 2)
    return <strong className="reportName">{fallback}</strong>;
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

function AccessPicker(){
  const [role,setRole]=useState("viewer");
  return <Picker name="Workspace access" field="role" value={role} onChange={setRole}
    options={[{value:"viewer",label:"Viewer"},{value:"editor",label:"Editor"},{value:"remove",label:"Remove access"}]}/>;
}
