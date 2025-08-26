# Architecture decisions

These decisions apply to the single-host release. Source paths identify where to verify each choice.

```mermaid
flowchart LR
  UI[React dashboard] -->|same-origin JSON| API[Express]
  API --> DB[(SQLite WAL)]
  Worker[Serial scheduler] --> DB
  Worker --> LH[Lighthouse]
  LH -->|CDP| Chrome[Fresh Chromium profile]
  Chrome --> Gate[Filtering proxy]
  Gate --> Internet[Public web]
  Popup[MV3 popup] -->|explicit click| Axe[Isolated axe and timing script]
  Popup -->|optional origin only| UI
```

## ADR 001 · Typed dashboard with local state

**Accepted.** The browser and API share Job, Report, Finding, Asset and Metrics in shared.ts. A nullable metric renders as unavailable, so a missing measurement cannot be confused with a perfect zero. TypeScript catches renamed fields during the build. Runtime URL, credential and limit checks remain necessary for untrusted inputs.

Session context supplies the library. A custom hook owns refresh, and each report owns its active tab and filters. Polling cleanup ignores late responses after changing reports. This keeps state transitions visible without a separate store. If multiple live views begin updating the same resources, move request deduplication and invalidation to a query cache.

## ADR 002 · SQLite and a persistent FIFO

**Accepted for one process.** Users, sessions, bookmarks, jobs and settings are relational. A completed job contains an immutable JSON snapshot of measurements, resource timings, findings, recommendations and engine version. The history query extracts scores. Sharing is a nullable unique capability on the job. This keeps the results consistent across exports and engine upgrades.

POST /api/jobs returns 202 after validation and insertion. The client polls GET /api/jobs/:id every 1.2 seconds. Jobs move through QUEUED → STARTING → SCANNING → ANALYSING → COMPLETED or FAILED. Fast stages can pass between polls. A failed scan keeps its history entry. Restarting preserves queued jobs and fails interrupted jobs. Scan admission stops at 25 waiting jobs. Chrome's load budget is 45 seconds and the Lighthouse call has a 100-second deadline.

Only one scheduler may use a database. This limits resource contention but caps throughput. For multiple replicas, move to PostgreSQL with atomic row claims, leases, idempotent completion and a shared quota store. Put browsers on dedicated workers and add queue-age alerts before increasing concurrency. Large snapshots and unpaginated history are the first storage and UI limits.

## ADR 003 · Synthetic measurement and evidence

**Accepted.** Lighthouse drives an isolated Chrome profile over CDP with its mobile defaults. The service retains selected fields and drops the raw audit. Network transfer sizes include protocol overhead where reported. Cached or blocked resources can have zero transfer. The waterfall uses relative request start and end times. When timing data is missing, bars can have zero duration.

Lighthouse findings are engine observations. The app assigns a review priority using the audit score below 0.5 as high. This is not a WCAG severity classification. Separate heuristics flag over 100 requests, durations above two seconds and transfers above 250 KB for images, 200 KB for scripts and 75 KB for stylesheets. These are investigation prompts. Lighthouse coverage findings depend on the loaded page state. Inspect other routes and interactions before removing code.

The comparison view permits exact normalized URL matches. It subtracts baseline values from selected values. Issue identity is title plus displayed target, so changed selectors or audit wording can produce a new and a resolved entry. Use repeated runs with the same engine, network and device profile for decisions.

## ADR 004 · Browser and network boundaries

**Accepted with deployment controls.** server/network.ts rejects credentials, nonstandard ports and non-web schemes. DNS answers must all be public. Direct proxy sockets use the validated IP. Browser loopback bypass and QUIC are disabled. HTTP forwarding supports GET and HEAD with a reduced header set. HTTPS uses CONNECT. With SCAN_PROXY the trusted upstream resolves the destination again and must enforce public-only routing itself. An upstream can affect timing. Keep TLS verification and the Chrome sandbox enabled.

Application checks alone cannot contain browser compromise or all browser networking. Before opening this service to the public, enforce outbound restrictions outside the process, including private, loopback, link-local, metadata, administrative and internal service destinations. Allow local access only to required proxy and control channels. Limit CPU, memory, processes and network transfer. Run as a dedicated unprivileged identity with no cloud credentials. Separate the scanner from account storage for deployments handling sensitive data.

## ADR 005 · Private by default

**Accepted.** Scrypt uses a unique random user UUID as salt. Sessions use high-entropy opaque cookies and hashed database tokens. Writes require X-Checker set to 1 and the API does not enable cross-origin access. The server enforces ownership in SQL. A separate guest principal is created on first scan. Cookie resets can reset guest quotas, so independent ingress throttling is necessary.

Share links put a random token in the URL fragment. The app retrieves a redacted snapshot from /api/public/:token. The public view retains origin, date, scores, timing, categories and advice. It omits paths, query strings, selectors and page-specific accessibility explanations. Revocation clears the capability. Do not log API paths containing tokens. The local extension uses navigation and resource entries for the current visit. Buffer limits, frames and timing restrictions may make this partial. Highlighting is temporary and does not rewrite the page.

## Release checklist

- Build with the deployed DASHBOARD_URL. Serve dist and /api from the same HTTPS origin. Use NODE_ENV=production. Set PROXY_HOPS only when all traffic traverses exactly that many trusted reverse proxies and direct access is blocked.
- Mount DB_PATH on persistent storage. Back up with SQLite's online backup mechanism and test restoration. Protect backups and align their expiration with report retention.
- Confirm sandbox support, deny private egress at the network boundary, patch Chrome, and apply request and bandwidth limits. Configure timeouts and monitor queue age, failures and disk space.
- Verify registration, admin identity, owner separation, link revocation, PDF output and the unpacked extension on the target installation. Add verified email and recovery before relying on email identity. Review privacy obligations for stored URLs.
- Run npm test, npm run build, npm audit and the live browser smoke test. Recheck after changing Chrome or Lighthouse.
