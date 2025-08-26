import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import {
  randomUUID,
  randomBytes,
  scrypt,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { promisify } from "node:util";
import { all, one, run, settings } from "./db";
import { normalize, resolvePublic } from "./network";
import type { Report } from "../shared";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const secret = () => randomBytes(32).toString("hex");
const derive = async (p: string, s: string) =>
  (await promisify(scrypt)(p, s, 64)) as Buffer;
export const app = express();
if (process.env.PROXY_HOPS) {
  const hops = Number(process.env.PROXY_HOPS);
  if (!Number.isInteger(hops) || hops < 1) throw Error("Invalid PROXY_HOPS");
  app.set("trust proxy", hops);
}
app.use(helmet(), express.json({ limit: "8kb" }));
const api = express.Router();
app.use("/api", api);
api.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "GET" && req.get("X-Checker") !== "1")
    return res.sendStatus(403);
  const token = hash(
    req.headers.cookie?.match(/(?:^|; )sid=([a-f0-9]{64})/)?.[1] || "",
  );
  const session = one(
    "SELECT owner,email,admin,blocked FROM sessions LEFT JOIN users ON users.id=owner WHERE token=? AND expires>?",
    token,
    Date.now(),
  );
  if (session?.blocked)
    return res.status(403).json({ error: "Account suspended" });
  res.locals = { ...session, token };
  next();
});
function login(res: express.Response, owner: string) {
  const sid = secret();
  run("DELETE FROM sessions WHERE token=?", res.locals.token);
  run(
    "INSERT INTO sessions VALUES(?,?,?)",
    hash(sid),
    owner,
    Date.now() + 604800000,
  );
  res.cookie("sid", sid, {
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    maxAge: 604800000,
  });
}
api.get("/me", (req, res) => {
  const { owner, email, admin } = res.locals;
  res.json({
    email,
    admin,
    sites: owner
      ? all("SELECT id,name,url FROM sites WHERE owner=? ORDER BY name", owner)
      : [],
    jobs: owner
      ? all(
          "SELECT id,date,url,status,json_extract(report,'$.metrics.performance') score FROM jobs WHERE owner=? ORDER BY date DESC",
          owner,
        )
      : [],
  });
});
api.post("/logout", (req, res) => {
  run("DELETE FROM sessions WHERE token=?", res.locals.token);
  res.clearCookie("sid").json({});
});
api.post(
  ["/login", "/register"],
  rateLimit({ limit: 12, windowMs: 900000 }),
  async (req, res) => {
    const email = String(req.body.email).trim().toLowerCase(),
      p = req.body.password;
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof p !== "string" ||
      p.length < 10 ||
      p.length > 200
    )
      return res
        .status(400)
        .json({ error: "Use a valid email and 10–200 character password." });
    const user = one("SELECT * FROM users WHERE email=?", email);
    const id = user?.id || randomUUID(),
      key = await derive(p, id);
    if (req.path === "/register") {
      if (
        !run(
          "INSERT OR IGNORE INTO users(id,email,password) VALUES(?,?,?)",
          id,
          email,
          key.toString("hex"),
        ).changes
      )
        return res.status(409).json({ error: "Email already registered" });
    } else if (
      !user ||
      user.blocked ||
      !timingSafeEqual(key, Buffer.from(user.password, "hex"))
    )
      return res.status(401).json({ error: "Unable to sign in" });
    login(res, id);
    res.json({});
  },
);
api.post(
  ["/sites", "/jobs"],
  rateLimit({ limit: 50, windowMs: 3600000 }),
  async (req, res) => {
    const member = !!res.locals.email,
      owner = res.locals.owner || randomUUID();
    let url: string;
    try {
      url = normalize(req.body.url);
      await resolvePublic(new URL(url).hostname);
    } catch {
      return res.status(400).json({
        error:
          "Enter a reachable public HTTP or HTTPS address on a standard port.",
      });
    }
    if (req.path === "/sites") {
      if (!member) return res.sendStatus(401);
      run(
        "INSERT OR IGNORE INTO sites VALUES(?,?,?,?)",
        randomUUID(),
        owner,
        url,
        new URL(url).hostname,
      );
      return res.json({});
    }
    const config = settings();
    if (
      config.paused ||
      one("SELECT count(*) n FROM jobs WHERE status='QUEUED'").n >= 25
    )
      return res
        .status(503)
        .json({ error: "Queue unavailable. Try again later." });
    if (
      one(
        "SELECT count(*) n FROM jobs WHERE owner=? AND date>?",
        owner,
        new Date(Date.now() - 86400000).toISOString(),
      ).n >= (member ? config.member : config.guest)
    )
      return res.status(429).json({ error: "Daily scan limit reached" });
    if (!res.locals.owner) login(res, owner);
    const id = randomUUID();
    run(
      "INSERT INTO jobs(id,owner,date,url,status) VALUES(?,?,?,?,'QUEUED')",
      id,
      owner,
      new Date().toISOString(),
      url,
    );
    res.status(202).json({ id });
  },
);
api.patch("/sites/:id", (req, res) => {
  const name = String(req.body.name || "")
    .trim()
    .slice(0, 80);
  if (!name) return res.sendStatus(400);
  res.sendStatus(
    run(
      "UPDATE sites SET name=? WHERE id=? AND owner=?",
      name,
      req.params.id,
      res.locals.owner || "",
    ).changes
      ? 204
      : 404,
  );
});
api.delete("/sites/:id", (req, res) => {
  res.sendStatus(
    run(
      "DELETE FROM sites WHERE id=? AND owner=?",
      req.params.id,
      res.locals.owner || "",
    ).changes
      ? 204
      : 404,
  );
});
api.get("/jobs/:id", (req, res) => {
  const row = one(
    "SELECT id,url,status,date,share,error,report FROM jobs WHERE id=? AND owner=?",
    req.params.id,
    res.locals.owner || "",
  );
  if (!row) return res.sendStatus(404);
  res.json({ ...row, report: JSON.parse(row.report) });
});
api.post("/jobs/:id/share", (req, res) => {
  const share = req.body.enabled === true ? secret() : null;
  if (
    !res.locals.email ||
    !run(
      "UPDATE jobs SET share=? WHERE id=? AND owner=? AND status='COMPLETED'",
      share,
      req.params.id,
      res.locals.owner || "",
    ).changes
  )
    return res.sendStatus(404);
  res.json({ share });
});
api.get("/public/:token", (req, res) => {
  const row = one(
    "SELECT url,status,date,report FROM jobs WHERE share=?",
    req.params.token,
  );
  if (!row) return res.sendStatus(404);
  const report: Report = JSON.parse(row.report);
  report.assets.forEach((x, i) => (x.name = x.type + " " + (i + 1)));
  report.issues.forEach((x) => {
    x.target = "";
    if (x.group === "Accessibility")
      x.fix =
        "Review the affected elements against the accessibility guidance.";
  });
  res.json({ ...row, url: new URL(row.url).origin, report });
});
api.use("/admin", (req, res, next) =>
  res.locals.admin ? next() : res.sendStatus(403),
);
api.get("/admin", (req, res) =>
  res.json({
    settings: settings(),
    users: all("SELECT id,email,blocked,admin FROM users"),
    usage: all("SELECT status,count(*) n FROM jobs GROUP BY status"),
    failed: all(
      "SELECT id,date,error FROM jobs WHERE status='FAILED' ORDER BY date DESC LIMIT 50",
    ),
  }),
);
api.post("/admin", (req, res) => {
  const { id, blocked, guest, member, days, paused } = req.body;
  if (id)
    run(
      "UPDATE users SET blocked=? WHERE id=? AND admin=0",
      Number(!!blocked),
      id,
    );
  else if (
    [guest, member, days].every(
      (n) => Number.isInteger(n) && n >= 1 && n <= 3650,
    )
  )
    run(
      "UPDATE settings SET guest=?,member=?,days=?,paused=?",
      guest,
      member,
      days,
      Number(!!paused),
    );
  else return res.sendStatus(400);
  res.json({});
});
api.use((req, res) => res.sendStatus(404));
app.use(express.static("dist"));
app.use(((err, req, res, next) => {
  res.status(400).json({ error: "Could not process request" });
}) as express.ErrorRequestHandler);
