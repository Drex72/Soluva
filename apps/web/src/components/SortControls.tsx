"use client";

import { useRouter, useSearchParams } from "next/navigation";

interface SortControlsProps {
  currentSort: string;
}

export function SortControls({ currentSort }: SortControlsProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const handleSort = (sort: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("sort", sort);
    params.delete("page");
    router.push(`/?${params.toString()}`);
  };

  return (
    <div className="flex gap-1 rounded-lg bg-gray-100 p-1">
      <button
        onClick={() => handleSort("trending")}
        className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
          currentSort === "trending"
            ? "bg-white text-gray-900 shadow-sm"
            : "text-gray-500 hover:text-gray-700"
        }`}
      >
        🔥 Trending
      </button>
      <button
        onClick={() => handleSort("recent")}
        className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
          currentSort === "recent"
            ? "bg-white text-gray-900 shadow-sm"
            : "text-gray-500 hover:text-gray-700"
        }`}
      >
        🕐 Recent
      </button>
    </div>
  );
}
