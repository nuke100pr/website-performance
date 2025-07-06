export type Finding = {
  group: "Accessibility" | "Performance" | "Resources";
  title: string;
  why: string;
  fix: string;
  target: string;
  severity: string;
  guide?: string;
};
export type Asset = {
  name: string;
  type: string;
  bytes: number;
  start: number;
  time: number;
};
export type Metrics = {
  performance: number;
  accessibility: number;
  fcp: number | null;
  lcp: number | null;
  cls: number | null;
  tbt: number | null;
  speed: number | null;
  bytes: number;
  requests: number;
};
export type Report = {
  metrics: Metrics;
  assets: Asset[];
  issues: Finding[];
  engine: string;
};
export type Job = {
  score?: number;
  id: string;
  url: string;
  date: string;
  status:
    "QUEUED" | "STARTING" | "SCANNING" | "ANALYSING" | "FAILED" | "COMPLETED";
  report?: Report;
  error?: string;
  share?: string;
};
export type Site = { id: string; url: string; name: string };
export type Account = {
  email?: string;
  admin?: number;
  sites: Site[];
  jobs: Job[];
};
