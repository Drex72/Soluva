/**
 * Pipeline Processor
 *
 * Orchestrates all 5 stages for each incoming raw post message.
 */

import { pgvector } from "@soluva/db";
import type { RawPostMessage, ClusterUpdateMessage } from "@soluva/types";
import { QueueClient, QUEUES } from "@soluva/queue";
import { runExtraction } from "./stages/extraction";
import { runEmbedding } from "./stages/embedding";
import { runClusterMatching } from "./stages/clustering";
import { maybeRegenerateCluster } from "./stages/regeneration";
import { markPostProcessed } from "./stages/mark-processed";

function createProblemId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 10);
  return `pb${timestamp}${random}`;
}

export async function processRawPost(
  message: RawPostMessage,
  queue: QueueClient,
): Promise<void> {
  const { post } = message;
  const postId = post.id || "";

  console.log(`\n[pipeline] ═══ Processing post: ${postId} ═══`);

  // Stage 1: Extract problems
  const extractionResult = await runExtraction(post);

  if (extractionResult.problems.length === 0) {
    console.log(
      `[pipeline] No problems found in post ${postId}, marking as processed`,
    );
    await markPostProcessed(postId);
    return;
  }

  // Process each extracted problem through stages 2-4
  for (const problem of extractionResult.problems) {
    const problemId = createProblemId();

    // Stage 2: Generate embedding
    const embedding = await runEmbedding(problem.rawText);

    // Store problem in PostgreSQL
    await pgvector.insertProblem({
      id: problemId,
      postId,
      source: extractionResult.source,
      sourceCreatedAt: new Date(extractionResult.sourceCreatedAt),
      rawText: problem.rawText,
      embedding,
      industry: problem.industry,
      sentiment: problem.sentiment,
      sourceUrl: post.url,
      commentsCount: post.commentsCount,
      sharesCount: post.sharesCount,
      likesCount: post.likesCount,
      savesCount: post.savesCount,
    });

    console.log(`[pipeline] Stored problem ${problemId} in PostgreSQL`);

    // Stage 3: Cluster matching
    const clusterResult = await runClusterMatching(
      problemId,
      embedding,
      problem.rawText,
    );

    // Stage 4: Regeneration for matched clusters
    const allClusterIds = [
      ...clusterResult.matchedClusterIds,
      ...clusterResult.newClusterIds,
    ];

    for (const clusterId of allClusterIds) {
      await maybeRegenerateCluster(clusterId);

      // Publish cluster update event
      const updateMsg: ClusterUpdateMessage = {
        clusterId,
        problemId,
        action: clusterResult.newClusterIds.includes(clusterId)
          ? "created"
          : "added",
      };
      await queue.publish(QUEUES.CLUSTER_UPDATES, updateMsg);
    }
  }

  // Stage 5: Mark post processed
  await markPostProcessed(postId);

  console.log(
    `[pipeline] ═══ Completed post: ${postId} (${extractionResult.problems.length} problems) ═══\n`,
  );
}
