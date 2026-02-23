import cron from "node-cron";
import { connectMongo, PostModel } from "@soluva/db";
import { QueueClient, QUEUES } from "@soluva/queue";
import type { RawPostMessage, SoluvaPost } from "@soluva/types";
import { fetchQuoraPosts } from "./fetcher";

async function processFetchedPosts(
  posts: SoluvaPost[],
  queue: QueueClient,
): Promise<{ stored: number; skipped: number; published: number }> {
  let stored = 0;
  let skipped = 0;
  let published = 0;

  for (const post of posts) {
    const existing = await PostModel.findOne({ url: post.url }).lean();
    if (existing) {
      skipped++;
      continue;
    }

    const doc = new PostModel(post);
    await doc.save();
    stored++;

    const message: RawPostMessage = {
      post: { ...post, id: doc._id.toString() },
      retryCount: 0,
    };
    await queue.publish(QUEUES.RAW_POSTS, message);
    published++;
  }

  return { stored, skipped, published };
}

async function runFetchCycle(queue: QueueClient): Promise<void> {
  const topics = ["startups", "entrepreneurship", "technology"];
  console.log(`[quora] Starting fetch cycle for topics: ${topics.join(", ")}`);

  const posts = await fetchQuoraPosts(topics);
  console.log(`[quora] Fetched ${posts.length} total posts`);

  if (posts.length > 0) {
    const { stored, skipped, published } = await processFetchedPosts(
      posts,
      queue,
    );
    console.log(
      `[quora] Cycle complete — stored: ${stored}, skipped: ${skipped}, published: ${published}`,
    );
  }
}

async function main(): Promise<void> {
  console.log("[quora] Source service starting (SCAFFOLD)...");

  await connectMongo();

  const queue = new QueueClient();
  await queue.connect();

  await runFetchCycle(queue);

  // Schedule: every 2 hours
  cron.schedule("0 */2 * * *", async () => {
    try {
      await runFetchCycle(queue);
    } catch (err: any) {
      console.error("[quora] Cron cycle error:", err.message);
    }
  });

  console.log("[quora] Service running — scheduled every 2 hours");

  const shutdown = async () => {
    console.log("[quora] Shutting down...");
    await queue.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[quora] Fatal error:", err);
  process.exit(1);
});
