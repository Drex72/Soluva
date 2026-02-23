/**
 * Stage 2: Embedding Generation
 *
 * Generates a 1536-dimensional embedding vector for each extracted problem
 * using OpenAI text-embedding-3-small.
 */

import { generateEmbedding } from "@soluva/ai";

export interface EmbeddedProblem {
  rawText: string;
  sentiment: "positive" | "negative" | "neutral";
  industry: string;
  embedding: number[];
}

export async function runEmbedding(rawText: string): Promise<number[]> {
  console.log(
    `[pipeline:embed] Generating embedding for: ${rawText.substring(0, 50)}...`,
  );
  const embedding = await generateEmbedding(rawText);
  console.log(`[pipeline:embed] Generated ${embedding.length}-dim embedding`);
  return embedding;
}
