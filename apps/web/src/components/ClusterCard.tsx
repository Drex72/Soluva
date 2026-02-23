import type { FeedCluster } from "@soluva/types";
import { timeAgo, formatNumber } from "@/lib/utils";

interface ClusterCardProps {
  cluster: FeedCluster;
}

export function ClusterCard({ cluster }: ClusterCardProps) {
  return (
    <a
      href={`/clusters/${cluster.id}`}
      className="group block rounded-xl border border-gray-200 bg-white p-5 transition-all hover:border-soluva-300 hover:shadow-md"
    >
      <div className="mb-3 flex items-start justify-between">
        <h3 className="text-lg font-semibold text-gray-900 group-hover:text-soluva-700 line-clamp-2">
          {cluster.name}
        </h3>
        <span className="ml-3 flex-shrink-0 rounded-full bg-soluva-50 px-2.5 py-0.5 text-sm font-medium text-soluva-700">
          {formatNumber(cluster.problemCount)}
        </span>
      </div>

      <p className="mb-4 text-sm text-gray-600 line-clamp-2">
        {cluster.description}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {cluster.topIndustries.slice(0, 3).map((industry) => (
          <span
            key={industry}
            className="inline-flex items-center rounded-md bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600"
          >
            {industry}
          </span>
        ))}
        {cluster.topIndustries.length > 3 && (
          <span className="text-xs text-gray-400">
            +{cluster.topIndustries.length - 3} more
          </span>
        )}
        <span className="ml-auto text-xs text-gray-400">
          {timeAgo(cluster.updatedAt)}
        </span>
      </div>
    </a>
  );
}
