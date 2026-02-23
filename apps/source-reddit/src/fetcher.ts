/**
 * High-Performance Reddit Fetcher for Soluva
 *
 * ┌──────────────────────────────────────────────────────────────────────┐
 * │ STRATEGY SUMMARY                                                     │
 * │                                                                      │
 * │ Patterns adapted from the reference reddit-old collector that        │
 * │ achieves ~10k posts/minute:                                          │
 * │                                                                      │
 * │ 1. MULTI-SORT SAMPLING — For each subreddit, fetch across multiple   │
 * │    sort methods (hot, new, top, rising, controversial) with random   │
 * │    time filters. This maximizes unique post coverage since each sort │
 * │    surfaces different content that a single /new.json call misses.   │
 * │                                                                      │
 * │ 2. DEEP PAGINATION — Use Reddit's `after` cursor to paginate up to  │
 * │    REDDIT_MAX_PAGES_PER_SUB pages per sort method. The old service   │
 * │    only fetched page 1 (25 posts), leaving thousands on the table.   │
 * │                                                                      │
 * │ 3. PARALLEL SUBREDDIT PROCESSING — Process REDDIT_CONCURRENCY        │
 * │    subreddits simultaneously with p-limit. The reference service     │
 * │    uses Bottleneck with maxConcurrent=10-20; we default to 5 to     │
 * │    stay well within OAuth rate limits (600 req / 10 min).            │
 * │                                                                      │
 * │ 4. OAUTH API + SCRAPING FALLBACK — Primary: oauth.reddit.com        │
 * │    (600 req/10min). If rate-limited mid-run, automatically falls     │
 * │    back to old.reddit.com JSON endpoints for remaining subreddits.   │
 * │    Resets at the start of each cron run.                             │
 * │                                                                      │
 * │ 5. IN-RUN DEDUPLICATION — A Set of URLs prevents the same post from │
 * │    being published twice in a single run (cross-subreddit overlap).  │
 * │    MongoDB dedup in index.ts catches cross-run duplicates.           │
 * │                                                                      │
 * │ 6. FAULT ISOLATION — Each subreddit is wrapped in try/catch. A      │
 * │    failure (network, 429, etc.) for one subreddit is logged and      │
 * │    skipped; the rest of the run continues.                           │
 * └──────────────────────────────────────────────────────────────────────┘
 */

import type { SoluvaPost } from "@soluva/types";
import {
  RedditClient,
  type RedditListingChild,
  type SortMethod,
  type TimeFilter,
} from "./reddit-client";

// ─── Types ───────────────────────────────────────────────────

export interface FetcherConfig {
  clientId: string;
  clientSecret: string;
  userAgent: string;
  maxPagesPerSub: number;
  concurrency: number;
}

export interface SubredditResult {
  subreddit: string;
  fetched: number;
  unique: number;
  error?: string;
}

export interface RunStats {
  totalFetched: number;
  totalUnique: number;
  totalPublishable: number;
  failedSubreddits: string[];
  subredditResults: SubredditResult[];
  durationMs: number;
  usedScraping: boolean;
}

// ─── Sort strategies ─────────────────────────────────────────
// Mirrors the reference service's multi-dimensional sampling approach.
// Each subreddit gets all five sort methods, maximizing coverage.

const TIME_FILTERS: TimeFilter[] = ["hour", "day", "week", "month", "year", "all"];

function randomTimeFilter(): TimeFilter {
  return TIME_FILTERS[Math.floor(Math.random() * TIME_FILTERS.length)]!;
}

interface SortStrategy {
  sort: SortMethod;
  time?: TimeFilter;
  /** Max pages to paginate for this sort (new/hot get more, rising/controversial less) */
  maxPages: number;
}

/**
 * Generate sort strategies for a subreddit.
 * - "new" and "hot" get full pagination depth (most unique content)
 * - "top" gets multiple time filter variants
 * - "rising" and "controversial" get shallow passes
 */
function buildSortStrategies(maxPagesPerSub: number): SortStrategy[] {
  return [
    // Primary: paginate deeply through /new and /hot
    { sort: "new", maxPages: maxPagesPerSub },
    { sort: "hot", maxPages: Math.ceil(maxPagesPerSub / 2) },

    // Top with random time filters — surfaces different content each run
    { sort: "top", time: randomTimeFilter(), maxPages: Math.ceil(maxPagesPerSub / 3) },
    { sort: "top", time: "day", maxPages: 2 },
    { sort: "top", time: "week", maxPages: 2 },

    // Rising & controversial — shallow but unique
    { sort: "rising", maxPages: 1 },
    { sort: "controversial", time: randomTimeFilter(), maxPages: 2 },
  ];
}

// ─── Concurrency limiter ─────────────────────────────────────
// Lightweight p-limit implementation to avoid adding a dependency.

function pLimit(concurrency: number) {
  let active = 0;
  const queue: Array<() => void> = [];

  function next() {
    if (queue.length > 0 && active < concurrency) {
      active++;
      const fn = queue.shift()!;
      fn();
    }
  }

  return function <T>(fn: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const run = () => {
        fn()
          .then(resolve)
          .catch(reject)
          .finally(() => {
            active--;
            next();
          });
      };
      queue.push(run);
      next();
    });
  };
}

