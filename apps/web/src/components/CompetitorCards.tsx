"use client";
import type { ClusterCompetitorResponse } from "@soluva/types";

interface CompetitorCardsProps {
  competitors: ClusterCompetitorResponse[];
}

export function CompetitorCards({ competitors }: CompetitorCardsProps) {
  if (competitors.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 py-8 text-center">
        <div className="mb-2 text-2xl">🔍</div>
        <p className="text-sm text-gray-500">
          No competitors discovered yet. They&apos;ll appear after the next
          discovery cycle.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {competitors.map((comp) => {
        const domain = extractDomain(comp.url);
        return (
          <a
            key={comp.id}
            href={comp.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group rounded-xl border border-gray-200 bg-white p-4 transition-all hover:border-soluva-300 hover:shadow-md"
          >
            <div className="mb-3 flex items-center gap-3">
              {comp.logoUrl ? (
                <img
                  src={comp.logoUrl}
                  alt={comp.name}
                  className="h-8 w-8 rounded-lg object-contain"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = "none";
                  }}
                />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gray-100 text-xs font-bold text-gray-400">
                  {comp.name.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h4 className="truncate text-sm font-semibold text-gray-900 group-hover:text-soluva-700">
                  {comp.name}
                </h4>
                <p className="truncate text-xs text-gray-400">{domain}</p>
              </div>
              <svg
                className="h-4 w-4 flex-shrink-0 text-gray-300 transition-colors group-hover:text-soluva-500"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                />
              </svg>
            </div>
            <p className="text-xs leading-relaxed text-gray-600 line-clamp-3">
              {comp.description}
            </p>
          </a>
        );
      })}
    </div>
  );
}

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
