import { DatabaseSync, type SQLInputValue } from "node:sqlite";
export const db = new DatabaseSync(process.env.DB_PATH || "checker.sqlite");
db.exec(`
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE,password TEXT,admin INTEGER DEFAULT 0,blocked INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,owner TEXT,expires INTEGER);
CREATE TABLE IF NOT EXISTS sites(id TEXT PRIMARY KEY,owner TEXT REFERENCES users(id),url TEXT,name TEXT,UNIQUE(owner,url));
CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,owner TEXT,url TEXT,date TEXT,status TEXT,report TEXT,error TEXT,share TEXT UNIQUE);
CREATE INDEX IF NOT EXISTS history ON jobs(owner,date);
CREATE INDEX IF NOT EXISTS queue ON jobs(status,date);
CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY,guest INTEGER,member INTEGER,days INTEGER,paused INTEGER);
INSERT OR IGNORE INTO settings VALUES(1,3,30,30,0);
`);
export const run = (q: string, ...p: SQLInputValue[]) =>
  db.prepare(q).run(...p);
export const one = (q: string, ...p: SQLInputValue[]): any =>
  db.prepare(q).get(...p);
export const all = (q: string, ...p: SQLInputValue[]) =>
  db.prepare(q).all(...p);
export const settings = () => one("SELECT * FROM settings");
export function clean() {
  run("DELETE FROM sessions WHERE expires<?", Date.now());
  run(
    "DELETE FROM jobs WHERE date<?",
    new Date(Date.now() - settings().days * 86400000).toISOString(),
  );
}
