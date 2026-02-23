"use client";

import { VolumeChart } from "@/components/VolumeChart";
import { SentimentChart } from "@/components/SentimentChart";
import { SourceBreakdown } from "@/components/SourceBreakdown";

interface ClusterDashboardClientProps {
  clusterId: string;
}

export function ClusterDashboardClient({
  clusterId,
}: ClusterDashboardClientProps) {
  return (
    <div className="mb-6 grid gap-4 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <VolumeChart clusterId={clusterId} />
      </div>
      <div className="space-y-4">
        <SentimentChart clusterId={clusterId} />
        <SourceBreakdown clusterId={clusterId} />
      </div>
    </div>
  );
}
