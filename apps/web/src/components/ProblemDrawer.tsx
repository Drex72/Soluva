"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import type { ClusterDetailProblem } from "@soluva/types";
import { timeAgo } from "@/lib/utils";

interface ProblemDrawerProps {
  clusterId: string;
  isOpen: boolean;
  onClose: () => void;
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

export function ProblemDrawer({
  clusterId,
  isOpen,
  onClose,
}: ProblemDrawerProps) {
  const [problems, setProblems] = useState<ClusterDetailProblem[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const limit = 20;

  const fetchProblems = useCallback(
    async (pageNum: number, query: string, append: boolean) => {
      setLoading(true);
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
      const params = new URLSearchParams();
      params.set("page", pageNum.toString());
      params.set("limit", limit.toString());
      if (query) params.set("q", query);

      try {
        const res = await fetch(
          `${apiUrl}/clusters/${clusterId}/problems?${params.toString()}`,
        );
        const data = await res.json();
        if (append) {
          setProblems((prev) => [...prev, ...data.problems]);
        } else {
          setProblems(data.problems);
        }
        setTotal(data.total);
      } catch {
        // ignore
      }
      setLoading(false);
    },
    [clusterId],
  );

  useEffect(() => {
    if (isOpen) {
      setPage(1);
      fetchProblems(1, search, false);
    }
  }, [isOpen, search, fetchProblems]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  };

  const loadMore = () => {
    const nextPage = page + 1;
    setPage(nextPage);
    fetchProblems(nextPage, search, true);
  };

  const hasMore = problems.length < total;

  // Handle scroll for infinite scroll
  const handleScroll = useCallback(() => {
    if (!scrollRef.current || loading || !hasMore) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    if (scrollHeight - scrollTop - clientHeight < 200) {
      loadMore();
    }
  }, [loading, hasMore, page]);

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/30 transition-opacity"
        onClick={onClose}
      />

      {/* Drawer */}
      <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              All Problems
            </h2>
            <p className="text-sm text-gray-500">{total} total problems</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Search */}
        <div className="border-b border-gray-100 px-6 py-3">
          <form onSubmit={handleSearch}>
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search problems..."
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm placeholder-gray-400 focus:border-soluva-400 focus:outline-none focus:ring-2 focus:ring-soluva-100"
            />
          </form>
        </div>

        {/* Problem list with scrolling */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto px-6 py-4"
        >
          {problems.length === 0 && !loading ? (
            <div className="py-12 text-center text-sm text-gray-400">
              {search ? "No problems match your search." : "No problems yet."}
            </div>
          ) : (
            <div className="space-y-3">
              {problems.map((problem) => {
                const sentiment =
                  sentimentConfig[problem.sentiment] || sentimentConfig.neutral;
                const source =
                  sourceConfig[problem.source] || sourceConfig.forum;

                return (
                  <div
                    key={problem.id}
                    className="rounded-lg border border-gray-200 p-3 transition-colors hover:border-gray-300"
                  >
                    <p className="mb-2 text-sm text-gray-800">
                      {problem.rawText}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${source.color}`}
                      >
                        {source.label}
                      </span>
                      <span
                        className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${sentiment.color}`}
                      >
                        {sentiment.label}
                      </span>
                      <span className="inline-flex items-center rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600">
                        {problem.industry}
                      </span>

                      {/* Engagement metrics */}
                      {(problem.commentsCount || problem.likesCount) && (
                        <span className="text-[10px] text-gray-400">
                          {problem.commentsCount
                            ? `💬 ${problem.commentsCount}`
                            : ""}
                          {problem.likesCount
                            ? ` 👍 ${problem.likesCount}`
                            : ""}
                        </span>
                      )}

                      {problem.sourceUrl && (
                        <a
                          href={problem.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-auto text-[10px] text-soluva-600 hover:underline"
                        >
                          Source ↗
                        </a>
                      )}

                      <span className="ml-auto text-[10px] text-gray-400">
                        {timeAgo(problem.sourceCreatedAt)}
                      </span>
                    </div>
                  </div>
                );
              })}

              {loading && (
                <div className="py-4 text-center text-sm text-gray-400">
                  Loading...
                </div>
              )}

              {!loading && hasMore && (
                <button
                  onClick={loadMore}
                  className="w-full rounded-lg border border-gray-200 py-2 text-sm text-gray-500 transition-colors hover:bg-gray-50"
                >
                  Load more
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
