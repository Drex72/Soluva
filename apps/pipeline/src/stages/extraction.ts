/**
 * Stage 1: Problem Extraction
 *
 * Takes a raw post and extracts zero or more discrete problem statements
 * using an LLM (OpenAI GPT-4o or Anthropic Claude).
 */

import { extractProblems } from "@soluva/ai";
import type { ExtractedProblem } from "@soluva/ai";
import type { SoluvaPost } from "@soluva/types";

export interface ExtractionResult {
  problems: ExtractedProblem[];
  postId: string;
  source: SoluvaPost["source"];
  sourceCreatedAt: Date;
}

export async function runExtraction(
  post: SoluvaPost,
): Promise<ExtractionResult> {
  console.log(
    `[pipeline:extract] Processing post: ${post.title.substring(0, 60)}...`,
  );

  const problems = await extractProblems(post.title, post.body);

  console.log(
    `[pipeline:extract] Extracted ${problems.length} problem(s) from post ${post.id}`,
  );

  return {
    problems,
    postId: post.id || "",
    source: post.source,
    sourceCreatedAt: post.sourceCreatedAt,
  };
}
