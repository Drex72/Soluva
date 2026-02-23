import type {
  FeedResponse,
  SearchResponse,
  ClusterDetailResponse,
  IndustryResponse,
  PaginatedProblemsResponse,
  ChartResponse,
} from "@soluva/types";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

async function fetcher<T>(url: string): Promise<T> {
  const res = await fetch(url, { next: { revalidate: 60 } });
  if (!res.ok) {
    throw new Error(`API error: ${res.status} ${res.statusText}`);
  }
  return res.json();
}

export async function getFeed(params: {
  sort?: string;
  page?: number;
  limit?: number;
  industry?: string;
}): Promise<FeedResponse> {
  const searchParams = new URLSearchParams();
  if (params.sort) searchParams.set("sort", params.sort);
  if (params.page) searchParams.set("page", params.page.toString());
  if (params.limit) searchParams.set("limit", params.limit.toString());
  if (params.industry) searchParams.set("industry", params.industry);
  return fetcher<FeedResponse>(`${API_URL}/feed?${searchParams.toString()}`);
}

export async function searchFeed(q: string): Promise<SearchResponse> {
  return fetcher<SearchResponse>(
    `${API_URL}/feed/search?q=${encodeURIComponent(q)}`,
  );
}

export async function getCluster(id: string): Promise<ClusterDetailResponse> {
  return fetcher<ClusterDetailResponse>(`${API_URL}/clusters/${id}`);
}

export async function getClusterProblems(
  id: string,
  page: number = 1,
  limit: number = 20,
  q?: string,
): Promise<PaginatedProblemsResponse> {
  const params = new URLSearchParams();
  params.set("page", page.toString());
  params.set("limit", limit.toString());
  if (q) params.set("q", q);
  return fetcher<PaginatedProblemsResponse>(
    `${API_URL}/clusters/${id}/problems?${params.toString()}`,
  );
}

export async function getClusterChart(
  id: string,
  days: number = 30,
): Promise<ChartResponse> {
  return fetcher<ChartResponse>(`${API_URL}/clusters/${id}/chart?days=${days}`);
}

export async function getIndustries(): Promise<IndustryResponse> {
  return fetcher<IndustryResponse>(`${API_URL}/industries`);
}
