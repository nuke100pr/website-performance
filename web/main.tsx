import React, {
  useEffect,
  useState,
  useCallback,
  useContext,
  createContext,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowRight,
  Globe,
  History,
  ShieldCheck,
  ArrowUpRight,
  Trash2,
  Pencil,
  ChartSpline,
  Monitor,
  LoaderCircle,
} from "lucide-react";
import type { Account, Job } from "../shared";
import { api, sample } from "./data";
import { Dashboard } from "./report";
import "@fontsource-variable/manrope";
import "./style.css";
const Session = createContext<Account>({ jobs: [], sites: [] });
function useSession() {
  const [user, set] = useState<Account>({ jobs: [], sites: [] });
  const refresh = useCallback(() => api<Account>("me").then(set), []);
  return { user, refresh };
}
const share = location.hash.match(/^#share\/([a-f0-9]{64})$/)?.[1];
window.onhashchange = () => location.reload();
const stages = ["QUEUED", "STARTING", "SCANNING", "ANALYSING", "COMPLETED"];
function App() {
  const { user, refresh } = useSession();
  const [url, input] = useState(
      new URLSearchParams(location.search).get("url") || "",
    ),
    [page, go] = useState("Checker"),
    [err, error] = useState(""),
    [job, set] = useState<Job>(sample),
    [previous, compare] = useState<Job>(),
    [busy, wait] = useState(false);
  const fail = (e: Error) => {
    error(e.message);
    wait(false);
  };
  useEffect(() => {
    if (share)
      api<Job>("public/" + share)
        .then(set)
        .catch(fail);
    else refresh().catch(fail);
  }, []);
  const running = stages.slice(0, 4).includes(job.status);
  useEffect(() => {
    if (!running || share) return;
    let active = true;
    const timer = setTimeout(
      () =>
        api<Job>("jobs/" + job.id)
          .then((x) => {
            if (active) {
              set(x);
              if (x.report || x.error) refresh().catch(fail);
            }
          })
          .catch((e) => {
            if (active) {
              fail(e);
              set({
                ...job,
                status: "FAILED",
                error: "Status unavailable. Reopen this scan from My sites.",
              });
            }
          }),
      1200,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [job]);
  function navigate(p: string) {
    go(p);
    error("");
    window.scrollTo(0, 0);
  }
  async function start(raw: string, save = false) {
    error("");
    wait(true);
    const url = /^https?:\/\//i.test(raw.trim())
      ? raw.trim()
      : "https://" + raw.trim();
    try {
      if (save) {
        await api("sites", { url });
        await refresh();
        navigate("My sites");
      } else {
        const { id } = await api<{ id: string }>("jobs", { url });
        input(url);
        compare(undefined);
        set({ id, url, date: "", status: "QUEUED" });
        navigate("Checker");
      }
    } catch (e) {
      fail(e as Error);
    } finally {
      wait(false);
    }
  }
  const auth = page === "Sign in" || page === "Sign up";
  const form = (
    <form
      className="search"
      onSubmit={(e) => {
        e.preventDefault();
        start(url, page === "My sites");
      }}
    >
      <Globe />
      <input
        aria-label="Website URL"
        required
        placeholder="Enter a website URL"
        value={url}
        onChange={(e) => input(e.target.value)}
      />
      <button className="primary" disabled={busy || running}>
        {page === "My sites" ? "Save site" : "Analyze website"} <ArrowRight />
      </button>
    </form>
  );
  return (
    <Session.Provider value={user}>
      <header>
        <div className="row wrap">
          <a href="/" className="brand">
            <Activity />
            Pagepulse
          </a>
          {!share && (
            <>
              <button
                className={page === "Checker" ? "active" : ""}
                onClick={() => navigate("Checker")}
              >
                Checker
              </button>
              <button
                className={page === "My sites" ? "active" : ""}
                onClick={() => navigate("My sites")}
              >
                <History />
                My sites
              </button>
              {!!user.admin && (
                <button onClick={() => navigate("Admin")}>Admin</button>
              )}
              <div className="grow" />
              {user.email ? (
                <button
                  onClick={() =>
                    api("logout", {})
                      .then(() => location.assign("/"))
                      .catch(fail)
                  }
                >
                  Sign out
                </button>
              ) : (
                <>
                  <button onClick={() => navigate("Sign in")}>Sign in</button>
                  <button
                    className="primary"
                    onClick={() => navigate("Sign up")}
                  >
                    Sign up <ArrowUpRight />
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </header>
      <main>
        {err && <p role="alert">{err}</p>}
        {page === "Checker" && !share && (
          <div className="hero">
            <Waves />
            <div>
              <b className="eyebrow">
                <Activity /> Website performance checker
              </b>
              <h1>
                How fast is your <em>website?</em>
              </h1>
              <p>
                Check speed, accessibility, and resource usage in one report.
              </p>
              {form}
              <div className="row hints">
                <ShieldCheck /> Private by default <span>·</span> <Monitor />{" "}
                Powered by Lighthouse
              </div>
            </div>
          </div>
        )}
        <div className="wrap">
          {page === "Checker" &&
            (running ? (
              <article role="status">
                <h2>
                  <LoaderCircle className="spin" /> {job.status} · {job.url}
                </h2>
                <progress
                  aria-label="Scan progress"
                  max="5"
                  value={stages.indexOf(job.status) + 1}
                />
                <p>Keep this tab open or check My sites for progress.</p>
              </article>
            ) : job.error ? (
              <article role="alert">{job.error}</article>
            ) : job.report && (!share || job.id !== "sample") ? (
              <Dashboard
                key={job.id}
                job={job}
                publicView={!!share}
                member={!!user.email}
                save={() => start(job.url, true)}
                update={set}
                fail={fail}
                previous={previous}
              />
            ) : null)}
          {auth && (
            <article className="auth">
              <h2>{page}</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  api(
                    page === "Sign in" ? "login" : "register",
                    Object.fromEntries(new FormData(e.currentTarget)),
                  )
                    .then(() => location.assign("/"))
                    .catch(fail);
                }}
              >
                <label>
                  Email
                  <input required name="email" type="email" />
                </label>
                <label>
                  Password · 10 characters minimum
                  <input
                    name="password"
                    type="password"
                    minLength={10}
                    required
                  />
                </label>
                <button className="primary">{page}</button>
              </form>
              <p>
                Guest history stays separate. Sign in before scanning to keep
                reports in your account.
              </p>
            </article>
          )}
          {page === "My sites" && (
            <article>
              <h2>My sites</h2>
              {user.email ? (
                form
              ) : (
                <p>Sign in to bookmark websites and share reports.</p>
              )}
              <Library
                refresh={refresh}
                fail={fail}
                scan={(u) => start(u)}
                open={async (id, base) => {
                  try {
                    const result = await api<Job>("jobs/" + id);
                    compare(base ? await api<Job>("jobs/" + base) : undefined);
                    set(result);
                    navigate("Checker");
                  } catch (e) {
                    fail(e as Error);
                  }
                }}
              />
            </article>
          )}
          {page === "Admin" && <Admin fail={fail} />}
        </div>
      </main>
    </Session.Provider>
  );
}
function Waves() {
  return (
    <svg
      className="waves"
      viewBox="0 0 1440 400"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {[1, -1].map((side) => (
        <g
          key={side}
          transform={side === 1 ? "" : "translate(1440 28) scale(-1 1)"}
        >
          {Array.from({ length: 35 }, (_, i) => (
            <path
              key={i}
              d={
                "M -40 " +
                (95 + i * 6) +
                " C 115 " +
                (95 + i * 8) +
                " 145 " +
                (418 - i * 6) +
                " 355 " +
                (319 + i * 3) +
                " S 605 305 740 401"
              }
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
function Library({
  refresh,
  fail,
  scan,
  open,
}: {
  refresh: () => Promise<void>;
  fail: (e: Error) => void;
  scan: (s: string) => void;
  open: (id: string, base?: string) => void;
}) {
  const { jobs, sites } = useContext(Session),
    [filter, set] = useState(""),
    [base, choose] = useState<Job>();
  const history = jobs
    .filter((x) => x.url === filter && x.score != null)
    .slice(0, 15)
    .reverse();
  return (
    <>
      {sites.map((x) => (
        <section className="row" key={x.id}>
          <button onClick={() => set(x.url)}>{x.name}</button>
          <span className="grow">{x.url}</span>
          <button onClick={() => scan(x.url)}>Scan</button>
          <button
            aria-label="Rename"
            onClick={() => {
              const name = prompt("Site name", x.name);
              if (name)
                api("sites/" + x.id, { name }, "PATCH")
                  .then(refresh)
                  .catch(fail);
            }}
          >
            <Pencil />
          </button>
          <button
            aria-label="Remove bookmark"
            onClick={() =>
              api("sites/" + x.id, {}, "DELETE")
                .then(refresh)
                .catch(fail)
            }
          >
            <Trash2 />
          </button>
        </section>
      ))}
      <h3>
        <History />
        Scan history
      </h3>
      <select
        aria-label="Filter website"
        value={filter}
        onChange={(e) => set(e.target.value)}
      >
        <option value="">All websites</option>
        {[...new Set([...jobs, ...sites].map((x) => x.url))].map((u) => (
          <option key={u}>{u}</option>
        ))}
      </select>
      {history.length > 0 && (
        <>
          <h3>Performance trend · last {history.length} scans</h3>
          <div className="trend">
            {history.map((x) => (
              <button
                key={x.id}
                title={new Date(x.date).toLocaleString()}
                aria-label={"Open " + x.date + " score " + x.score}
                style={{ height: 30 + x.score! }}
                onClick={() => open(x.id)}
              >
                {x.score}
              </button>
            ))}
          </div>
        </>
      )}
      {base && (
        <button onClick={() => choose(undefined)}>Clear baseline</button>
      )}
      {!jobs.length && <p>Your scans will appear here.</p>}
      {jobs
        .filter((x) => !filter || x.url === filter)
        .map((x) => (
          <section className="row" key={x.id}>
            <div className="grow">
              {x.url}
              <p>
                {new Date(x.date).toLocaleString()} · {x.status}
              </p>
            </div>
            {x.status === "COMPLETED" &&
              (base?.url === x.url && x.id !== base.id ? (
                <button onClick={() => open(x.id, base.id)}>
                  <ChartSpline />
                  Compare
                </button>
              ) : (
                <button
                  aria-pressed={x.id === base?.id}
                  onClick={() => choose(x)}
                >
                  Baseline
                </button>
              ))}
            <button onClick={() => open(x.id)}>Open</button>
          </section>
        ))}
    </>
  );
}
type Stats = {
  settings: Record<string, number>;
  users: { id: string; email: string; admin: number; blocked: number }[];
  usage: { status: string; n: number }[];
  failed: Job[];
};
function Admin({ fail }: { fail: (e: Error) => void }) {
  const [data, set] = useState<Stats>();
  function load() {
    api<Stats>("admin").then(set).catch(fail);
  }
  useEffect(load, []);
  const save = (body: object) => api("admin", body).then(load).catch(fail);
  if (!data) return null;
  return (
    <article>
      <h2>Administration</h2>
      <p>{data.usage.map((x) => x.status + " " + x.n).join(" · ")}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(
            Object.fromEntries(
              [...new FormData(e.currentTarget)].map(([k, v]) => [
                k,
                Number(v),
              ]),
            ),
          );
        }}
      >
        {["guest", "member", "days"].map((k, i) => (
          <label key={k}>
            {["Guest daily limit", "Member daily limit", "Retention days"][i]}
            <input
              type="number"
              name={k}
              defaultValue={data.settings[k]}
              min="1"
              max="3650"
              required
            />
          </label>
        ))}
        <label>
          <input
            type="checkbox"
            value="1"
            name="paused"
            defaultChecked={!!data.settings.paused}
          />{" "}
          Pause queue
        </label>
        <button>Apply settings</button>
      </form>
      <h3>Users</h3>
      {data.users.map((u) => (
        <p key={u.id}>
          {u.email}{" "}
          {!u.admin && (
            <button onClick={() => save({ id: u.id, blocked: !u.blocked })}>
              {u.blocked ? "Enable" : "Suspend"}
            </button>
          )}
        </p>
      ))}
      <h3>Failed jobs</h3>
      {data.failed.map((j) => (
        <p key={j.id}>
          {j.date} · {j.id} · {j.error}
        </p>
      ))}
    </article>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
