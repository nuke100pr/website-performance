# Pagepulse · Website Performance Checker

Pagepulse runs mobile Lighthouse tests against public pages. It shows how quickly content appears, what gets downloaded and which accessibility problems automation can find. A Chrome extension checks the open document locally, including development pages that the server cannot reach.

![Pagepulse checker and illustrative report](docs/checker.png)

## Run locally

Install Node.js 24 LTS, npm and a current Chrome or Chromium. Run as a regular user with the Chrome sandbox enabled.

```sh
npm ci
npm run build
npm start
```

Visit **http://localhost:3000**. Set `CHROME_PATH=/usr/bin/chromium` before starting if automatic discovery fails. A public scan needs DNS and outbound web access. The landing report is a labeled example. Submit a URL for a real test. Never submit signed links, reset links or secrets.

For development, leave the API running and start `npm run dev` in another terminal. Vite proxies /api to port 3000. Restart the API after editing server files.

## Try a complete workflow

1. Register with a password of at least ten characters. Guest scans belong to a separate browser session.
2. Analyze a page. The request returns immediately after validation. Follow progress here or return through **My sites**.
3. Inspect the resource timeline by type. Expand findings for fixes and guidance. The performance and accessibility scores run from 0 to 100. Lower times, layout shift and transfer sizes usually indicate improvement.
4. Choose **Save site** to bookmark the URL. Rename the bookmark or remove it without deleting historical reports. Select a website to see the last 15 completed scores.
5. Scan the same URL after a change. In history, select **Baseline** on the older result and **Compare** on the newer one. Review deltas and new or resolved findings. Repeat tests under comparable conditions before drawing conclusions.
6. **Export** downloads structured JSON or opens the browser print dialog for Save as PDF. Owner exports contain private URLs and selectors. **Share** creates a redacted bearer link for a completed member report. **Revoke link** disables future access. Anyone who already downloaded a copy keeps it.

These are synthetic tests. They do not describe real visitor percentiles. Automated accessibility checks cannot establish WCAG compliance. Verify content quality, contrast, focus order, keyboard interaction and assistive technology behavior manually.

## Chrome extension

Build with the commands above. Open chrome://extensions, enable Developer mode and select **Load unpacked** → **dist/extension**. Pin Pagepulse, visit an ordinary page and click **Inspect current page**. Review navigation timing, resource counts and axe findings. Highlight the first match where the selector works in the main document. Chrome restricts internal pages and some frames.

Only activeTab and scripting permissions are requested. The popup initiates inspection and receives a summary from an isolated script. Nothing is sent automatically. **Open full checker** passes only the origin to the dashboard. Add the specific path if needed and submit to start a fresh anonymous-browser test. Set DASHBOARD_URL to your HTTPS deployment before building for distribution.

## Administration and configuration

Register an account you control, then run `npm run admin -- owner@example.org` against the same database. Verify the account identity yourself. Email ownership is not verified by this release. Admins see counts, recent failed job IDs and accounts. They can suspend accounts, pause the queue, change quotas and set retention. Defaults are three scans per guest session and 30 per member per rolling day, plus an IP ceiling of 50 submission or bookmark attempts per hour. Cleanup runs hourly and at startup. Default retention is 30 days. Sessions last seven days.

| Variable | Purpose |
| --- | --- |
| PORT | Express port, default 3000 |
| DB_PATH | Writable SQLite path, default checker.sqlite |
| NODE_ENV | Set to production behind HTTPS to require Secure cookies |
| CHROME_PATH | Local Chrome executable |
| SCAN_PROXY | Optional trusted HTTP CONNECT proxy for HTTPS traffic. Must independently block private destinations. Plain HTTP uses direct sockets. |
| DASHBOARD_URL | Extension build target, default http://localhost:3000 |

## Verification

```sh
npm test
npm run build
npm audit
# With the built app running and Chromium installed
node tests/browser.mjs
```

The API tests use an in-memory database. The browser smoke test checks the bundled inspector on faulty markup, scans example.com at mobile width, opens the timeline and downloads JSON. Set TEST_URL and CHROME_PATH for other installations.

## Public deployment

This repository contains the app and extension source. Hosting is separate. Use a Node host with persistent storage and sandboxed Chrome, not a static file host. Read the [architecture decisions and release checklist](docs/architecture.md) before accepting untrusted traffic. See also the [Vite and Webpack report](docs/build-tools.md).
