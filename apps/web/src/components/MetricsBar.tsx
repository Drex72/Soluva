import type { ClusterMetrics } from "@soluva/types";

interface MetricsBarProps {
  metrics: ClusterMetrics;
  problemCount: number;
}

export function MetricsBar({ metrics, problemCount }: MetricsBarProps) {
  const velocityLevel =
    metrics.weeklyVelocity >= 10
      ? { label: "High velocity", color: "bg-red-100 text-red-700", icon: "🔥" }
      : metrics.weeklyVelocity >= 3
        ? { label: "Growing", color: "bg-amber-100 text-amber-700", icon: "📈" }
        : { label: "Steady", color: "bg-blue-100 text-blue-700", icon: "➡️" };

  const sentimentLabel =
    metrics.avgSentiment < -0.3
      ? { label: "Mostly Negative", color: "text-red-600" }
      : metrics.avgSentiment > 0.3
        ? { label: "Mostly Positive", color: "text-green-600" }
        : { label: "Mixed", color: "text-gray-600" };

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <p className="mb-1 text-xs font-medium text-gray-500">Total Problems</p>
        <p className="text-2xl font-bold text-gray-900">{problemCount}</p>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <p className="mb-1 text-xs font-medium text-gray-500">
          Weekly Velocity
        </p>
        <div className="flex items-center gap-2">
          <p className="text-2xl font-bold text-gray-900">
            {metrics.weeklyVelocity}
          </p>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${velocityLevel.color}`}
          >
            {velocityLevel.icon} {velocityLevel.label}
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <p className="mb-1 text-xs font-medium text-gray-500">Sentiment</p>
        <p className={`text-lg font-bold ${sentimentLabel.color}`}>
          {sentimentLabel.label}
        </p>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <p className="mb-1 text-xs font-medium text-gray-500">
          Total Engagement
        </p>
        <p className="text-2xl font-bold text-gray-900">
          {formatEngagement(metrics.totalEngagement)}
        </p>
      </div>
    </div>
  );
}

function formatEngagement(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return n.toString();
}
