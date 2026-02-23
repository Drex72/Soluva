/**
 * Clear Database Script
 *
 * Wipes all data from both PostgreSQL and MongoDB.
 * Usage: npx tsx scripts/clear-db.ts
 */

import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

import { prisma } from "@soluva/db";
import { connectMongo, disconnectMongo, PostModel } from "@soluva/db";

async function clearPostgres(): Promise<void> {
  console.log("[clear-db] Clearing PostgreSQL...");

  // Delete in order respecting foreign keys
  await prisma.$executeRawUnsafe(`DELETE FROM "ClusterCompetitor"`);
  console.log("  ✓ ClusterCompetitor cleared");

  await prisma.$executeRawUnsafe(`DELETE FROM "ClusterProblem"`);
  console.log("  ✓ ClusterProblem cleared");

  await prisma.$executeRawUnsafe(`DELETE FROM "Problem"`);
  console.log("  ✓ Problem cleared");

  await prisma.$executeRawUnsafe(`DELETE FROM "Cluster"`);
  console.log("  ✓ Cluster cleared");

  console.log("[clear-db] PostgreSQL cleared.");
}

async function clearMongo(): Promise<void> {
  console.log("[clear-db] Clearing MongoDB...");

  await connectMongo();
  const result = await PostModel.deleteMany({});
  console.log(`  ✓ Deleted ${result.deletedCount} posts from MongoDB`);

  console.log("[clear-db] MongoDB cleared.");
}

async function main(): Promise<void> {
  console.log("╔══════════════════════════════════════╗");
  console.log("║   Soluva — Clear All Database Data   ║");
  console.log("╚══════════════════════════════════════╝\n");

  try {
    await clearPostgres();
    console.log("");
    await clearMongo();
  } catch (err: any) {
    console.error("\n[clear-db] Error:", err.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
    await disconnectMongo();
  }

  console.log("\n✅ All databases cleared successfully.");
  process.exit(0);
}

main();
