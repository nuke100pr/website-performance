import { useState, useMemo } from "react";
import {
  Globe,
  Download,
  Share2,
  LayoutGrid,
  Layers,
  Lightbulb,
  Gauge,
  Accessibility,
  ChartNoAxesCombined,
  Bookmark,
  MonitorSmartphone,
} from "lucide-react";
import type { Job, Report, Finding } from "../shared";
import { api, definitions, keys, fmt } from "./data";
export function Dashboard({
  job,
  save,
  member,
  publicView,
  update,
  fail,
  previous,
}: {
  job: Job;
  save: () => void;
  member: boolean;
  publicView: boolean;
  update: (j: Job) => void;
  fail: (e: Error) => void;
  previous?: Job;
}) {
  const [tab, set] = useState(0),
    [filter, select] = useState("All");
  const report = job.report!,
    { metrics: m, issues, assets } = report;
  const sample = job.id === "sample";
  const link = location.origin + "/#share/" + job.share;
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [JSON.stringify({ url: job.url, date: job.date, report }, null, 2)],
        { type: "application/json" },
      ),
    );
    a.download = "pagepulse.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const toggle = () =>
    api<{ share: string }>("jobs/" + job.id + "/share", { enabled: !job.share })
      .then((x) => update({ ...job, ...x }))
      .catch(fail);
  return (
    <article>
      <div className="row head">
        <div className="icon">
          <Globe />
        </div>
        <div className="grow">
          <h2>
            {job.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}{" "}
            {sample && <small>Sample report</small>}
          </h2>
          <span>
            {sample
              ? "Explore an example scan"
              : new Date(job.date).toLocaleString()}{" "}
            · Mobile lab test
          </span>
        </div>
        {!publicView && !sample && member && (
          <>
            <button onClick={save}>
              <Bookmark />
              Save site
            </button>
            <button onClick={toggle}>
              <Share2 />
              {job.share ? "Revoke link" : "Share"}
            </button>
          </>
        )}
        <details className="export">
          <summary>
            <Download />
            Export
          </summary>
          <div>
            <button onClick={download}>JSON</button>
            <button
              onClick={() => {
                select("All");
                set(0);
                setTimeout(() => {
                  const closed = document.querySelectorAll<HTMLDetailsElement>(
                    "article details:not([open])",
                  );
                  closed.forEach((el) => (el.open = true));
                  window.addEventListener(
                    "afterprint",
                    () => closed.forEach((el) => (el.open = false)),
                    { once: true },
                  );
                  window.print();
                }, 100);
              }}
            >
              Print / PDF
            </button>
          </div>
        </details>
      </div>
      {job.share && (
        <p className="shareLink">
          Anyone with this link can see the redacted report.{" "}
          <a href={link}>{link}</a>
        </p>
      )}
      <nav>
        {["Overview", "Resources", "Accessibility", "Recommendations"].map(
          (t, i) => {
            const Icon = [LayoutGrid, Layers, Accessibility, Lightbulb][i];
            return (
              <button
                key={t}
                aria-pressed={tab === i}
                onClick={() => {
                  set(i);
                  select("All");
                }}
              >
                <Icon />
                {t}
                {i === 3 && <small>{issues.length}</small>}
              </button>
            );
          },
        )}
      </nav>
      {previous?.report && <Comparison before={previous} after={job} />}
      <div className={tab ? "printOnly" : ""}>
        <div className="scores">
          {(["performance", "accessibility"] as const).map((k, i) => {
            const Icon = i ? Accessibility : Gauge,
              n = m[k],
              color = n >= 90 ? "green" : n >= 50 ? "amber" : "red";
            return (
              <section key={k} className={"row " + color}>
                <div className="ring">
                  <svg viewBox="0 0 100 100">
                    <circle
                      cx="50"
                      cy="50"
                      r="44"
                      pathLength="100"
                      strokeDasharray={n + " 100"}
                    />
                  </svg>
                  {n}
                </div>
                <div>
                  <h3>
                    <Icon />
                    {definitions[k][0]}
                  </h3>
                  <strong>
                    {n >= 90 ? "Good" : n >= 50 ? "Needs improvement" : "Poor"}
                  </strong>
                  <div className="muted">
                    {issues.filter((x) => x.group === definitions[k][0])
                      .length === 1
                      ? "1 finding"
                      : issues.filter((x) => x.group === definitions[k][0])
                          .length + " findings"}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
        <h3>
          <ChartNoAxesCombined />
          Performance metrics
        </h3>
        <div className="metrics">
          {keys.slice(2, 8).map((k) => {
            const [title, hint, max] = definitions[k],
              v = m[k];
            return (
              <section key={k}>
                <span>{title}</span>
                <h2>
                  {max && v != null && (
                    <i
                      className={
                        v <= max ? "green" : v <= max * 2 ? "amber" : "red"
                      }
                    />
                  )}
                  {fmt(k, v)}
                </h2>
                {hint}
              </section>
            );
          })}
        </div>
      </div>
      <div className={tab !== 1 ? "printOnly" : ""}>
        <Resources report={report} />
      </div>
      <div className={tab === 1 ? "printOnly" : ""}>
        <h3>
          <Lightbulb />
          {tab === 2 ? "Accessibility findings" : "Recommendations"}
        </h3>
        {tab === 3 && (
          <select
            aria-label="Category"
            value={filter}
            onChange={(e) => select(e.target.value)}
          >
            {["All", "Performance", "Resources", "Accessibility"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        )}
        <Findings
          list={issues.filter((x) =>
            tab === 2
              ? x.group === "Accessibility"
              : filter === "All" || x.group === filter,
          )}
        />
      </div>
      <p>
        <MonitorSmartphone /> {report.engine} · Synthetic mobile results can
        vary by run, network and browser. They do not measure actual visitors.
        Automated checks cannot establish WCAG compliance. Test keyboard
        navigation and screen readers manually.
      </p>
    </article>
  );
}
function Findings({ list }: { list: Finding[] }) {
  return (
    <>
      {!list.length && <p>No findings in this category.</p>}
      {list.map((x, i) => (
        <details key={i} className="issue">
          <summary>
            {x.title}{" "}
            <small>
              {x.group} · {x.severity}
            </small>
          </summary>
          <p>{x.why}</p>
          <code>{x.target}</code>
          <p>
            <b>Suggested fix</b> {x.fix}
          </p>
          {x.guide && (
            <a href={x.guide} target="_blank" rel="noreferrer">
              Read guidance ↗
            </a>
          )}
        </details>
      ))}
    </>
  );
}
function Resources({ report }: { report: Report }) {
  const [type, set] = useState("All");
  const totals = useMemo(() => {
    const t: Record<string, number> = {};
    for (const x of report.assets) t[x.type] = (t[x.type] || 0) + x.bytes;
    return t;
  }, [report]);
  const end = Math.max(1, ...report.assets.map((x) => x.start + x.time));
  return (
    <>
      <h3>Resource breakdown · {report.metrics.requests} requests</h3>
      <div className="row">
        {Object.entries({ All: report.metrics.bytes, ...totals }).map(
          ([k, v]) => (
            <button key={k} aria-pressed={type === k} onClick={() => set(k)}>
              {k} {Math.round(v / 1000)} KB
            </button>
          ),
        )}
      </div>
      <h3>Loading timeline</h3>
      {report.assets
        .filter((x) => type === "All" || x.type === type)
        .map((x, i) => (
          <details key={i}>
            <summary className="timeline">
              <span>{x.name}</span>
              <span>
                <b
                  style={{
                    marginLeft: (x.start / end) * 100 + "%",
                    width: (x.time / end) * 100 + "%",
                  }}
                />
              </span>
              {Math.round(x.time)} ms
            </summary>
            {x.name} · {x.bytes} bytes · starts at {Math.round(x.start)} ms
          </details>
        ))}
    </>
  );
}
function Comparison({ before, after }: { before: Job; after: Job }) {
  const a = before.report!,
    b = after.report!;
  const diff = (x: Report, y: Report) =>
    x.issues
      .filter(
        (i) =>
          !y.issues.some((j) => j.title === i.title && j.target === i.target),
      )
      .map((i) => i.title)
      .join(", ") || "None";
  return (
    <>
      <h3>Compared with {new Date(before.date).toLocaleString()}</h3>
      <table>
        <thead>
          <tr>
            <th>Metric</th>
            <th>Baseline</th>
            <th>Selected</th>
            <th>Change</th>
          </tr>
        </thead>
        <tbody>
          {keys.map((k) => {
            const x = a.metrics[k],
              y = b.metrics[k],
              d = x == null || y == null ? null : y - x;
            return (
              <tr key={k}>
                <td>{definitions[k][0]}</td>
                <td>{fmt(k, x)}</td>
                <td>{fmt(k, y)}</td>
                <td>
                  {d == null ? (
                    "—"
                  ) : (
                    <strong
                      className={
                        !d
                          ? ""
                          : (
                                k === "performance" || k === "accessibility"
                                  ? d > 0
                                  : d < 0
                              )
                            ? "green"
                            : "red"
                      }
                    >
                      {d > 0 ? "+" : ""}
                      {fmt(k, d)}
                    </strong>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p>New findings · {diff(b, a)}</p>
      <p>Resolved · {diff(a, b)}</p>
    </>
  );
}
