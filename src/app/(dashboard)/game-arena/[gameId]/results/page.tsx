
import { Suspense } from "react";
import ResultsClient from "./results-client";

type ResultsPageProps = {
  params: Promise<{
    gameId: string;
  }>;
};

function LoadingResults() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FAFAFC]">
      <p className="text-sm text-gray-600">Loading results...</p>
    </main>
  );
}

async function ResultsPageContent({ params }: ResultsPageProps) {
  const { gameId } = await params;

  return <ResultsClient gameId={gameId} />;
}

export default function ResultsPage({ params }: ResultsPageProps) {
  return (
    <Suspense fallback={<LoadingResults />}>
      <ResultsPageContent params={params} />
    </Suspense>
  );
}
