import { app } from "./api";
import { clean, one, run, settings } from "./db";
import { scan } from "./scan";
run(
  "UPDATE jobs SET status='FAILED',error='Scanner restarted' WHERE status NOT IN ('COMPLETED','FAILED','QUEUED')",
);
clean();
setInterval(clean, 3600000);
async function work() {
  try {
    const job = one(
      "SELECT id,url FROM jobs WHERE status='QUEUED' ORDER BY date LIMIT 1",
    );
    if (job && !settings().paused) {
      const stage = (status: string) =>
        run("UPDATE jobs SET status=? WHERE id=?", status, job.id);
      stage("STARTING");
      try {
        const result = await scan(job.url, stage);
        run(
          "UPDATE jobs SET status='COMPLETED',report=? WHERE id=?",
          JSON.stringify(result),
          job.id,
        );
      } catch (e) {
        console.warn(
          "Scan failed",
          job.id,
          e instanceof Error && /^[A-Z_]+$/.test(e.message)
            ? e.message
            : "Audit failure",
        );
        run(
          "UPDATE jobs SET status='FAILED',error='Unable to load or audit this page. Check the URL and try again.' WHERE id=?",
          job.id,
        );
      }
    }
  } finally {
    setTimeout(work, 700);
  }
}
work();
app.listen(Number(process.env.PORT || 3000), "0.0.0.0");
