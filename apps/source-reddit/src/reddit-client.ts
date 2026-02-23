/**
 * Reddit API Client — OAuth + Scraping Fallback
 *
 * Primary: Reddit OAuth API (oauth.reddit.com) — 600 requests per 10 minutes
 * Fallback: old.reddit.com JSON endpoints — no auth needed, lower limits
 *
 * When the OAuth API returns 429 (rate limited), the client automatically
 * switches to scraping mode for the remainder of the run, then resets.
 */

interface OAuthToken {
  access_token: string;
  expires_at: number;
}

export interface RedditListingChild {
  kind: string;
  data: {
    id: string;
    name: string; // fullname e.g. "t3_abc123"
    title: string;
    selftext: string;
    author: string;
    score: number;
    num_comments: number;
    subreddit: string;
    permalink: string;
    created_utc: number;
    url: string;
    over_18: boolean;
    link_flair_text?: string;
  };
}

export interface RedditListingResponse {
  data: {
    children: RedditListingChild[];
    after: string | null;
    before: string | null;
  };
}

export type SortMethod = "hot" | "new" | "top" | "rising" | "controversial";
export type TimeFilter = "hour" | "day" | "week" | "month" | "year" | "all";

interface FetchOptions {
  subreddit: string;
  sort: SortMethod;
  limit?: number;
  after?: string;
  time?: TimeFilter;
}

export class RedditClient {
  private clientId: string;
  private clientSecret: string;
  private userAgent: string;
  private token: OAuthToken | null = null;
  private rateLimited = false;
  private rateLimitResetAt = 0;

  /** Tracks remaining API calls from Reddit's response headers */
  private ratelimitRemaining = 600;
  private ratelimitResetSeconds = 600;

  constructor(opts: {
    clientId: string;
    clientSecret: string;
    userAgent: string;
  }) {
    this.clientId = opts.clientId;
    this.clientSecret = opts.clientSecret;
    this.userAgent = opts.userAgent;
  }

  // ─── Public API ────────────────────────────────────────────

  /**
   * Fetch a listing from a subreddit. Automatically uses OAuth or falls back
   * to old.reddit.com scraping if rate-limited.
   */
  async fetchListing(opts: FetchOptions): Promise<RedditListingResponse> {
    // If we're rate-limited and the window hasn't reset, use scraping
    if (this.rateLimited && Date.now() < this.rateLimitResetAt) {
      return this.fetchViaScraping(opts);
    }

    // If rate limit window has passed, reset
    if (this.rateLimited && Date.now() >= this.rateLimitResetAt) {
      this.rateLimited = false;
      console.log("[reddit-client] Rate limit window expired, resuming OAuth API");
    }

    try {
      return await this.fetchViaOAuth(opts);
    } catch (err: any) {
      if (err?.status === 429 || err?.message?.includes("429")) {
        this.enterRateLimitMode();
        console.warn(
          "[reddit-client] OAuth rate-limited, falling back to scraping for this run",
        );
        return this.fetchViaScraping(opts);
      }
      throw err;
    }
  }

  /** Check if currently in rate-limited / scraping mode */
  get isRateLimited(): boolean {
    return this.rateLimited && Date.now() < this.rateLimitResetAt;
  }

  /** Reset rate limit state (call at start of each run) */
  resetRateLimitState(): void {
    this.rateLimited = false;
    this.rateLimitResetAt = 0;
    this.ratelimitRemaining = 600;
  }

  // ─── OAuth API ─────────────────────────────────────────────

