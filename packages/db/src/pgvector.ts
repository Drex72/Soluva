import { prisma } from "./prisma";

/**
 * Run raw SQL with pgvector support. Helper for vector operations that Prisma
 * cannot handle natively due to the Unsupported type.
 */
export const pgvector = {
  /**
   * Insert a problem with its embedding vector.
   */
  async insertProblem(data: {
    id: string;
    postId: string;
    source: string;
    sourceCreatedAt: Date;
    rawText: string;
    embedding: number[];
    industry: string;
    sentiment: string;
    sourceUrl?: string;
    commentsCount?: number;
    sharesCount?: number;
    likesCount?: number;
    savesCount?: number;
  }) {
    const embeddingStr = `[${data.embedding.join(",")}]`;
    await prisma.$executeRawUnsafe(
      `INSERT INTO "Problem" (id, "postId", source, "sourceCreatedAt", "rawText", embedding, industry, sentiment, "sourceUrl", "commentsCount", "sharesCount", "likesCount", "savesCount", "createdAt")
       VALUES ($1, $2, $3, $4, $5, $6::vector, $7, $8, $9, $10, $11, $12, $13, NOW())`,
      data.id,
      data.postId,
      data.source,
      data.sourceCreatedAt,
      data.rawText,
      embeddingStr,
      data.industry,
      data.sentiment,
      data.sourceUrl || null,
      data.commentsCount ?? null,
      data.sharesCount ?? null,
      data.likesCount ?? null,
      data.savesCount ?? null,
    );
  },

  /**
   * Find clusters similar to a given embedding using cosine similarity.
   */
  async findSimilarClusters(
    embedding: number[],
    threshold: number,
    limit: number = 10,
  ): Promise<Array<{ id: string; name: string; similarity: number }>> {
    const embeddingStr = `[${embedding.join(",")}]`;
    const results: any[] = await prisma.$queryRawUnsafe(
      `SELECT id, name,
              1 - ("centroidEmbedding" <=> $1::vector) as similarity
       FROM "Cluster"
       WHERE 1 - ("centroidEmbedding" <=> $1::vector) > $2
       ORDER BY similarity DESC
       LIMIT $3`,
      embeddingStr,
      threshold,
      limit,
    );
    return results;
  },

  /**
   * Find unmatched problems similar to a given embedding.
   * "Unmatched" = not belonging to any cluster.
   */
  async findSimilarUnmatchedProblems(
    embedding: number[],
    threshold: number,
    excludeProblemId: string,
    limit: number = 10,
  ): Promise<Array<{ id: string; rawText: string; similarity: number }>> {
    const embeddingStr = `[${embedding.join(",")}]`;
    const results: any[] = await prisma.$queryRawUnsafe(
      `SELECT p.id, p."rawText",
              1 - (p.embedding <=> $1::vector) as similarity
       FROM "Problem" p
       LEFT JOIN "ClusterProblem" cp ON cp."problemId" = p.id
       WHERE cp."clusterId" IS NULL
         AND p.id != $2
         AND 1 - (p.embedding <=> $1::vector) > $3
       ORDER BY similarity DESC
       LIMIT $4`,
      embeddingStr,
      excludeProblemId,
      threshold,
      limit,
    );
    return results;
  },

  /**
   * Insert a cluster with its centroid embedding.
   */
  async insertCluster(data: {
    id: string;
    name: string;
    description: string;
    centroidEmbedding: number[];
    problemCount: number;
    topIndustries: string[];
    lastRegeneratedAt: Date;
  }) {
    const embeddingStr = `[${data.centroidEmbedding.join(",")}]`;
    const industries =
      data.topIndustries.length > 0
        ? `{${data.topIndustries.map((i) => `"${i}"`).join(",")}}`
        : "{}";
    await prisma.$executeRawUnsafe(
      `INSERT INTO "Cluster" (id, name, description, "centroidEmbedding", "problemCount", "topIndustries", "lastRegeneratedAt", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4::vector, $5, $6::text[], $7, NOW(), NOW())`,
      data.id,
      data.name,
      data.description,
      embeddingStr,
      data.problemCount,
      industries,
      data.lastRegeneratedAt,
    );
  },

  /**
   * Update cluster centroid and problem count.
   */
  async updateClusterCentroid(
    clusterId: string,
    newCentroid: number[],
    problemCount: number,
  ) {
    const embeddingStr = `[${newCentroid.join(",")}]`;
    await prisma.$executeRawUnsafe(
      `UPDATE "Cluster"
       SET "centroidEmbedding" = $1::vector,
           "problemCount" = $2,
           "updatedAt" = NOW()
       WHERE id = $3`,
      embeddingStr,
      problemCount,
      clusterId,
    );
  },

  /**
   * Get cluster centroid embedding as a number array.
   */
  async getClusterCentroid(clusterId: string): Promise<number[] | null> {
    const results: any[] = await prisma.$queryRawUnsafe(
      `SELECT "centroidEmbedding"::text FROM "Cluster" WHERE id = $1`,
      clusterId,
    );
    if (results.length === 0) return null;
    const raw = results[0].centroidEmbedding;
    return JSON.parse(raw);
  },

  /**
   * Search clusters by embedding similarity (semantic search).
   */
  async searchClustersBySimilarity(
    embedding: number[],
    limit: number = 20,
  ): Promise<Array<{ id: string; similarity: number }>> {
    const embeddingStr = `[${embedding.join(",")}]`;
    const results: any[] = await prisma.$queryRawUnsafe(
      `SELECT id,
              1 - ("centroidEmbedding" <=> $1::vector) as similarity
       FROM "Cluster"
       ORDER BY "centroidEmbedding" <=> $1::vector
       LIMIT $2`,
      embeddingStr,
      limit,
    );
    return results;
  },

  /**
   * Get problem embedding as a number array.
   */
  async getProblemEmbedding(problemId: string): Promise<number[] | null> {
    const results: any[] = await prisma.$queryRawUnsafe(
      `SELECT embedding::text FROM "Problem" WHERE id = $1`,
      problemId,
    );
    if (results.length === 0) return null;
    return JSON.parse(results[0].embedding);
  },

  /**
   * Ensure the pgvector extension and HNSW indexes exist.
   */
  async ensureExtensionAndIndexes() {
    await prisma.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS vector`);
    // HNSW indexes for fast similarity search
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS idx_problem_embedding_hnsw
       ON "Problem" USING hnsw (embedding vector_cosine_ops)`,
    );
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS idx_cluster_centroid_hnsw
       ON "Cluster" USING hnsw ("centroidEmbedding" vector_cosine_ops)`,
    );
    // Full-text search indexes for clusters
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS idx_cluster_name_fts
       ON "Cluster" USING gin (to_tsvector('english', name))`,
    );
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS idx_cluster_desc_fts
       ON "Cluster" USING gin (to_tsvector('english', description))`,
    );
  },

  /**
   * Full-text search on cluster name and description.
   */
  async searchClustersByText(
    query: string,
    limit: number = 20,
  ): Promise<Array<{ id: string; rank: number }>> {
    const results: any[] = await prisma.$queryRawUnsafe(
      `SELECT id,
              ts_rank(
                to_tsvector('english', name || ' ' || description),
                plainto_tsquery('english', $1)
              ) as rank
       FROM "Cluster"
       WHERE to_tsvector('english', name || ' ' || description) @@ plainto_tsquery('english', $1)
       ORDER BY rank DESC
       LIMIT $2`,
      query,
      limit,
    );
    return results;
  },

  /**
   * Get cluster metrics: sentiment breakdown, source breakdown, velocity, engagement.
   */
  async getClusterMetrics(clusterId: string): Promise<{
    avgSentiment: number;
    sentimentBreakdown: { positive: number; negative: number; neutral: number };
    sourceBreakdown: Record<string, number>;
    weeklyVelocity: number;
    totalEngagement: number;
  }> {
    // Sentiment breakdown
    const sentimentResults: any[] = await prisma.$queryRawUnsafe(
      `SELECT p.sentiment, COUNT(*)::int as count
       FROM "Problem" p
       INNER JOIN "ClusterProblem" cp ON cp."problemId" = p.id
       WHERE cp."clusterId" = $1
       GROUP BY p.sentiment`,
      clusterId,
    );

    const sentimentBreakdown = { positive: 0, negative: 0, neutral: 0 };
    let total = 0;
    for (const row of sentimentResults) {
      const key = row.sentiment as keyof typeof sentimentBreakdown;
      if (key in sentimentBreakdown) {
        sentimentBreakdown[key] = row.count;
      }
      total += row.count;
    }

    const sentimentScore =
      total > 0
        ? (sentimentBreakdown.positive - sentimentBreakdown.negative) / total
        : 0;

    // Source breakdown
    const sourceResults: any[] = await prisma.$queryRawUnsafe(
      `SELECT p.source, COUNT(*)::int as count
       FROM "Problem" p
       INNER JOIN "ClusterProblem" cp ON cp."problemId" = p.id
       WHERE cp."clusterId" = $1
       GROUP BY p.source`,
      clusterId,
    );

    const sourceBreakdown: Record<string, number> = {};
    for (const row of sourceResults) {
      sourceBreakdown[row.source] = row.count;
    }

    // Weekly velocity (problems added in last 7 days)
    const velocityResults: any[] = await prisma.$queryRawUnsafe(
      `SELECT COUNT(*)::int as count
       FROM "ClusterProblem" cp
       WHERE cp."clusterId" = $1
         AND cp."addedAt" > NOW() - INTERVAL '7 days'`,
      clusterId,
    );
    const weeklyVelocity = velocityResults[0]?.count || 0;

    // Total engagement
    const engagementResults: any[] = await prisma.$queryRawUnsafe(
      `SELECT COALESCE(SUM(COALESCE(p."commentsCount", 0) + COALESCE(p."sharesCount", 0) + COALESCE(p."likesCount", 0) + COALESCE(p."savesCount", 0)), 0)::int as total
       FROM "Problem" p
       INNER JOIN "ClusterProblem" cp ON cp."problemId" = p.id
       WHERE cp."clusterId" = $1`,
      clusterId,
    );
    const totalEngagement = engagementResults[0]?.total || 0;

    return {
      avgSentiment: sentimentScore,
      sentimentBreakdown,
      sourceBreakdown,
      weeklyVelocity,
      totalEngagement,
    };
  },

  /**
   * Get problems for a cluster with pagination and optional search.
   */
  async getClusterProblems(
    clusterId: string,
    page: number,
    limit: number,
    search?: string,
  ): Promise<{ problems: any[]; total: number }> {
    const offset = (page - 1) * limit;

    if (search) {
      const problems: any[] = await prisma.$queryRawUnsafe(
        `SELECT p.id, p."rawText", p.source, p."sourceCreatedAt",
                p.sentiment, p.industry, p."postId", p."sourceUrl",
                p."commentsCount", p."sharesCount", p."likesCount", p."savesCount"
         FROM "Problem" p
         INNER JOIN "ClusterProblem" cp ON cp."problemId" = p.id
         WHERE cp."clusterId" = $1
           AND (p."rawText" ILIKE '%' || $2 || '%' OR p.industry ILIKE '%' || $2 || '%')
         ORDER BY p."createdAt" DESC
         LIMIT $3 OFFSET $4`,
        clusterId,
        search,
        limit,
        offset,
      );
      const countResult: any[] = await prisma.$queryRawUnsafe(
        `SELECT COUNT(*)::int as count
         FROM "Problem" p
         INNER JOIN "ClusterProblem" cp ON cp."problemId" = p.id
         WHERE cp."clusterId" = $1
           AND (p."rawText" ILIKE '%' || $2 || '%' OR p.industry ILIKE '%' || $2 || '%')`,
        clusterId,
        search,
      );
      return { problems, total: countResult[0]?.count || 0 };
    }

    const problems: any[] = await prisma.$queryRawUnsafe(
      `SELECT p.id, p."rawText", p.source, p."sourceCreatedAt",
              p.sentiment, p.industry, p."postId", p."sourceUrl",
              p."commentsCount", p."sharesCount", p."likesCount", p."savesCount"
       FROM "Problem" p
       INNER JOIN "ClusterProblem" cp ON cp."problemId" = p.id
       WHERE cp."clusterId" = $1
       ORDER BY p."createdAt" DESC
       LIMIT $2 OFFSET $3`,
      clusterId,
      limit,
      offset,
    );
    const countResult: any[] = await prisma.$queryRawUnsafe(
      `SELECT COUNT(*)::int as count
       FROM "Problem" p
       INNER JOIN "ClusterProblem" cp ON cp."problemId" = p.id
       WHERE cp."clusterId" = $1`,
      clusterId,
    );
    return { problems, total: countResult[0]?.count || 0 };
  },

  /**
   * Get chart data for a cluster: volume over time, sentiment over time, source breakdown.
   */
  async getClusterChartData(
    clusterId: string,
    days: number = 30,
  ): Promise<{
    volumeOverTime: Array<{ date: string; count: number }>;
    sentimentOverTime: Array<{
      date: string;
      positive: number;
      negative: number;
      neutral: number;
    }>;
    sourceBreakdown: Array<{ source: string; count: number }>;
  }> {
    // Volume over time (daily)
    const volumeResults: any[] = await prisma.$queryRawUnsafe(
      `SELECT DATE(cp."addedAt") as date, COUNT(*)::int as count
       FROM "ClusterProblem" cp
       WHERE cp."clusterId" = $1
         AND cp."addedAt" > NOW() - ($2 || ' days')::interval
       GROUP BY DATE(cp."addedAt")
       ORDER BY date`,
      clusterId,
      days.toString(),
    );

    const volumeOverTime = volumeResults.map((r: any) => ({
      date:
        r.date instanceof Date
          ? r.date.toISOString().split("T")[0]
          : String(r.date),
      count: r.count,
    }));

    // Sentiment over time (daily)
    const sentimentResults: any[] = await prisma.$queryRawUnsafe(
      `SELECT DATE(cp."addedAt") as date,
              COUNT(*) FILTER (WHERE p.sentiment = 'positive')::int as positive,
              COUNT(*) FILTER (WHERE p.sentiment = 'negative')::int as negative,
              COUNT(*) FILTER (WHERE p.sentiment = 'neutral')::int as neutral
       FROM "ClusterProblem" cp
       INNER JOIN "Problem" p ON p.id = cp."problemId"
       WHERE cp."clusterId" = $1
         AND cp."addedAt" > NOW() - ($2 || ' days')::interval
       GROUP BY DATE(cp."addedAt")
       ORDER BY date`,
      clusterId,
      days.toString(),
    );

    const sentimentOverTime = sentimentResults.map((r: any) => ({
      date:
        r.date instanceof Date
          ? r.date.toISOString().split("T")[0]
          : String(r.date),
      positive: r.positive,
      negative: r.negative,
      neutral: r.neutral,
    }));

    // Source breakdown
    const sourceResults: any[] = await prisma.$queryRawUnsafe(
      `SELECT p.source, COUNT(*)::int as count
       FROM "Problem" p
       INNER JOIN "ClusterProblem" cp ON cp."problemId" = p.id
       WHERE cp."clusterId" = $1
       GROUP BY p.source
       ORDER BY count DESC`,
      clusterId,
    );

    const sourceBreakdown = sourceResults.map((r: any) => ({
      source: r.source,
      count: r.count,
    }));

    return { volumeOverTime, sentimentOverTime, sourceBreakdown };
  },

  /**
   * Insert or upsert a competitor for a cluster.
   */
  async upsertCompetitor(data: {
    clusterId: string;
    name: string;
    url: string;
    description: string;
    logoUrl?: string;
    source: string;
  }): Promise<void> {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "ClusterCompetitor" (id, "clusterId", name, url, description, "logoUrl", source, "discoveredAt")
       VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT ("clusterId", url) DO UPDATE SET
         name = EXCLUDED.name,
         description = EXCLUDED.description,
         "logoUrl" = COALESCE(EXCLUDED."logoUrl", "ClusterCompetitor"."logoUrl"),
         source = EXCLUDED.source`,
      data.clusterId,
      data.name,
      data.url,
      data.description,
      data.logoUrl || null,
      data.source,
    );
  },

  /**
   * Get competitors for a cluster.
   */
  async getClusterCompetitors(clusterId: string): Promise<
    Array<{
      id: string;
      name: string;
      url: string;
      description: string;
      logoUrl: string | null;
      source: string;
      discoveredAt: Date;
    }>
  > {
    const results: any[] = await prisma.$queryRawUnsafe(
      `SELECT id, name, url, description, "logoUrl", source, "discoveredAt"
       FROM "ClusterCompetitor"
       WHERE "clusterId" = $1
       ORDER BY "discoveredAt" DESC`,
      clusterId,
    );
    return results;
  },
};
