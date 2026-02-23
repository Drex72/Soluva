/**
 * Stage 4: Cluster Naming & Regeneration
 *
 * When a cluster's problemCount crosses a threshold multiple (every N problems),
 * regenerate the cluster's name and description using representative samples.
 */

import { prisma } from "@soluva/db";
import { generateClusterNameAndDescription } from "@soluva/ai";
import { env } from "@soluva/config";

export async function maybeRegenerateCluster(
  clusterId: string,
): Promise<boolean> {
  const regenThreshold = env.CLUSTER_REGEN_THRESHOLD();

  const cluster = await prisma.cluster.findUnique({
    where: { id: clusterId },
    select: { problemCount: true, lastRegeneratedAt: true },
  });

  if (!cluster) return false;

  // Check if we've crossed a threshold multiple
  // Regenerate at 50, 100, 150, etc.
  const lastRegenCount = Math.floor(
    (cluster.problemCount - 1) / regenThreshold,
  );
  const currentRegenCount = Math.floor(cluster.problemCount / regenThreshold);

  if (currentRegenCount <= lastRegenCount && cluster.problemCount > 2) {
    return false;
  }

  // Also regenerate for very small new clusters (count = 2, which is creation)
  if (cluster.problemCount > 2 && currentRegenCount <= lastRegenCount) {
    return false;
  }

  console.log(
    `[pipeline:regen] Regenerating cluster ${clusterId} (${cluster.problemCount} problems)`,
  );

  // Fetch up to 20 representative problems: mix of highest score (via recency) and most recent
  const representativeProblems: any[] = await prisma.$queryRawUnsafe(
    `SELECT p.id, p."rawText", p.industry, p."createdAt"
     FROM "Problem" p
     INNER JOIN "ClusterProblem" cp ON cp."problemId" = p.id
     WHERE cp."clusterId" = $1
     ORDER BY p."createdAt" DESC
     LIMIT 20`,
    clusterId,
  );

  if (representativeProblems.length === 0) return false;

  const texts = representativeProblems.map((p: any) => p.rawText);
  const { name, description } = await generateClusterNameAndDescription(texts);

  // Update top industries: top 5 most frequent
  const topIndustries: any[] = await prisma.$queryRawUnsafe(
    `SELECT p.industry, COUNT(*) as cnt
     FROM "Problem" p
     INNER JOIN "ClusterProblem" cp ON cp."problemId" = p.id
     WHERE cp."clusterId" = $1
     GROUP BY p.industry
     ORDER BY cnt DESC
     LIMIT 5`,
    clusterId,
  );

  const industries = topIndustries.map((r: any) => r.industry);

  await prisma.cluster.update({
    where: { id: clusterId },
    data: {
      name,
      description,
      topIndustries: industries,
      lastRegeneratedAt: new Date(),
    },
  });

  console.log(
    `[pipeline:regen] Cluster ${clusterId} renamed to "${name}" with ${industries.length} industries`,
  );

  return true;
}
