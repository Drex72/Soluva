import * as dotenv from "dotenv";
import * as path from "path";

// Load .env from the app's directory
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

function required(key: string): string {
  const val = process.env[key];
  if (!val) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return val;
}

function optional(key: string, fallback: string): string {
  return process.env[key] || fallback;
}

export const env = {
  // Database
  MONGODB_URI: () => required("MONGODB_URI"),
  DATABASE_URL: () => required("DATABASE_URL"),

  // Queue
  RABBITMQ_URL: () => required("RABBITMQ_URL"),

  // AI
  OPENAI_API_KEY: () => required("OPENAI_API_KEY"),
  ANTHROPIC_API_KEY: () => optional("ANTHROPIC_API_KEY", ""),
  AI_PROVIDER: () =>
    optional("AI_PROVIDER", "openai") as "openai" | "anthropic",

  // Reddit source
  REDDIT_SUBREDDITS: () =>
    optional(
      "REDDIT_SUBREDDITS",
      "startups,Entrepreneur,SideProject,smallbusiness,technology",
    )
      .split(",")
      .map((s) => s.trim()),

  // Pipeline
  PIPELINE_CONCURRENCY: () =>
    parseInt(optional("PIPELINE_CONCURRENCY", "5"), 10),
  CLUSTER_SIMILARITY_THRESHOLD: () =>
    parseFloat(optional("CLUSTER_SIMILARITY_THRESHOLD", "0.82")),
  CLUSTER_REGEN_THRESHOLD: () =>
    parseInt(optional("CLUSTER_REGEN_THRESHOLD", "50"), 10),

  // API
  API_PORT: () => parseInt(optional("API_PORT", "4000"), 10),
  API_HOST: () => optional("API_HOST", "0.0.0.0"),

  // Web
  NEXT_PUBLIC_API_URL: () =>
    optional("NEXT_PUBLIC_API_URL", "http://localhost:4000"),

  // Competitor Discovery
  TAVILY_API_KEY: () => optional("TAVILY_API_KEY", ""),
  FIRECRAWL_API_KEY: () => optional("FIRECRAWL_API_KEY", ""),
  COMPETITOR_DISCOVERY_INTERVAL_HOURS: () =>
    parseInt(optional("COMPETITOR_DISCOVERY_INTERVAL_HOURS", "24"), 10),

  // Node environment
  NODE_ENV: () => optional("NODE_ENV", "development"),
};
