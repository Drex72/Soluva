"use client";

import { useEffect, useState } from "react";
import type { ChartResponse } from "@soluva/types";

interface VolumeChartProps {
  clusterId: string;
}

export function VolumeChart({ clusterId }: VolumeChartProps) {
  const [data, setData] = useState<ChartResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState(30);

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
    fetch(`${apiUrl}/clusters/${clusterId}/chart?days=${days}`)
      .then((res) => res.json())
      .then((d) => {
        setData(d as ChartResponse);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [clusterId, days]);

  if (loading) {
    return (
      <div className="animate-pulse rounded-xl border border-gray-200 bg-white p-6">
        <div className="mb-4 h-5 w-40 rounded bg-gray-200" />
        <div className="h-48 rounded bg-gray-100" />
      </div>
    );
  }

  if (!data) return null;

  const maxCount = Math.max(...data.volumeOverTime.map((d) => d.count), 1);

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-6">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-900">
          Problem Volume Over Time
        </h3>
        <div className="flex gap-1 rounded-lg bg-gray-100 p-0.5">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                days === d
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {d}d
            </button>
          ))}
        </div>
      </div>

      {data.volumeOverTime.length === 0 ? (
        <div className="flex h-48 items-center justify-center text-sm text-gray-400">
          No data yet for this period
        </div>
      ) : (
        <div className="flex h-48 items-end gap-1">
          {data.volumeOverTime.map((point) => (
            <div
              key={point.date}
              className="group relative flex-1"
              title={`${point.date}: ${point.count} problems`}
            >
              <div
                className="w-full rounded-t bg-soluva-400 transition-colors group-hover:bg-soluva-600"
                style={{
                  height: `${(point.count / maxCount) * 100}%`,
                  minHeight: point.count > 0 ? "4px" : "0",
                }}
              />
              <div className="pointer-events-none absolute -top-8 left-1/2 hidden -translate-x-1/2 rounded bg-gray-900 px-2 py-1 text-xs text-white group-hover:block">
                {point.count}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
