/**
 * Stage 5: Mark Post Processed
 *
 * Updates the MongoDB post document to mark it as processed.
 */

import { PostModel } from "@soluva/db";

export async function markPostProcessed(postId: string): Promise<void> {
  await PostModel.updateOne(
    { _id: postId },
    {
      $set: {
        processed: true,
        processedAt: new Date(),
      },
    },
  );
  console.log(`[pipeline:mark] Post ${postId} marked as processed`);
}
