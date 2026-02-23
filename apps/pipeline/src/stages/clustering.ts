/**
 * Stage 3: Cluster Matching
 *
 * Matches problems to existing clusters via cosine similarity (pgvector),
 * creates new clusters when unmatched problems are similar enough to form one,
 * and manages centroid updates.
 */

import { prisma, pgvector } from "@soluva/db";
import { generateClusterNameAndDescription } from "@soluva/ai";
import { env } from "@soluva/config";

function createId(): string {
  // Simple cuid-like ID generation
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 10);
  return `cl${timestamp}${random}`;
}

/**
 * Calculate rolling average of two vectors with weights.
 */
function rollingAverageCentroid(
  currentCentroid: number[],
  newEmbedding: number[],
  currentCount: number,
): number[] {
  const newCount = currentCount + 1;
  return currentCentroid.map(
    (val, i) => (val * currentCount + newEmbedding[i]) / newCount,
  );
}

export interface ClusterMatchResult {
  matchedClusterIds: string[];
  newClusterIds: string[];
}

export async function runClusterMatching(
  problemId: string,
  embedding: number[],
  rawText: string,
): Promise<ClusterMatchResult> {
  const threshold = env.CLUSTER_SIMILARITY_THRESHOLD();
  const matchedClusterIds: string[] = [];
  const newClusterIds: string[] = [];

  console.log(`[pipeline:cluster] Matching problem ${problemId}...`);

  // 1. Find existing clusters above similarity threshold
  const similarClusters = await pgvector.findSimilarClusters(
    embedding,
    threshold,
    10,
  );

  if (similarClusters.length > 0) {
    console.log(
      `[pipeline:cluster] Found ${similarClusters.length} matching cluster(s)`,
    );

    for (const cluster of similarClusters) {
      // Add problem to cluster
      await prisma.clusterProblem.create({
        data: {
          clusterId: cluster.id,
          problemId: problemId,
        },
      });

      // Update centroid
      const currentCentroid = await pgvector.getClusterCentroid(cluster.id);
      if (currentCentroid) {
        const clusterData = await prisma.cluster.findUnique({
          where: { id: cluster.id },
          select: { problemCount: true },
        });
        const currentCount = clusterData?.problemCount || 1;
        const newCentroid = rollingAverageCentroid(
          currentCentroid,
          embedding,
          currentCount,
        );
        await pgvector.updateClusterCentroid(
          cluster.id,
          newCentroid,
          currentCount + 1,
        );
      }

      matchedClusterIds.push(cluster.id);
    }
  }

  // 2. If no cluster match, look for similar unmatched problems
  if (similarClusters.length === 0) {
    const similarProblems = await pgvector.findSimilarUnmatchedProblems(
      embedding,
      threshold,
      problemId,
      5,
    );

    if (similarProblems.length > 0) {
      console.log(
        `[pipeline:cluster] Found ${similarProblems.length} similar unmatched problem(s), creating new cluster`,
      );

      // Create a new cluster from this problem + the most similar unmatched one
      const partner = similarProblems[0];

      // Generate initial name and description
      const { name, description } = await generateClusterNameAndDescription([
        rawText,
        partner.rawText,
      ]);

      // Calculate centroid as average of both embeddings
      const partnerEmbedding = await pgvector.getProblemEmbedding(partner.id);
      if (!partnerEmbedding) {
        console.warn(
          `[pipeline:cluster] Could not get embedding for partner problem ${partner.id}`,
        );
        return { matchedClusterIds, newClusterIds };
      }

      const centroid = embedding.map(
        (val, i) => (val + partnerEmbedding[i]) / 2,
      );

      const clusterId = createId();
      await pgvector.insertCluster({
        id: clusterId,
        name,
        description,
        centroidEmbedding: centroid,
        problemCount: 2,
        topIndustries: [],
        lastRegeneratedAt: new Date(),
      });

      // Add both problems to the cluster
      await prisma.clusterProblem.createMany({
        data: [
          { clusterId, problemId },
          { clusterId, problemId: partner.id },
        ],
        skipDuplicates: true,
      });

      newClusterIds.push(clusterId);
      console.log(
        `[pipeline:cluster] Created new cluster "${name}" (${clusterId})`,
      );
    } else {
      console.log(
        `[pipeline:cluster] No matches found — problem ${problemId} remains unmatched`,
      );
    }
  }

  return { matchedClusterIds, newClusterIds };
}
