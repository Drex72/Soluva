import cron from "node-cron";
import { env } from "@soluva/config";
import { connectMongo, PostModel } from "@soluva/db";
import { QueueClient, QUEUES } from "@soluva/queue";
import type { RawPostMessage, SoluvaPost } from "@soluva/types";
import { fetchAllSubreddits, type FetcherConfig, type RunStats } from "./fetcher";

// ─── Environment helpers ─────────────────────────────────────

function getEnvStr(key: string, fallback: string): string {
  return process.env[key]?.trim() || fallback;
}

function getEnvInt(key: string, fallback: number): number {
  const v = process.env[key];
  return v ? parseInt(v, 10) : fallback;
}

// ─── Config from env vars ────────────────────────────────────

const REDDIT_CLIENT_ID = getEnvStr("REDDIT_CLIENT_ID", "");
const REDDIT_CLIENT_SECRET = getEnvStr("REDDIT_CLIENT_SECRET", "");
const REDDIT_USER_AGENT = getEnvStr(
  "REDDIT_USER_AGENT",
  "Soluva/1.0 (Data Aggregator) Node.js",
);
const REDDIT_CRON_INTERVAL = getEnvStr("REDDIT_CRON_INTERVAL", "0 * * * *"); // default: every hour
const REDDIT_MAX_PAGES_PER_SUB = getEnvInt("REDDIT_MAX_PAGES_PER_SUB", 5);
const REDDIT_CONCURRENCY = getEnvInt("REDDIT_CONCURRENCY", 5);

// ─── MongoDB dedup + queue publish ───────────────────────────

async function processFetchedPosts(
  posts: SoluvaPost[],
  queue: QueueClient,
): Promise<{ stored: number; skipped: number; published: number }> {
  let stored = 0;
  let skipped = 0;
  let published = 0;

  for (const post of posts) {
    // Deduplication: check if URL already exists in MongoDB
    const existing = await PostModel.findOne({ url: post.url }).lean();
    if (existing) {
      skipped++;
      continue;
    }

    // Store in MongoDB
    const doc = new PostModel(post);
    await doc.save();
    stored++;

    // Publish to queue
    const message: RawPostMessage = {
      post: {
        ...post,
        id: doc._id.toString(),
      },
      retryCount: 0,
    };
    await queue.publish(QUEUES.RAW_POSTS, message);
    published++;
  }

  return { stored, skipped, published };
}

// ─── Run summary logger ─────────────────────────────────────

function logRunSummary(
  stats: RunStats,
  publishResult: { stored: number; skipped: number; published: number },
): void {
  console.log("\n╔══════════════════════════════════════════════╗");
  console.log("║        Reddit Fetch Cycle Complete            ║");
  console.log("╚══════════════════════════════════════════════╝");
  console.log(`  Duration:          ${(stats.durationMs / 1000).toFixed(1)}s`);
  console.log(`  Total fetched:     ${stats.totalFetched}`);
  console.log(`  Unique (in-run):   ${stats.totalUnique}`);
  console.log(`  Stored to Mongo:   ${publishResult.stored}`);
  console.log(`  Skipped (dupes):   ${publishResult.skipped}`);
  console.log(`  Published to MQ:   ${publishResult.published}`);
  console.log(`  Scraping fallback: ${stats.usedScraping ? "YES" : "no"}`);
  if (stats.failedSubreddits.length > 0) {
    console.log(
      `  Failed subreddits: ${stats.failedSubreddits.join(", ")}`,
    );
  }
  console.log("");
}

// ─── Fetch cycle ─────────────────────────────────────────────

async function runFetchCycle(queue: QueueClient): Promise<void> {
  const subreddits = env.REDDIT_SUBREDDITS();
  console.log(
    `\n[reddit] Starting fetch cycle — ${subreddits.length} subreddits, ` +
      `concurrency=${REDDIT_CONCURRENCY}, maxPages=${REDDIT_MAX_PAGES_PER_SUB}`,
  );

  const config: FetcherConfig = {
    clientId: REDDIT_CLIENT_ID,
    clientSecret: REDDIT_CLIENT_SECRET,
    userAgent: REDDIT_USER_AGENT,
    maxPagesPerSub: REDDIT_MAX_PAGES_PER_SUB,
    concurrency: REDDIT_CONCURRENCY,
  };

  const { posts, stats } = await fetchAllSubreddits(subreddits, config);
  console.log(
    `[reddit] Fetched ${stats.totalUnique} unique posts in ${(stats.durationMs / 1000).toFixed(1)}s`,
  );

  const publishResult = await processFetchedPosts(posts, queue);
  logRunSummary(stats, publishResult);
}

// ─── Main ────────────────────────────────────────────────────

async function main(): Promise<void> {
  console.log("[reddit] Source service starting...");
  console.log(`[reddit] Cron schedule: ${REDDIT_CRON_INTERVAL}`);

  if (!REDDIT_CLIENT_ID || !REDDIT_CLIENT_SECRET) {
    console.warn(
      "[reddit] WARNING: REDDIT_CLIENT_ID or REDDIT_CLIENT_SECRET not set. " +
        "The service will use unauthenticated scraping only (much lower rate limits).",
    );
  }

  // Connect to MongoDB
  await connectMongo();

  // Connect to RabbitMQ
  const queue = new QueueClient();
  await queue.connect();

  // Run immediately on startup
  await runFetchCycle(queue);

  // Schedule subsequent runs
  cron.schedule(REDDIT_CRON_INTERVAL, async () => {
    try {
      await runFetchCycle(queue);
    } catch (err: any) {
      console.error("[reddit] Cron cycle error:", err.message);
    }
  });

  console.log("[reddit] Service running — scheduled with cron");

  // Graceful shutdown
  const shutdown = async () => {
    console.log("[reddit] Shutting down...");
    await queue.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[reddit] Fatal error:", err);
  process.exit(1);
});
