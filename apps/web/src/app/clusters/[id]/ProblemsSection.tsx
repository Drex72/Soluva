"use client";

import { useState } from "react";
import type { ClusterDetailProblem } from "@soluva/types";
import { timeAgo } from "@/lib/utils";
import { ProblemDrawer } from "@/components/ProblemDrawer";

interface ProblemsSectionProps {
  clusterId: string;
  problems: ClusterDetailProblem[];
}

const sentimentConfig: Record<string, { label: string; color: string }> = {
  negative: { label: "Negative", color: "bg-red-100 text-red-700" },
  neutral: { label: "Neutral", color: "bg-gray-100 text-gray-700" },
  positive: { label: "Positive", color: "bg-green-100 text-green-700" },
};

const sourceConfig: Record<string, { label: string; color: string }> = {
  reddit: { label: "Reddit", color: "bg-orange-100 text-orange-700" },
  quora: { label: "Quora", color: "bg-red-100 text-red-700" },
  blog: { label: "Blog", color: "bg-blue-100 text-blue-700" },
  forum: { label: "Forum", color: "bg-purple-100 text-purple-700" },
};

export function ProblemsSection({ clusterId, problems }: ProblemsSectionProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="mb-6">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-900">Recent Problems</h2>
        <button
          onClick={() => setDrawerOpen(true)}
          className="rounded-lg bg-soluva-50 px-3 py-1.5 text-sm font-medium text-soluva-700 transition-colors hover:bg-soluva-100"
        >
          View all →
        </button>
      </div>

      {problems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 py-8 text-center text-gray-500">
          No problems in this cluster yet.
        </div>
      ) : (
        <div className="space-y-3">
          {problems.slice(0, 10).map((problem) => {
            const sentiment =
              sentimentConfig[problem.sentiment] || sentimentConfig.neutral;
            const source = sourceConfig[problem.source] || sourceConfig.forum;

            return (
              <div
                key={problem.id}
                className="rounded-xl border border-gray-200 bg-white p-4 transition-colors hover:border-gray-300"
              >
                <p className="mb-3 text-gray-800">{problem.rawText}</p>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${source.color}`}
                  >
                    {source.label}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${sentiment.color}`}
                  >
                    {sentiment.label}
                  </span>
                  <span className="inline-flex items-center rounded-md bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                    {problem.industry}
                  </span>

                  {(problem.commentsCount || problem.likesCount) && (
                    <span className="text-xs text-gray-400">
                      {problem.commentsCount
                        ? `💬 ${problem.commentsCount}`
                        : ""}
                      {problem.likesCount ? ` 👍 ${problem.likesCount}` : ""}
                    </span>
                  )}

                  {problem.sourceUrl && (
                    <a
                      href={problem.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-soluva-600 hover:underline"
                    >
                      Source ↗
                    </a>
                  )}

                  <span className="ml-auto text-xs text-gray-400">
                    {timeAgo(problem.sourceCreatedAt)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ProblemDrawer
        clusterId={clusterId}
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
}
