import { Suspense } from "react";
import { getFeed, searchFeed, getIndustries } from "@/lib/api";
import { ClusterCard } from "@/components/ClusterCard";
import { SearchBar } from "@/components/SearchBar";
import { SortControls } from "@/components/SortControls";
import { IndustryFilter } from "@/components/IndustryFilter";
import { Pagination } from "@/components/Pagination";

interface PageProps {
  searchParams: {
    sort?: string;
    page?: string;
    q?: string;
    industry?: string;
  };
}

async function FeedContent({ searchParams }: PageProps) {
  const sort = searchParams.sort || "trending";
  const page = parseInt(searchParams.page || "1", 10);
  const query = searchParams.q || "";
  const industry = searchParams.industry || "";
  const limit = 20;

  let industries: string[] = [];
  try {
    const industriesResponse = await getIndustries();
    industries = industriesResponse.industries;
  } catch {
    // API might not be available yet
  }

  // If searching, use search endpoint
  if (query) {
    try {
      const searchResults = await searchFeed(query);
      return (
        <>
          <div className="mb-6">
            <SearchBar initialQuery={query} />
          </div>
          <p className="mb-4 text-sm text-gray-500">
            {searchResults.clusters.length} result(s) for &ldquo;{query}&rdquo;
          </p>
          {searchResults.clusters.length === 0 ? (
            <EmptyState message="No clusters match your search." />
          ) : (
            <div className="grid gap-4 sm:grid-cols-1 lg:grid-cols-2">
              {searchResults.clusters.map((cluster) => (
                <ClusterCard key={cluster.id} cluster={cluster} />
              ))}
            </div>
          )}
        </>
      );
    } catch {
      return <ErrorState />;
    }
  }

  // Normal feed
  try {
    const feed = await getFeed({
      sort,
      page,
      limit,
      industry: industry || undefined,
    });
    return (
      <>
        <div className="mb-6">
          <SearchBar />
        </div>

        <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <SortControls currentSort={sort} />
          {industries.length > 0 && (
            <div className="max-w-xl overflow-x-auto">
              <IndustryFilter
                industries={industries}
                currentIndustry={industry || null}
              />
            </div>
          )}
        </div>

        {feed.clusters.length === 0 ? (
          <EmptyState message="No problem clusters yet. Data is being collected — check back soon!" />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-1 lg:grid-cols-2">
              {feed.clusters.map((cluster) => (
                <ClusterCard key={cluster.id} cluster={cluster} />
              ))}
            </div>
            <Pagination
              page={feed.page}
              total={feed.total}
              limit={feed.limit}
            />
          </>
        )}
      </>
    );
  } catch {
    return <ErrorState />;
  }
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 py-20 text-center">
      <div className="mb-4 text-4xl">🔍</div>
      <p className="text-gray-500">{message}</p>
    </div>
  );
}

function ErrorState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-red-200 bg-red-50 py-20 text-center">
      <div className="mb-4 text-4xl">⚠️</div>
      <p className="font-medium text-red-700">Unable to load feed</p>
      <p className="mt-1 text-sm text-red-500">
        Make sure the API server is running at{" "}
        {process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}
      </p>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="space-y-4">
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="animate-pulse rounded-xl border border-gray-200 bg-white p-5"
        >
          <div className="mb-3 h-5 w-3/4 rounded bg-gray-200" />
          <div className="mb-2 h-4 w-full rounded bg-gray-100" />
          <div className="h-4 w-1/2 rounded bg-gray-100" />
        </div>
      ))}
    </div>
  );
}

export default function FeedPage({ searchParams }: PageProps) {
  return (
    <div>
      <div className="mb-8">
        <h1 className="mb-2 text-3xl font-bold text-gray-900">Problem Feed</h1>
        <p className="text-gray-500">
          Real problems extracted from public discussions, clustered by AI
        </p>
      </div>

      <Suspense fallback={<LoadingState />}>
        <FeedContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
