export type SoluvaMediumTypes = "reddit" | "quora" | "blog" | "forum";

export interface SoluvaPost {
  id?: string;
  title: string;
  type: SoluvaMediumTypes;
  body: string | null;
  author: string;
  score: number;
  url: string;
  source: SoluvaMediumTypes;
  sourceCreatedAt: Date;
  ingestedAt: Date;
  processed: boolean;
  processedAt?: Date;
  commentsCount?: number;
  sharesCount?: number;
  likesCount?: number;
  savesCount?: number;
  metadata: Record<string, any>;
}

export interface SoluvaProblem {
  id: string;
  postId: string;
  source: SoluvaMediumTypes;
  sourceCreatedAt: Date;
  rawText: string;
  embedding: number[];
  industry: string;
  sentiment: "positive" | "negative" | "neutral";
  sourceUrl?: string;
  commentsCount?: number;
  sharesCount?: number;
  likesCount?: number;
  savesCount?: number;
  clusterIds: string[];
  createdAt: Date;
}

export interface SoluvaCluster {
  id: string;
  name: string;
  description: string;
  centroidEmbedding: number[];
  problemCount: number;
  topIndustries: string[];
  lastRegeneratedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface ClusterProblem {
  clusterId: string;
  problemId: string;
  addedAt: Date;
}

export interface ClusterCompetitor {
  id: string;
  clusterId: string;
  name: string;
  url: string;
  description: string;
  logoUrl?: string;
  source: string;
  discoveredAt: Date;
}

// Queue message types
export interface RawPostMessage {
  post: SoluvaPost;
  retryCount?: number;
}

export interface ExtractedProblemMessage {
  problem: Omit<SoluvaProblem, "id" | "clusterIds" | "createdAt">;
  postId: string;
  retryCount?: number;
}

export interface ClusterUpdateMessage {
  clusterId: string;
  problemId: string;
  action: "added" | "created" | "regenerated";
}

export interface CompetitorUpdateMessage {
  clusterId: string;
  competitors: Array<{
    name: string;
    url: string;
    description: string;
    logoUrl?: string;
    source: string;
  }>;
}

// API response types
export interface FeedCluster {
  id: string;
  name: string;
  description: string;
  problemCount: number;
  topIndustries: string[];
  createdAt: string;
  updatedAt: string;
}

export interface FeedResponse {
  clusters: FeedCluster[];
  page: number;
  limit: number;
  total: number;
}

export interface ClusterDetailResponse {
  id: string;
  name: string;
  description: string;
  problemCount: number;
  topIndustries: string[];
  lastRegeneratedAt: string;
  createdAt: string;
  updatedAt: string;
  problems: ClusterDetailProblem[];
  competitors: ClusterCompetitorResponse[];
  metrics: ClusterMetrics;
}

export interface ClusterMetrics {
  avgSentiment: number;
  sentimentBreakdown: { positive: number; negative: number; neutral: number };
  sourceBreakdown: Record<string, number>;
  weeklyVelocity: number;
  totalEngagement: number;
}

export interface ClusterCompetitorResponse {
  id: string;
  name: string;
  url: string;
  description: string;
  logoUrl?: string;
  source: string;
  discoveredAt: string;
}

export interface ClusterDetailProblem {
  id: string;
  rawText: string;
  source: SoluvaMediumTypes;
  sourceCreatedAt: string;
  sentiment: string;
  industry: string;
  postId: string;
  sourceUrl?: string;
  commentsCount?: number;
  sharesCount?: number;
  likesCount?: number;
  savesCount?: number;
}

export interface PaginatedProblemsResponse {
  problems: ClusterDetailProblem[];
  page: number;
  limit: number;
  total: number;
}

export interface ChartDataPoint {
  date: string;
  count: number;
}

export interface ChartResponse {
  volumeOverTime: ChartDataPoint[];
  sentimentOverTime: Array<{
    date: string;
    positive: number;
    negative: number;
    neutral: number;
  }>;
  sourceBreakdown: Array<{ source: string; count: number }>;
}

export interface SearchResponse {
  clusters: FeedCluster[];
}

export interface IndustryResponse {
  industries: string[];
}
