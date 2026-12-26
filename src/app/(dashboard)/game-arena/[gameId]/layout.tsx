
import { Suspense, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";
import GameArenaVoice from "@/components/game-arena/game-arena-voice";

type GameLayoutProps = {
  children: ReactNode;
  params: Promise<{ gameId: string }>;
};

async function GameVoiceSection({ gameId }: { gameId: string }) {
  const supabase = await createClient();

  const { data: game } = await supabase
    .from("arena_games")
    .select("voice_enabled")
    .eq("id", gameId)
    .maybeSingle();

  if (!game?.voice_enabled) {
    return null;
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-5 pb-9 sm:px-8">
      <GameArenaVoice gameId={gameId} />
    </div>
  );
}

export default async function GameLayout({
  children,
  params,
}: GameLayoutProps) {
  const { gameId } = await params;

  return (
    <>
      {children}

      <Suspense fallback={null}>
        <GameVoiceSection gameId={gameId} />
      </Suspense>
    </>
  );
}
