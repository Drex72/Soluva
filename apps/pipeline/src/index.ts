import { env } from "@soluva/config";
import { connectMongo, pgvector as pgvectorHelpers } from "@soluva/db";
import { QueueClient, QUEUES } from "@soluva/queue";
import type { RawPostMessage } from "@soluva/types";
import { processRawPost } from "./processor";

async function main(): Promise<void> {
  console.log("[pipeline] Starting AI pipeline service...");

  // Connect to MongoDB
  await connectMongo();

  // Ensure pgvector extension and indexes
  try {
    await pgvectorHelpers.ensureExtensionAndIndexes();
    console.log("[pipeline] pgvector extension and indexes verified");
  } catch (err: any) {
    console.warn(
      "[pipeline] Could not ensure pgvector indexes (may need manual setup):",
      err.message,
    );
  }

  // Connect to RabbitMQ
  const queue = new QueueClient();
  await queue.connect();

  const concurrency = env.PIPELINE_CONCURRENCY();
  console.log(`[pipeline] Consuming with concurrency: ${concurrency}`);

  // Consume raw posts
  await queue.consume<RawPostMessage>(
    QUEUES.RAW_POSTS,
    async (message) => {
      try {
        await processRawPost(message, queue);
      } catch (err: any) {
        console.error(
          `[pipeline] Error processing post ${message.post.id}:`,
          err.message,
        );
        throw err; // Let the queue handler deal with retries
      }
    },
    concurrency,
  );

  console.log("[pipeline] Pipeline service running, waiting for messages...");

  // Graceful shutdown
  const shutdown = async () => {
    console.log("[pipeline] Shutting down...");
    await queue.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[pipeline] Fatal error:", err);
  process.exit(1);
});
