import { FastifyInstance } from "fastify";
import { prisma, pgvector } from "@soluva/db";
import { generateEmbedding } from "@soluva/ai";
import type {
  FeedResponse,
  FeedCluster,
  ClusterDetailResponse,
  SearchResponse,
  IndustryResponse,
  PaginatedProblemsResponse,
  ChartResponse,
} from "@soluva/types";

export async function registerRoutes(app: FastifyInstance): Promise<void> {
  /**
   * GET /feed
   * Returns paginated list of clusters.
   * Query params: sort (trending|recent), page, limit
   */
  app.get<{
    Querystring: {
      sort?: string;
      page?: string;
      limit?: string;
      industry?: string;
    };
  }>("/feed", async (request, reply) => {
    const sort = request.query.sort || "trending";
    const page = Math.max(1, parseInt(request.query.page || "1", 10));
    const limit = Math.min(
      100,
      Math.max(1, parseInt(request.query.limit || "20", 10)),
    );
    const industry = request.query.industry;
    const offset = (page - 1) * limit;

    let clusters: any[];
    let total: number;

    if (industry) {
      // Filter by industry — clusters that have this industry in topIndustries
      if (sort === "recent") {
        clusters = await prisma.$queryRawUnsafe(
          `SELECT id, name, description, "problemCount", "topIndustries",
                  "createdAt", "updatedAt"
           FROM "Cluster"
           WHERE $1 = ANY("topIndustries")
           ORDER BY "updatedAt" DESC
           LIMIT $2 OFFSET $3`,
          industry,
          limit,
          offset,
        );
        const countResult: any[] = await prisma.$queryRawUnsafe(
          `SELECT COUNT(*)::int as count FROM "Cluster" WHERE $1 = ANY("topIndustries")`,
          industry,
        );
        total = countResult[0]?.count || 0;
      } else {
        // Trending: problemCount DESC with recency weighting
        clusters = await prisma.$queryRawUnsafe(
          `SELECT c.id, c.name, c.description, c."problemCount", c."topIndustries",
                  c."createdAt", c."updatedAt",
                  (c."problemCount" + COALESCE(recent.cnt, 0) * 2) as trend_score
           FROM "Cluster" c
           LEFT JOIN (
             SELECT cp."clusterId", COUNT(*)::int as cnt
             FROM "ClusterProblem" cp
             WHERE cp."addedAt" > NOW() - INTERVAL '7 days'
             GROUP BY cp."clusterId"
           ) recent ON recent."clusterId" = c.id
           WHERE $1 = ANY(c."topIndustries")
           ORDER BY trend_score DESC, c."updatedAt" DESC
           LIMIT $2 OFFSET $3`,
          industry,
          limit,
          offset,
        );
        const countResult: any[] = await prisma.$queryRawUnsafe(
          `SELECT COUNT(*)::int as count FROM "Cluster" WHERE $1 = ANY("topIndustries")`,
          industry,
        );
        total = countResult[0]?.count || 0;
      }
    } else {
      if (sort === "recent") {
        clusters = await prisma.$queryRawUnsafe(
          `SELECT id, name, description, "problemCount", "topIndustries",
                  "createdAt", "updatedAt"
           FROM "Cluster"
           ORDER BY "updatedAt" DESC
           LIMIT $1 OFFSET $2`,
          limit,
          offset,
        );
        const countResult: any[] = await prisma.$queryRawUnsafe(
          `SELECT COUNT(*)::int as count FROM "Cluster"`,
        );
        total = countResult[0]?.count || 0;
      } else {
        // Trending: problemCount with recency boost
        clusters = await prisma.$queryRawUnsafe(
          `SELECT c.id, c.name, c.description, c."problemCount", c."topIndustries",
                  c."createdAt", c."updatedAt",
                  (c."problemCount" + COALESCE(recent.cnt, 0) * 2) as trend_score
           FROM "Cluster" c
           LEFT JOIN (
             SELECT cp."clusterId", COUNT(*)::int as cnt
             FROM "ClusterProblem" cp
             WHERE cp."addedAt" > NOW() - INTERVAL '7 days'
             GROUP BY cp."clusterId"
           ) recent ON recent."clusterId" = c.id
           ORDER BY trend_score DESC, c."updatedAt" DESC
           LIMIT $1 OFFSET $2`,
          limit,
          offset,
        );
        const countResult: any[] = await prisma.$queryRawUnsafe(
          `SELECT COUNT(*)::int as count FROM "Cluster"`,
        );
        total = countResult[0]?.count || 0;
      }
    }

    const response: FeedResponse = {
      clusters: clusters.map(formatCluster),
      page,
      limit,
      total,
    };

    return reply.send(response);
  });

  /**
   * GET /feed/search
   * Combined full-text + semantic search on clusters.
   */
  app.get<{
    Querystring: { q?: string };
  }>("/feed/search", async (request, reply) => {
    const q = request.query.q?.trim();
    if (!q) {
      return reply
        .status(400)
        .send({ error: "Query parameter 'q' is required" });
    }

    // Run full-text search and semantic search in parallel
    const [textResults, embedding] = await Promise.all([
      pgvector.searchClustersByText(q, 20),
      generateEmbedding(q),
    ]);

    const semanticResults = await pgvector.searchClustersBySimilarity(
      embedding,
      20,
    );

    // Combine and deduplicate, prioritizing text matches
    const seenIds = new Set<string>();
    const rankedIds: string[] = [];

    // Text results first (higher priority)
    for (const r of textResults) {
      if (!seenIds.has(r.id)) {
        seenIds.add(r.id);
        rankedIds.push(r.id);
      }
    }

    // Then semantic results
    for (const r of semanticResults) {
      if (!seenIds.has(r.id)) {
        seenIds.add(r.id);
        rankedIds.push(r.id);
      }
    }

    if (rankedIds.length === 0) {
      return reply.send({ clusters: [] } as SearchResponse);
    }

    // Fetch cluster details in order
    const clusters = await prisma.cluster.findMany({
      where: { id: { in: rankedIds } },
    });

    // Maintain ranking order
    const clusterMap = new Map(clusters.map((c: any) => [c.id, c]));
    const orderedClusters = rankedIds
      .map((id) => clusterMap.get(id))
      .filter(Boolean) as any[];

    const response: SearchResponse = {
      clusters: orderedClusters.map(formatCluster),
    };

    return reply.send(response);
  });

  /**
   * GET /clusters/:id
   * Returns full cluster detail with top 20 problems, competitors, and metrics.
   */
  app.get<{
    Params: { id: string };
  }>("/clusters/:id", async (request, reply) => {
    const { id } = request.params;

    const cluster = await prisma.cluster.findUnique({
      where: { id },
    });

    if (!cluster) {
      return reply.status(404).send({ error: "Cluster not found" });
    }

    // Fetch top 20 most recent problems, competitors, and metrics in parallel
    const [problemsResult, competitors, metrics] = await Promise.all([
      pgvector.getClusterProblems(id, 1, 20),
      pgvector.getClusterCompetitors(id),
      pgvector.getClusterMetrics(id),
    ]);

    const response: ClusterDetailResponse = {
      id: cluster.id,
      name: cluster.name,
      description: cluster.description,
      problemCount: cluster.problemCount,
      topIndustries: cluster.topIndustries,
      lastRegeneratedAt: cluster.lastRegeneratedAt.toISOString(),
      createdAt: cluster.createdAt.toISOString(),
      updatedAt: cluster.updatedAt.toISOString(),
      problems: problemsResult.problems.map(formatProblem),
      competitors: competitors.map((c) => ({
        id: c.id,
        name: c.name,
        url: c.url,
        description: c.description,
        logoUrl: c.logoUrl || undefined,
        source: c.source,
        discoveredAt:
          c.discoveredAt instanceof Date
            ? c.discoveredAt.toISOString()
            : new Date(c.discoveredAt).toISOString(),
      })),
      metrics,
    };

    return reply.send(response);
  });

  /**
   * GET /clusters/:id/problems
   * Returns paginated problems for a cluster with optional search.
   */
  app.get<{
    Params: { id: string };
    Querystring: { page?: string; limit?: string; q?: string };
  }>("/clusters/:id/problems", async (request, reply) => {
    const { id } = request.params;
    const page = Math.max(1, parseInt(request.query.page || "1", 10));
    const limit = Math.min(
      100,
      Math.max(1, parseInt(request.query.limit || "20", 10)),
    );
    const search = request.query.q?.trim() || undefined;

    // Verify cluster exists
    const cluster = await prisma.cluster.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!cluster) {
      return reply.status(404).send({ error: "Cluster not found" });
    }

    const result = await pgvector.getClusterProblems(id, page, limit, search);

    const response: PaginatedProblemsResponse = {
      problems: result.problems.map(formatProblem),
      page,
      limit,
      total: result.total,
    };

    return reply.send(response);
  });

  /**
   * GET /clusters/:id/chart
   * Returns chart data for a cluster: volume over time, sentiment, source breakdown.
   */
  app.get<{
    Params: { id: string };
    Querystring: { days?: string };
  }>("/clusters/:id/chart", async (request, reply) => {
    const { id } = request.params;
    const days = Math.min(
      365,
      Math.max(7, parseInt(request.query.days || "30", 10)),
    );

    // Verify cluster exists
    const cluster = await prisma.cluster.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!cluster) {
      return reply.status(404).send({ error: "Cluster not found" });
    }

    const chartData = await pgvector.getClusterChartData(id, days);

    const response: ChartResponse = chartData;

    return reply.send(response);
  });

  /**
   * GET /industries
   * Returns all unique industries from problems.
   */
  app.get("/industries", async (_request, reply) => {
    const results: any[] = await prisma.$queryRawUnsafe(
      `SELECT DISTINCT industry FROM "Problem" ORDER BY industry`,
    );

    const response: IndustryResponse = {
      industries: results.map((r) => r.industry),
    };

    return reply.send(response);
  });

  /**
   * GET /health
   * Health check endpoint.
   */
  app.get("/health", async (_request, reply) => {
    return reply.send({ status: "ok", timestamp: new Date().toISOString() });
  });
}

function formatCluster(cluster: any): FeedCluster {
  return {
    id: cluster.id,
    name: cluster.name,
    description: cluster.description,
    problemCount: cluster.problemCount,
    topIndustries: cluster.topIndustries,
    createdAt:
      cluster.createdAt instanceof Date
        ? cluster.createdAt.toISOString()
        : new Date(cluster.createdAt).toISOString(),
    updatedAt:
      cluster.updatedAt instanceof Date
        ? cluster.updatedAt.toISOString()
        : new Date(cluster.updatedAt).toISOString(),
  };
}

function formatProblem(p: any) {
  return {
    id: p.id,
    rawText: p.rawText,
    source: p.source,
    sourceCreatedAt: p.sourceCreatedAt?.toISOString
      ? p.sourceCreatedAt.toISOString()
      : new Date(p.sourceCreatedAt).toISOString(),
    sentiment: p.sentiment,
    industry: p.industry,
    postId: p.postId,
    sourceUrl: p.sourceUrl || undefined,
    commentsCount: p.commentsCount ?? undefined,
    sharesCount: p.sharesCount ?? undefined,
    likesCount: p.likesCount ?? undefined,
    savesCount: p.savesCount ?? undefined,
  };
}
