"use client";

import { useRouter, useSearchParams } from "next/navigation";

interface IndustryFilterProps {
  industries: string[];
  currentIndustry: string | null;
}

export function IndustryFilter({
  industries,
  currentIndustry,
}: IndustryFilterProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const handleSelect = (industry: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (industry) {
      params.set("industry", industry);
    } else {
      params.delete("industry");
    }
    params.delete("page");
    router.push(`/?${params.toString()}`);
  };

  return (
    <div className="flex flex-wrap gap-2">
      <button
        onClick={() => handleSelect(null)}
        className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
          !currentIndustry
            ? "bg-soluva-600 text-white"
            : "bg-gray-100 text-gray-600 hover:bg-gray-200"
        }`}
      >
        All
      </button>
      {industries.map((industry) => (
        <button
          key={industry}
          onClick={() => handleSelect(industry)}
          className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
            currentIndustry === industry
              ? "bg-soluva-600 text-white"
              : "bg-gray-100 text-gray-600 hover:bg-gray-200"
          }`}
        >
          {industry}
        </button>
      ))}
    </div>
  );
}
