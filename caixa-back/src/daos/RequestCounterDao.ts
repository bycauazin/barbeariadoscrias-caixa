import { prisma } from "../database/prisma.ts";

/** Per-minute request counters for the API-wide rate limit. */
class RequestCounterDao {
  /** Adds one request to the bucket's window and returns the new total (one query, safe under concurrency). */
  async increment(bucket: string, windowStart: Date): Promise<number> {
    const rows = await prisma.$queryRaw<{ count: number }[]>`
      INSERT INTO request_counters (bucket, window_start, count) VALUES (${bucket}, ${windowStart}, 1)
      ON CONFLICT (bucket, window_start) DO UPDATE SET count = request_counters.count + 1
      RETURNING count`;
    const row = rows[0];
    if (!row) throw new Error("Request counter returned no row.");
    return row.count;
  }

  deleteOlderThan(date: Date) {
    return prisma.requestCounter.deleteMany({ where: { windowStart: { lt: date } } });
  }
}

export default new RequestCounterDao();
