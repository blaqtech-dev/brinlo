
import { Suspense } from "react";
import GamePlayClient from "./game-play-client";

type PlayPageProps = {
  params: Promise<{
    gameId: string;
  }>;
};

function LoadingGame() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FAFAFC]">
      <p className="text-sm text-gray-600">Loading your game...</p>
    </main>
  );
}

async function PlayPageContent({ params }: PlayPageProps) {
  const { gameId } = await params;

  return <GamePlayClient gameId={gameId} />;
}

export default function PlayPage({ params }: PlayPageProps) {
  return (
    <Suspense fallback={<LoadingGame />}>
      <PlayPageContent params={params} />
    </Suspense>
  );
}
