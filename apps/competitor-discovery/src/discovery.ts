/**
 * Competitor Discovery Logic
 *
 * Uses Tavily search API to find companies solving problems
 * similar to those in a cluster. Optionally uses Firecrawl
 * for deeper page extraction and Clearbit for logos.
 */

import { env } from "@soluva/config";

interface DiscoveredCompetitor {
  name: string;
  url: string;
  description: string;
  logoUrl?: string;
  source: string;
}

interface TavilySearchResult {
  title: string;
  url: string;
  content: string;
  score: number;
}

interface TavilySearchResponse {
  results: TavilySearchResult[];
}

/**
 * Search Tavily for competitors related to a cluster's problem space.
 */
async function searchTavily(query: string): Promise<TavilySearchResult[]> {
  const apiKey = env.TAVILY_API_KEY();
  if (!apiKey) {
    console.warn(
      "[competitor-discovery] TAVILY_API_KEY not set, skipping search",
    );
    return [];
  }

  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: "advanced",
      max_results: 10,
      include_answer: false,
      include_domains: [],
      exclude_domains: [
        "reddit.com",
        "quora.com",
        "twitter.com",
        "x.com",
        "facebook.com",
        "youtube.com",
        "wikipedia.org",
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(
      `Tavily API error: ${response.status} ${response.statusText}`,
    );
  }

  const data = (await response.json()) as TavilySearchResponse;
  return data.results || [];
}

/**
 * Try to get a company logo from Clearbit's free Logo API.
 */
function getClearbitLogoUrl(domain: string): string {
  return `https://logo.clearbit.com/${domain}`;
}

/**
 * Extract domain from a URL.
 */
function extractDomain(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * Optionally use Firecrawl to extract more details from a company page.
 */
async function firecrawlExtract(
  url: string,
): Promise<{ title?: string; description?: string } | null> {
  const apiKey = env.FIRECRAWL_API_KEY();
  if (!apiKey) return null;

  try {
    const response = await fetch("https://api.firecrawl.dev/v1/scrape", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        url,
        formats: ["extract"],
        extract: {
          schema: {
            type: "object",
            properties: {
              companyName: { type: "string" },
              description: { type: "string" },
            },
          },
        },
      }),
    });

    if (!response.ok) return null;

    const data = (await response.json()) as any;
    const extract = data?.data?.extract;
    if (extract) {
      return {
        title: extract.companyName,
        description: extract.description,
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Filter and deduplicate results to only keep company/product pages.
 */
function isCompanyPage(result: TavilySearchResult): boolean {
  const url = result.url.toLowerCase();
  const content = (result.content || "").toLowerCase();
  const title = (result.title || "").toLowerCase();

  // Skip social media, news aggregators, etc.
  const skipDomains = [
    "medium.com",
    "substack.com",
    "news.ycombinator.com",
    "github.com",
    "stackoverflow.com",
    "stackexchange.com",
    "amazon.com",
    "linkedin.com",
  ];

  for (const domain of skipDomains) {
    if (url.includes(domain)) return false;
  }

  // Positive signals for company/product pages
  const companySignals = [
    "pricing",
    "features",
    "solution",
    "platform",
    "product",
    "enterprise",
    "startup",
    "saas",
    "tool",
    "software",
    "service",
    "app",
    "sign up",
    "get started",
    "try free",
    "demo",
  ];

  const combined = `${title} ${content}`;
  return companySignals.some((signal) => combined.includes(signal));
}

/**
 * Discover competitors for a given cluster.
 */
export async function discoverCompetitorsForCluster(cluster: {
  id: string;
  name: string;
  description: string;
}): Promise<DiscoveredCompetitor[]> {
  // Construct search query from cluster info
  const searchQuery = `companies startups solving "${cluster.name}" ${cluster.description.substring(0, 100)}`;

  const results = await searchTavily(searchQuery);

  if (results.length === 0) return [];

  // Filter to likely company pages
  const companyResults = results.filter(isCompanyPage);

  // Deduplicate by domain
  const seenDomains = new Set<string>();
  const uniqueResults: TavilySearchResult[] = [];

  for (const result of companyResults) {
    const domain = extractDomain(result.url);
    if (domain && !seenDomains.has(domain)) {
      seenDomains.add(domain);
      uniqueResults.push(result);
    }
  }

  // Process each result into a competitor
  const competitors: DiscoveredCompetitor[] = [];

  for (const result of uniqueResults.slice(0, 5)) {
    const domain = extractDomain(result.url);
    let name = result.title;
    let description = result.content?.substring(0, 300) || "";

    // Try Firecrawl for better extraction
    const firecrawlData = await firecrawlExtract(result.url);
    if (firecrawlData) {
      if (firecrawlData.title) name = firecrawlData.title;
      if (firecrawlData.description)
        description = firecrawlData.description.substring(0, 300);
    }

    // Clean up the name (remove " - Homepage", " | Product", etc.)
    name = name
      .replace(
        /\s*[-|–—]\s*(Home|Homepage|Product|Platform|App|Software|Official).*$/i,
        "",
      )
      .trim();

    competitors.push({
      name,
      url: result.url,
      description,
      logoUrl: domain ? getClearbitLogoUrl(domain) : undefined,
      source: "tavily",
    });
  }

  return competitors;
}