  private async ensureToken(): Promise<string> {
    if (this.token && Date.now() < this.token.expires_at - 60_000) {
      return this.token.access_token;
    }

    const auth = Buffer.from(
      `${this.clientId}:${this.clientSecret}`,
    ).toString("base64");

    const res = await fetch("https://www.reddit.com/api/v1/access_token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": this.userAgent,
      },
      body: "grant_type=client_credentials",
    });

    if (!res.ok) {
      throw new Error(
        `[reddit-client] Token request failed: ${res.status} ${res.statusText}`,
      );
    }

    const data = (await res.json()) as {
      access_token: string;
      expires_in: number;
    };
    this.token = {
      access_token: data.access_token,
      expires_at: Date.now() + data.expires_in * 1000,
    };

    return this.token.access_token;
  }

  private async fetchViaOAuth(
    opts: FetchOptions,
  ): Promise<RedditListingResponse> {
    const token = await this.ensureToken();
    const params = new URLSearchParams({
      limit: String(opts.limit ?? 100),
      raw_json: "1",
    });
    if (opts.after) params.set("after", opts.after);
    if (opts.time && (opts.sort === "top" || opts.sort === "controversial")) {
      params.set("t", opts.time);
    }

    const url = `https://oauth.reddit.com/r/${opts.subreddit}/${opts.sort}?${params}`;

    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        "User-Agent": this.userAgent,
      },
    });

    // Track rate limit headers from Reddit
    this.updateRateLimitFromHeaders(res.headers);

    if (res.status === 429) {
      const err = new Error("Rate limited") as any;
      err.status = 429;
      throw err;
    }

    if (!res.ok) {
      throw new Error(
        `[reddit-client] OAuth ${res.status} on r/${opts.subreddit}/${opts.sort}: ${res.statusText}`,
      );
    }

    return (await res.json()) as RedditListingResponse;
  }

  private updateRateLimitFromHeaders(headers: Headers): void {
    const remaining = headers.get("x-ratelimit-remaining");
    const reset = headers.get("x-ratelimit-reset");

    if (remaining !== null) {
      this.ratelimitRemaining = parseFloat(remaining);
    }
    if (reset !== null) {
      this.ratelimitResetSeconds = parseFloat(reset);
    }

    // Proactively enter rate limit mode when we're running low
    if (this.ratelimitRemaining <= 5 && !this.rateLimited) {
      this.enterRateLimitMode();
      console.warn(
        `[reddit-client] Proactive rate limit: only ${this.ratelimitRemaining} requests left, ` +
          `switching to scraping for ${Math.ceil(this.ratelimitResetSeconds)}s`,
      );
    }
  }

  // ─── Scraping Fallback (old.reddit.com) ────────────────────

  /**
   * Fallback: fetch via old.reddit.com's public JSON endpoints.
   * These don't require OAuth but have stricter (undocumented) rate limits.
   * We add a small delay between scraping requests to be respectful.
   */
  private async fetchViaScraping(
    opts: FetchOptions,
  ): Promise<RedditListingResponse> {
    const params = new URLSearchParams({
      limit: String(opts.limit ?? 100),
      raw_json: "1",
    });
    if (opts.after) params.set("after", opts.after);
    if (opts.time && (opts.sort === "top" || opts.sort === "controversial")) {
      params.set("t", opts.time);
    }

    const url = `https://old.reddit.com/r/${opts.subreddit}/${opts.sort}.json?${params}`;

    // Small delay to avoid hammering the scraping endpoint
    await sleep(500);

    const res = await fetch(url, {
      headers: {
        "User-Agent": this.userAgent,
        Accept: "application/json",
      },
    });

    if (res.status === 429) {
      // Even scraping is rate-limited — return empty
      console.warn(
        `[reddit-client] Scraping also rate-limited for r/${opts.subreddit}/${opts.sort}`,
      );
      return { data: { children: [], after: null, before: null } };
    }

    if (!res.ok) {
      throw new Error(
        `[reddit-client] Scraping ${res.status} on r/${opts.subreddit}/${opts.sort}: ${res.statusText}`,
      );
    }

    return (await res.json()) as RedditListingResponse;
  }

  // ─── Helpers ───────────────────────────────────────────────

  private enterRateLimitMode(): void {
    this.rateLimited = true;
    // Reddit rate limit windows are typically 10 minutes (600 seconds)
    this.rateLimitResetAt =
      Date.now() + this.ratelimitResetSeconds * 1000;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
