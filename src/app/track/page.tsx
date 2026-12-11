import { Suspense } from "react";
import type { Metadata } from "next";
import { TrackView } from "@/components/track/TrackView";

export const metadata: Metadata = {
  title: "Track my booking | Janki Ghat Seva",
  robots: { index: false, follow: false },
};

export default function TrackPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Suspense fallback={null}>
        <TrackView />
      </Suspense>
    </div>
  );
}
