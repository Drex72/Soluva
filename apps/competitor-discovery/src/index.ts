/**
 * Competitor Discovery Service
 *
 * Uses Tavily search API (and optionally Firecrawl) to discover companies
 * that are solving problems identified by Soluva clusters.
 * Runs on a configurable cron schedule (default: every 24 hours).
 */

import cron from "node-cron";
import { env } from "@soluva/config";
import { prisma, pgvector } from "@soluva/db";
import { QueueClient, QUEUES } from "@soluva/queue";
import type { CompetitorUpdateMessage } from "@soluva/types";
import { discoverCompetitorsForCluster } from "./discovery";

const MAX_CLUSTERS_PER_RUN = 20;

async function runDiscoveryCycle(queue: QueueClient): Promise<void> {
  console.log("[competitor-discovery] Starting discovery cycle...");

  // Get clusters ordered by least recently updated competitors
  // Prioritize clusters that have never had competitor discovery
  const clusters: any[] = await prisma.$queryRawUnsafe(
    `SELECT c.id, c.name, c.description, c."problemCount"
     FROM "Cluster" c
     LEFT JOIN (
       SELECT "clusterId", MAX("discoveredAt") as last_discovery
       FROM "ClusterCompetitor"
       GROUP BY "clusterId"
     ) cc ON cc."clusterId" = c.id
     WHERE c."problemCount" >= 3
     ORDER BY cc.last_discovery ASC NULLS FIRST, c."problemCount" DESC
     LIMIT $1`,
    MAX_CLUSTERS_PER_RUN,
  );

  console.log(
    `[competitor-discovery] Processing ${clusters.length} clusters...`,
  );

  let totalDiscovered = 0;

  for (const cluster of clusters) {
    try {
      const competitors = await discoverCompetitorsForCluster(cluster);

      if (competitors.length > 0) {
        // Upsert competitors into the database
        for (const comp of competitors) {
          await pgvector.upsertCompetitor({
            clusterId: cluster.id,
            name: comp.name,
            url: comp.url,
            description: comp.description,
            logoUrl: comp.logoUrl,
            source: comp.source,
          });
        }

        totalDiscovered += competitors.length;

        // Publish event
        const msg: CompetitorUpdateMessage = {
          clusterId: cluster.id,
          competitors: competitors.map((c) => ({
            name: c.name,
            url: c.url,
            description: c.description,
            logoUrl: c.logoUrl,
            source: c.source,
          })),
        };
        await queue.publish(QUEUES.COMPETITOR_UPDATES, msg);

        console.log(
          `[competitor-discovery] Found ${competitors.length} competitors for "${cluster.name}"`,
        );
      } else {
        console.log(
          `[competitor-discovery] No competitors found for "${cluster.name}"`,
        );
      }

      // Rate limit: 1 second between clusters
      await new Promise((resolve) => setTimeout(resolve, 1000));
    } catch (err: any) {
      console.error(
        `[competitor-discovery] Error processing cluster "${cluster.name}":`,
        err.message,
      );
    }
  }

  console.log(
    `[competitor-discovery] Cycle complete — discovered ${totalDiscovered} competitors across ${clusters.length} clusters`,
  );
}

async function main(): Promise<void> {
  console.log("[competitor-discovery] Service starting...");

  const queue = new QueueClient();
  await queue.connect();

  // Run immediately on startup
  await runDiscoveryCycle(queue);

  // Schedule based on configured interval
  const intervalHours = env.COMPETITOR_DISCOVERY_INTERVAL_HOURS();
  const cronExpr =
    intervalHours >= 24
      ? "0 3 * * *" // 3 AM daily
      : `0 */${intervalHours} * * *`; // Every N hours

  cron.schedule(cronExpr, async () => {
    try {
      await runDiscoveryCycle(queue);
    } catch (err: any) {
      console.error("[competitor-discovery] Cron cycle error:", err.message);
    }
  });

  console.log(
    `[competitor-discovery] Service running — scheduled every ${intervalHours}h (cron: ${cronExpr})`,
  );

  // Graceful shutdown
  const shutdown = async () => {
    console.log("[competitor-discovery] Shutting down...");
    await queue.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[competitor-discovery] Fatal error:", err);
  process.exit(1);
});