// ─── Core fetcher ────────────────────────────────────────────

/**
 * Convert a Reddit API child object to a SoluvaPost.
 * Preserves the exact SoluvaPost payload format.
 */
function childToSoluvaPost(child: RedditListingChild): SoluvaPost {
  const d = child.data;
  return {
    title: d.title,
    type: "reddit",
    body: d.selftext || null,
    author: d.author,
    score: d.score,
    url: `https://www.reddit.com${d.permalink}`,
    source: "reddit",
    sourceCreatedAt: new Date(d.created_utc * 1000),
    ingestedAt: new Date(),
    processed: false,
    commentsCount: d.num_comments,
    likesCount: d.score > 0 ? d.score : 0,
    metadata: {
      subreddit: d.subreddit,
      redditId: d.id,
      redditFullname: d.name,
      numComments: d.num_comments,
      flairText: d.link_flair_text || null,
      originalUrl: d.url,
      isNsfw: d.over_18,
    },
  };
}

/**
 * Fetch posts for a single subreddit across all sort strategies with pagination.
 */
async function fetchSubreddit(
  client: RedditClient,
  subreddit: string,
  strategies: SortStrategy[],
  seenUrls: Set<string>,
): Promise<{ posts: SoluvaPost[]; fetched: number }> {
  const posts: SoluvaPost[] = [];
  let totalFetched = 0;

  for (const strategy of strategies) {
    let after: string | null = null;
    let pagesLeft = strategy.maxPages;

    while (pagesLeft > 0) {
      try {
        const listing = await client.fetchListing({
          subreddit,
          sort: strategy.sort,
          limit: 100, // Reddit's max per page
          after: after || undefined,
          time: strategy.time,
        });

        const children = listing.data.children;
        if (children.length === 0) break;

        totalFetched += children.length;

        for (const child of children) {
          const url = `https://www.reddit.com${child.data.permalink}`;
          // In-run deduplication by URL
          if (seenUrls.has(url)) continue;
          seenUrls.add(url);
          posts.push(childToSoluvaPost(child));
        }

        after = listing.data.after;
        pagesLeft--;

        // No more pages available from Reddit
        if (!after) break;

        // Tiny delay between pages to spread load
        await sleep(100);
      } catch (err: any) {
        // Log and break out of this strategy's pagination, move to next strategy
        console.warn(
          `[reddit-fetcher] Error on r/${subreddit}/${strategy.sort} page ${strategy.maxPages - pagesLeft + 1}: ${err.message}`,
        );
        break;
      }
    }
  }

  return { posts, fetched: totalFetched };
}

/**
 * Fetch posts from all subreddits in parallel.
 *
 * This is the main entry point called from index.ts.
 *
 * @param subreddits - List of subreddit names
 * @param config     - Fetcher configuration (credentials, concurrency, etc.)
 * @returns          - Posts and run statistics
 */
export async function fetchAllSubreddits(
  subreddits: string[],
  config: FetcherConfig,
): Promise<{ posts: SoluvaPost[]; stats: RunStats }> {
  const start = Date.now();

  const client = new RedditClient({
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    userAgent: config.userAgent,
  });

  // Reset rate limit state at the start of each run
  client.resetRateLimitState();

  const limit = pLimit(config.concurrency);
  const seenUrls = new Set<string>(); // In-run dedup across all subreddits
  const allPosts: SoluvaPost[] = [];
  const subredditResults: SubredditResult[] = [];
  const failedSubreddits: string[] = [];
  let usedScraping = false;

  // Shuffle subreddits to spread load across name-ranges
  const shuffled = [...subreddits].sort(() => Math.random() - 0.5);

  const tasks = shuffled.map((subreddit) =>
    limit(async () => {
      try {
        const strategies = buildSortStrategies(config.maxPagesPerSub);
        const { posts, fetched } = await fetchSubreddit(
          client,
          subreddit,
          strategies,
          seenUrls,
        );

        if (client.isRateLimited) usedScraping = true;

        const result: SubredditResult = {
          subreddit,
          fetched,
          unique: posts.length,
        };

        subredditResults.push(result);
        allPosts.push(...posts);

        if (posts.length > 0) {
          console.log(
            `[reddit-fetcher] r/${subreddit}: ${fetched} fetched, ${posts.length} unique`,
          );
        }
      } catch (err: any) {
        // Fault isolation: log and continue with remaining subreddits
        console.error(
          `[reddit-fetcher] r/${subreddit} FAILED: ${err.message}`,
        );
        failedSubreddits.push(subreddit);
        subredditResults.push({
          subreddit,
          fetched: 0,
          unique: 0,
          error: err.message,
        });
      }
    }),
  );

  await Promise.all(tasks);

  const stats: RunStats = {
    totalFetched: subredditResults.reduce((s, r) => s + r.fetched, 0),
    totalUnique: allPosts.length,
    totalPublishable: allPosts.length, // actual published count tracked in index.ts
    failedSubreddits,
    subredditResults,
    durationMs: Date.now() - start,
    usedScraping,
  };

  return { posts: allPosts, stats };
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
