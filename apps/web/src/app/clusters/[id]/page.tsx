import { Suspense } from "react";
import { getCluster } from "@/lib/api";
import { timeAgo } from "@/lib/utils";
import { notFound } from "next/navigation";
import { MetricsBar } from "@/components/MetricsBar";
import { CompetitorCards } from "@/components/CompetitorCards";
import { ClusterDashboardClient } from "./ClusterDashboardClient";
import { ProblemsSection } from "./ProblemsSection";

interface PageProps {
  params: { id: string };
}

async function ClusterContent({ id }: { id: string }) {
  let cluster;
  try {
    cluster = await getCluster(id);
  } catch {
    notFound();
  }

  if (!cluster) notFound();

  return (
    <div>
      {/* Back link */}
      <a
        href="/"
        className="mb-6 inline-flex items-center gap-1 text-sm text-gray-500 transition-colors hover:text-soluva-600"
      >
        ← Back to Feed
      </a>

      {/* Cluster Header */}
      <div className="mb-6 rounded-xl border border-gray-200 bg-white p-6">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <h1 className="mb-2 text-2xl font-bold text-gray-900 sm:text-3xl">
              {cluster.name}
            </h1>
            <p className="mb-4 text-gray-600">{cluster.description}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {cluster.topIndustries.map((industry) => (
            <span
              key={industry}
              className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600"
            >
              {industry}
            </span>
          ))}
        </div>

        <div className="mt-3 flex gap-4 text-xs text-gray-400">
          <span>Created {timeAgo(cluster.createdAt)}</span>
          <span>Updated {timeAgo(cluster.updatedAt)}</span>
          <span>Last regenerated {timeAgo(cluster.lastRegeneratedAt)}</span>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="mb-6">
        <MetricsBar
          metrics={cluster.metrics}
          problemCount={cluster.problemCount}
        />
      </div>

      {/* Charts Row (client-side) */}
      <ClusterDashboardClient clusterId={id} />

      {/* Recent Problems Preview + Drawer */}
      <ProblemsSection clusterId={id} problems={cluster.problems} />

      {/* Competitors Section */}
      <div className="mb-6">
        <h2 className="mb-3 text-lg font-semibold text-gray-900">
          Competitors & Solutions
        </h2>
        <CompetitorCards competitors={cluster.competitors} />
      </div>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="space-y-4">
      <div className="h-4 w-20 rounded bg-gray-200" />
      <div className="animate-pulse rounded-xl border border-gray-200 bg-white p-6">
        <div className="mb-3 h-8 w-3/4 rounded bg-gray-200" />
        <div className="mb-2 h-4 w-full rounded bg-gray-100" />
        <div className="h-4 w-2/3 rounded bg-gray-100" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="animate-pulse rounded-xl border border-gray-200 bg-white p-4"
          >
            <div className="mb-2 h-3 w-20 rounded bg-gray-200" />
            <div className="h-7 w-16 rounded bg-gray-100" />
          </div>
        ))}
      </div>
      {Array.from({ length: 3 }).map((_, i) => (
        <div
          key={i}
          className="animate-pulse rounded-xl border border-gray-200 bg-white p-4"
        >
          <div className="mb-2 h-4 w-full rounded bg-gray-100" />
          <div className="h-3 w-1/3 rounded bg-gray-100" />
        </div>
      ))}
    </div>
  );
}

export default function ClusterDetailPage({ params }: PageProps) {
  return (
    <Suspense fallback={<LoadingState />}>
      <ClusterContent id={params.id} />
    </Suspense>
  );
}
