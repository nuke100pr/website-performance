import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { allowed, normalize } from "../server/network";
import { sample } from "../web/data";
process.env.DB_PATH = ":memory:";
const { app } = await import("../server/api");
const { run } = await import("../server/db");
test("public web URLs only", () => {
  for (const url of [
    "ftp://example.com",
    "https://name@example.com",
    "http://example.com:3000",
    "javascript:alert(1)",
  ])
    assert.throws(() => normalize(url));
  for (const ip of [
    "0.0.0.0",
    "10.0.0.1",
    "127.0.0.1",
    "172.16.1.1",
    "192.168.1.1",
    "169.254.169.254",
    "::1",
    "fc00::1",
    "::ffff:127.0.0.1",
    "100.64.0.1",
  ])
    assert.equal(allowed(ip), false, ip);
  assert.equal(allowed("1.1.1.1"), true);
  assert.equal(normalize("https://EXAMPLE.com/#test"), "https://example.com/");
});
test("session isolation, site ownership, quotas and revocable sharing", async () => {
  const a = request.agent(app).set("X-Checker", "1"),
    b = request.agent(app).set("X-Checker", "1");
  const login = { email: "a@test.dev", password: "some-long-passphrase" };
  await request(app).post("/api/register").send(login).expect(403);
  await a.post("/api/register").send(login).expect(200);
  await b
    .post("/api/register")
    .send({ ...login, email: "b@test.dev" })
    .expect(200);
  await a.post("/api/jobs").send({ url: "http://2130706433" }).expect(400);
  const target = { url: "https://1.1.1.1/private?key=secret" };
  await a.post("/api/sites").send(target).expect(200);
  const site = (await a.get("/api/me")).body.sites[0];
  await b.delete("/api/sites/" + site.id).expect(404);
  await a
    .patch("/api/sites/" + site.id)
    .send({ name: "Work" })
    .expect(204);
  const { id } = (await a.post("/api/jobs").send(target).expect(202)).body;
  const path = "/api/jobs/" + id;
  await b.get(path).expect(404);
  await a
    .post(path + "/share")
    .send({ enabled: true })
    .expect(404);
  run(
    "UPDATE jobs SET report=?,status='COMPLETED' WHERE id=?",
    JSON.stringify(sample.report),
    id,
  );
  await b
    .post(path + "/share")
    .send({ enabled: true })
    .expect(404);
  const share = (
    await a
      .post(path + "/share")
      .send({ enabled: true })
      .expect(200)
  ).body.share;
  const link = "/api/public/" + share;
  const pub = await request(app).get(link).expect(200);
  assert.equal(pub.body.report.metrics.performance, 94);
  assert.doesNotMatch(pub.text, /private|secret|button.menu/);
  await a
    .post(path + "/share")
    .send({ enabled: false })
    .expect(200);
  await b.get(link).expect(404);
  await a.get("/api/admin").expect(403);
  run("UPDATE users SET admin=1 WHERE email=?", login.email);
  await a.post("/api/admin").send({ member: 1, guest: 1, days: 1 }).expect(200);
  await a.post("/api/jobs").send(target).expect(429);
  await a.post("/api/logout").send({}).expect(200);
  await a.get(path).expect(404);
  await a.post("/api/login").send(login).expect(200);
  await a.get(path).expect(200);
});
