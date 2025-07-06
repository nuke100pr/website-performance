import type { Job, Metrics } from "../shared";
export async function api<T = unknown>(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
): Promise<T> {
  const response = await fetch("/api/" + path, {
    method,
    headers: { "X-Checker": "1", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw Error(
      data.error ||
        (response.status === 429
          ? "Too many requests. Try later."
          : "Request unavailable. Check your access and try again."),
    );
  return data;
}
export const definitions: Record<keyof Metrics, [string, string, number?]> = {
  performance: ["Performance", "Overall loading and responsiveness score."],
  accessibility: [
    "Accessibility",
    "Weighted score for automated accessibility checks.",
  ],
  fcp: [
    "First Contentful Paint",
    "Time until the first text or image appears.",
    1800,
  ],
  lcp: [
    "Largest Contentful Paint",
    "Time until the largest visible content appears.",
    2500,
  ],
  cls: ["Cumulative Layout Shift", "How much content unexpectedly moves.", 0.1],
  tbt: [
    "Total Blocking Time",
    "Time long tasks prevent the page responding.",
    200,
  ],
  speed: ["Speed Index", "How quickly the visible page fills in.", 3400],
  bytes: ["Transfer size", "Data downloaded during the scan."],
  requests: ["Requests", "Number of recorded requests."],
};
export const keys = Object.keys(definitions) as (keyof Metrics)[];
export function fmt(k: keyof Metrics, n: number | null) {
  if (n == null) return "—";
  if (k === "bytes") return (n / 1000000).toFixed(2) + " MB";
  if (["fcp", "lcp", "speed"].includes(k)) return (n / 1000).toFixed(2) + " s";
  return Number(n.toFixed(3)) + (k === "tbt" ? " ms" : "");
}
export const sample: Job = {
  id: "sample",
  status: "COMPLETED",
  url: "https://example.com/",
  date: "",
  report: {
    engine: "Illustrative data",
    metrics: {
      performance: 94,
      accessibility: 88,
      fcp: 900,
      lcp: 1800,
      cls: 0.04,
      tbt: 120,
      speed: 2100,
      bytes: 1420000,
      requests: 6,
    },
    assets: [
      "index.html",
      "site.css",
      "app.js",
      "hero.jpg",
      "logo.svg",
      "body.woff2",
    ].map((name, i) => ({
      name,
      type: ["Document", "Stylesheet", "Script", "Image", "Image", "Font"][i],
      bytes: [30, 90, 370, 820, 10, 100][i] * 1000,
      start: [0, 220, 240, 300, 420, 550][i],
      time: [210, 170, 480, 950, 80, 120][i],
    })),
    issues: [
      {
        title: "Resize the hero image",
        why: "This 820 KB download delays the main content.",
        target: "hero.jpg",
        group: "Resources",
        severity: "Heuristic",
        fix: "Resize to the display width and encode as WebP.",
      },
      {
        title: "Button has no accessible name",
        why: "Screen readers cannot explain the action.",
        fix: "Add a descriptive aria-label.",
        target: "button.menu",
        group: "Accessibility",
        severity: "High",
      },
      {
        title: "Reduce unused JavaScript",
        why: "Unneeded code consumes bandwidth and CPU.",
        fix: "Load features on demand with dynamic import.",
        target: "app.js",
        group: "Performance",
        severity: "Moderate",
      },
    ],
  },
};
