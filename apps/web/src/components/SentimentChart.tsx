"use client";

import type { ChartResponse } from "@soluva/types";
import { useEffect, useState } from "react";

interface SentimentChartProps {
  clusterId: string;
}

const sentimentColors = {
  positive: { bg: "bg-green-400", label: "Positive" },
  negative: { bg: "bg-red-400", label: "Negative" },
  neutral: { bg: "bg-gray-300", label: "Neutral" },
};

export function SentimentChart({ clusterId }: SentimentChartProps) {
  const [data, setData] = useState<ChartResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
    fetch(`${apiUrl}/clusters/${clusterId}/chart?days=30`)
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
        <div className="h-48 rounded bg-gray-100" />
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-6">
      <h3 className="mb-4 text-sm font-semibold text-gray-900">
        Sentiment Breakdown
      </h3>

      {/* Stacked bar for overall breakdown */}
      {data.sentimentOverTime.length > 0 ? (
        <>
          {(() => {
            const totals = data.sentimentOverTime.reduce(
              (acc, d) => ({
                positive: acc.positive + d.positive,
                negative: acc.negative + d.negative,
                neutral: acc.neutral + d.neutral,
              }),
              { positive: 0, negative: 0, neutral: 0 },
            );
            const total =
              totals.positive + totals.negative + totals.neutral || 1;

            return (
              <div>
                <div className="mb-3 flex h-6 overflow-hidden rounded-full">
                  {totals.positive > 0 && (
                    <div
                      className="bg-green-400 transition-all"
                      style={{
                        width: `${(totals.positive / total) * 100}%`,
                      }}
                    />
                  )}
                  {totals.neutral > 0 && (
                    <div
                      className="bg-gray-300 transition-all"
                      style={{
                        width: `${(totals.neutral / total) * 100}%`,
                      }}
                    />
                  )}
                  {totals.negative > 0 && (
                    <div
                      className="bg-red-400 transition-all"
                      style={{
                        width: `${(totals.negative / total) * 100}%`,
                      }}
                    />
                  )}
                </div>

                <div className="flex gap-4 text-xs">
                  {(
                    Object.entries(sentimentColors) as [
                      keyof typeof sentimentColors,
                      (typeof sentimentColors)[keyof typeof sentimentColors],
                    ][]
                  ).map(([key, config]) => (
                    <div key={key} className="flex items-center gap-1.5">
                      <div
                        className={`h-2.5 w-2.5 rounded-full ${config.bg}`}
                      />
                      <span className="text-gray-600">
                        {config.label}: {totals[key]} (
                        {Math.round((totals[key] / total) * 100)}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </>
      ) : (
        <div className="flex h-20 items-center justify-center text-sm text-gray-400">
          No sentiment data yet
        </div>
      )}
    </div>
  );
}
