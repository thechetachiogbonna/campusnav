import { Suspense } from "react";
import ExploreExperience from "@/components/explore-experience";

type ExplorePageProps = {
  searchParams: Promise<{ panel?: string | string[] }>;
};

export default function ExplorePage({ searchParams }: ExplorePageProps) {
  return (
    <Suspense
      fallback={
        <main className="app-shell">
          <div className="explore-route-loading" role="status">
            Loading campus map…
          </div>
        </main>
      }
    >
      <ExploreExperience searchParams={searchParams} />
    </Suspense>
  );
}
