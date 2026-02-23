import OpenAI from "openai";
import Anthropic from "@anthropic-ai/sdk";
import { env } from "@soluva/config";
import { getOpenAIClient } from "./embeddings";

let anthropicClient: Anthropic | null = null;

function getAnthropicClient(): Anthropic {
  if (!anthropicClient) {
    anthropicClient = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY() });
  }
  return anthropicClient;
}

export interface ExtractedProblem {
  rawText: string;
  sentiment: "positive" | "negative" | "neutral";
  industry: string;
}

const EXTRACTION_SYSTEM_PROMPT = `You are an expert problem extraction agent for Soluva, an AI-powered data aggregator. Your job is to analyze public internet posts and extract real, actionable problem statements.

A valid problem is ANY expressed:
- Difficulty or challenge
- Friction or pain point
- Unmet need or frustration
- Complaint or struggle
- Question indicating confusion or lack of a solution
- Story revealing an underlying issue

The problem does NOT need to be explicitly framed as a "problem". Extract it even if it's indirect, embedded in a story, phrased as a question, or expressed as a complaint.

For each problem you extract, provide:
1. rawText: A clear, standalone problem statement (1-3 sentences). Rewrite it to be understandable without the original context.
2. sentiment: "negative" (frustration/complaint), "neutral" (observational), or "positive" (opportunity framing)
3. industry: The most relevant industry category (e.g., "SaaS", "E-commerce", "Healthcare", "Fintech", "Education", "Marketing", "Real Estate", "Food & Beverage", "Logistics", "Social Media", "Developer Tools", "HR & Recruiting", "Legal", "Travel", "Fitness & Wellness", "General Business", etc.)

If a post contains multiple distinct problems, extract ALL of them as separate entries.
If no real problems exist in the post, return an empty array.

RESPOND ONLY WITH VALID JSON in this exact format:
{
  "problems": [
    {
      "rawText": "...",
      "sentiment": "negative" | "neutral" | "positive",
      "industry": "..."
    }
  ]
}`;

/**
 * Extract problems from a post's title and body using an LLM.
 */
export async function extractProblems(
  title: string,
  body: string | null,
): Promise<ExtractedProblem[]> {
  const provider = env.AI_PROVIDER();
  const userPrompt = `Analyze the following post and extract any real problems expressed:\n\nTitle: ${title}\n\nBody: ${body || "(no body)"}`;

  let responseText: string;

  if (provider === "anthropic") {
    const client = getAnthropicClient();
    const response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 2000,
      system: EXTRACTION_SYSTEM_PROMPT,
      messages: [{ role: "user", content: userPrompt }],
    });
    responseText =
      response.content[0].type === "text" ? response.content[0].text : "";
  } else {
    const client = getOpenAIClient();
    const response = await client.chat.completions.create({
      model: "gpt-4o",
      max_tokens: 2000,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: EXTRACTION_SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
    });
    responseText = response.choices[0].message.content || "{}";
  }

  try {
    // Extract JSON from the response (handle markdown code blocks)
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return [];
    const parsed = JSON.parse(jsonMatch[0]);
    if (!parsed.problems || !Array.isArray(parsed.problems)) return [];

    return parsed.problems
      .filter(
        (p: any) =>
          p.rawText &&
          typeof p.rawText === "string" &&
          p.sentiment &&
          p.industry,
      )
      .map((p: any) => ({
        rawText: p.rawText,
        sentiment: ["positive", "negative", "neutral"].includes(p.sentiment)
          ? p.sentiment
          : "neutral",
        industry: p.industry,
      }));
  } catch (err) {
    console.error("[ai] Failed to parse extraction response:", err);
    return [];
  }
}

const NAMING_SYSTEM_PROMPT = `You are a cluster naming agent for Soluva. Given a set of related problem statements, generate:
1. A concise cluster name (max 10 words) that captures the shared theme
2. A 2-3 sentence description summarizing the recurring problem

RESPOND ONLY WITH VALID JSON:
{
  "name": "...",
  "description": "..."
}`;

/**
 * Generate a cluster name and description from sample problem texts.
 */
export async function generateClusterNameAndDescription(
  problemTexts: string[],
): Promise<{ name: string; description: string }> {
  const provider = env.AI_PROVIDER();
  const userPrompt = `Here are sample problems from a cluster:\n\n${problemTexts
    .map((t, i) => `${i + 1}. ${t}`)
    .join("\n")}\n\nGenerate a cluster name and description.`;

  let responseText: string;

  if (provider === "anthropic") {
    const client = getAnthropicClient();
    const response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 500,
      system: NAMING_SYSTEM_PROMPT,
      messages: [{ role: "user", content: userPrompt }],
    });
    responseText =
      response.content[0].type === "text" ? response.content[0].text : "";
  } else {
    const client = getOpenAIClient();
    const response = await client.chat.completions.create({
      model: "gpt-4o",
      max_tokens: 500,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: NAMING_SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
    });
    responseText = response.choices[0].message.content || "{}";
  }

  try {
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("No JSON found");
    const parsed = JSON.parse(jsonMatch[0]);
    return {
      name: parsed.name || "Unnamed Cluster",
      description: parsed.description || "No description available.",
    };
  } catch (err) {
    console.error("[ai] Failed to parse naming response:", err);
    return {
      name: "Unnamed Cluster",
      description: "No description available.",
    };
  }
}
