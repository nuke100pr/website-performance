import lighthouse from "lighthouse";
import { launch } from "chrome-launcher";
import { proxy } from "./network";
import type { Report, Asset, Finding } from "../shared";
const fixes: Record<string, string> = {
  "cache-insight": "Give versioned static assets a long cache lifetime.",
  "render-blocking-insight":
    "Inline critical styles and defer noncritical scripts.",
  "network-dependency-tree-insight":
    "Shorten request chains by linking critical assets directly in HTML.",
  "document-latency-insight":
    "Avoid redirects, cache generated HTML and enable response compression.",
  "image-delivery-insight":
    "Serve appropriately sized images using srcset and modern formats.",
  "largest-contentful-paint":
    "Make the largest visible image discoverable in HTML and avoid lazy-loading it.",
  "first-contentful-paint": "Reduce server latency and inline critical CSS.",
  "total-blocking-time":
    "Split long JavaScript tasks and defer nonessential scripts.",
  "cumulative-layout-shift":
    "Reserve space for images and embedded content before they load.",
  "speed-index": "Load above-the-fold styles, fonts and images first.",
  "image-alt": 'Write a short description or use alt="" for decorative images.',
  "button-name": "Give each button visible text or a descriptive aria-label.",
  label:
    "Connect a visible label to the input with matching for and id values.",
  "color-contrast": "Increase text contrast to at least 4.5:1 for normal text.",
  "heading-order": "Nest headings in sequence without skipping levels.",
  "html-has-lang": "Set the correct lang attribute on the html element.",
  tabindex: "Use natural DOM order and remove positive tabindex values.",
  "unused-javascript":
    "Split bundles by route and remove unnecessary dependencies.",
  "unused-css-rules": "Remove unused selectors and defer noncritical styles.",
  "render-blocking-resources":
    "Inline critical styles and defer nonessential scripts.",
  "uses-text-compression": "Enable Brotli or gzip for text responses.",
  "uses-long-cache-ttl":
    "Version static files and set a long Cache-Control lifetime.",
};
export function summarize(
  r: NonNullable<Awaited<ReturnType<typeof lighthouse>>>["lhr"],
): Report {
  const a = r.audits;
  if (
    r.runtimeError ||
    r.categories.performance.score == null ||
    r.categories.accessibility.score == null
  )
    throw Error(r.runtimeError?.code || "Incomplete audit");
  const metric = (id: string) => a[id]?.numericValue ?? null;
  const details = a["network-requests"].details as {
    items: Record<string, any>[];
  };
  const rows = details.items;
  const zero = rows[0]?.networkRequestTime ?? rows[0]?.startTime ?? 0;
  const assets: Asset[] = rows.map((x) => {
    let name = "Inline resource";
    try {
      const u = new URL(x.url);
      if (/^https?:$/.test(u.protocol))
        name = u.hostname + u.pathname.slice(0, 180);
    } catch {}
    const start = x.networkRequestTime ?? x.startTime ?? 0;
    return {
      name,
      type: x.resourceType || "Other",
      bytes: x.transferSize || 0,
      start: Math.max(0, start - zero),
      time: Math.max(0, (x.networkEndTime ?? x.endTime ?? start) - start),
    };
  });
  const issues: Finding[] = [];
  for (const key of ["accessibility", "performance"]) {
    for (const { id, weight } of r.categories[key].auditRefs) {
      const audit = a[id];
      if (
        !audit ||
        audit.scoreDisplayMode === "informative" ||
        audit.score == null ||
        audit.score >= 1 ||
        (!weight && key === "performance" && !audit.details)
      )
        continue;
      const access = key === "accessibility";
      const items = (audit.details as { items?: any[] })?.items || [];
      const targets = items
        .slice(0, 5)
        .map(
          (i) =>
            i.node?.selector ||
            assets.find((x) => i.url?.includes(x.name))?.name,
        )
        .filter(Boolean);
      const guide = audit.description.match(/https:\/\/[^)\s]+/)?.[0];
      const advice = audit.description
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .trim();
      issues.push({
        group: access ? "Accessibility" : "Performance",
        title: audit.title,
        why: advice || "This check fell below the Lighthouse target.",
        fix:
          fixes[id] ||
          items[0]?.node?.explanation ||
          (access
            ? "Review the affected markup using the linked accessibility guidance."
            : "Inspect the load trace and reduce work on the critical path."),
        severity: audit.score < 0.5 ? "High" : "Moderate",
        target: targets.join(", ") || audit.displayValue || "",
        guide,
      });
    }
  }
  function suggest(title: string, why: string, fix: string, target: string) {
    issues.push({
      group: "Resources",
      severity: "Heuristic",
      title,
      why,
      fix,
      target,
    });
  }
  for (const x of assets) {
    if (x.time > 2000)
      suggest(
        "Slow request",
        "A request took over two seconds.",
        "Check origin latency, caching and transfer size.",
        x.name,
      );
    if (
      x.bytes >
      ({ Image: 250000, Script: 200000, Stylesheet: 75000 }[x.type] ?? Infinity)
    )
      suggest(
        "Large " + x.type,
        "Large transfers can delay rendering on slow connections.",
        x.type === "Image"
          ? "Resize and compress as WebP or AVIF. Lazy-load below the fold."
          : x.type === "Script"
            ? fixes["unused-javascript"]
            : fixes["unused-css-rules"],
        x.name,
      );
  }
  if (assets.length > 100)
    suggest(
      "Many requests",
      "More than 100 requests can cause contention.",
      "Remove unused third-party scripts and defer noncritical content.",
      String(assets.length),
    );
  return {
    engine: "Lighthouse " + r.lighthouseVersion,
    issues,
    assets,
    metrics: {
      performance: Math.round(r.categories.performance.score * 100),
      accessibility: Math.round(r.categories.accessibility.score * 100),
      fcp: metric("first-contentful-paint"),
      lcp: metric("largest-contentful-paint"),
      cls: metric("cumulative-layout-shift"),
      tbt: metric("total-blocking-time"),
      speed: metric("speed-index"),
      requests: assets.length,
      bytes: assets.reduce((s, x) => s + x.bytes, 0),
    },
  };
}
export async function scan(url: string, stage: (status: string) => void) {
  const gate = await proxy();
  try {
    const chrome = await launch({
      chromePath: process.env.CHROME_PATH,
      chromeFlags: [
        "--headless=new",
        "--disable-quic",
        "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
        "--proxy-server=http://127.0.0.1:" + gate.port,
        "--proxy-bypass-list=<-loopback>",
      ],
    });
    try {
      stage("SCANNING");
      let timer: NodeJS.Timeout | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(Error("Scan deadline exceeded")),
          100000,
        );
      });
      try {
        const result = await Promise.race([
          timeout,
          lighthouse(url, {
            port: chrome.port,
            onlyCategories: ["performance", "accessibility"],
            logLevel: "error",
            maxWaitForLoad: 45000,
          }),
        ]);
        stage("ANALYSING");
        return summarize(result!.lhr);
      } finally {
        clearTimeout(timer);
      }
    } finally {
      await chrome.kill();
    }
  } finally {
    gate.close();
  }
}
