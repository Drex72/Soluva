"use client";

import type { ChartResponse } from "@soluva/types";
import { useEffect, useState } from "react";

interface SourceBreakdownProps {
  clusterId: string;
}

const sourceColors: Record<string, string> = {
  reddit: "bg-orange-400",
  quora: "bg-red-400",
  blog: "bg-blue-400",
  forum: "bg-purple-400",
};

export function SourceBreakdown({ clusterId }: SourceBreakdownProps) {
  const [data, setData] = useState<ChartResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
    fetch(`${apiUrl}/clusters/${clusterId}/chart?days=365`)
      .then((res) => res.json())
      .then((d) => {
        setData(d as ChartResponse);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [clusterId]);

  if (loading) {
    return (
      <div className="animate-pulse rounded-xl border border-gray-200 bg-white p-6">
        <div className="mb-4 h-5 w-40 rounded bg-gray-200" />
        <div className="h-24 rounded bg-gray-100" />
      </div>
    );
  }

  if (!data || data.sourceBreakdown.length === 0) return null;

  const total = data.sourceBreakdown.reduce((sum, s) => sum + s.count, 0) || 1;

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-6">
      <h3 className="mb-4 text-sm font-semibold text-gray-900">Sources</h3>

      <div className="space-y-3">
        {data.sourceBreakdown.map((item) => (
          <div key={item.source}>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium capitalize text-gray-700">
                {item.source}
              </span>
              <span className="text-gray-500">
                {item.count} ({Math.round((item.count / total) * 100)}%)
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-gray-100">
              <div
                className={`h-full rounded-full transition-all ${
                  sourceColors[item.source] || "bg-gray-400"
                }`}
                style={{ width: `${(item.count / total) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
