
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Gamepad2,
  Users,
  Crown,
  Mic,
  MicOff,
  Loader2,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  Play,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";


type LobbyGame = {
  id: string;
  room_code: string;
  host_user_id: string;
  status: string;
  voice_enabled: boolean;
  question_count: number;
  generation_status: string;
};

type LobbyPlayer = {
  id: string;
  user_id: string;
  joined_at: string;
};

export default function GameLobbyPage() {
  const params = useParams<{ gameId: string }>();
  const gameId = params.gameId;
  const router = useRouter();

  const supabase = useMemo(() => createClient(), []);

  const [game, setGame] = useState<LobbyGame | null>(null);
  const [players, setPlayers] = useState<LobbyPlayer[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [startError, setStartError] = useState("");

  const loadLobby = useCallback(async () => {
    setError("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setError("Please sign in again to access this game.");
      setLoading(false);
      return;
    }

    setCurrentUserId(user.id);

    const { data: gameData, error: gameError } = await supabase
      .from("arena_games")
      .select(
        "id, room_code, host_user_id, status, voice_enabled, question_count, generation_status"
      )
      .eq("id", gameId)
      .single();

    if (gameError || !gameData) {
      setError("Unable to find this game or access its lobby.");
      setLoading(false);
      return;
    }

    const { data: playerData, error: playersError } = await supabase
      .from("arena_players")
      .select("id, user_id, joined_at")
      .eq("game_id", gameId)
      .order("joined_at", { ascending: true });

    if (playersError) {
      setError("Unable to load the players in this game.");
      setLoading(false);
      return;
    }

    setGame(gameData);
    setPlayers(playerData ?? []);
    setLoading(false);
  }, [gameId, supabase]);

  // Load lobby and listen for live updates.
  useEffect(() => {
    void loadLobby();

    const channel = supabase
      .channel(`arena-lobby-${gameId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "arena_players",
          filter: `game_id=eq.${gameId}`,
        },
        () => {
          void loadLobby();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "arena_games",
          filter: `id=eq.${gameId}`,
        },
        () => {
          void loadLobby();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [gameId, loadLobby, supabase]);

  // Automatically redirect every participant when the game becomes active.
  useEffect(() => {
    if (game?.status === "active") {
      router.replace(`/game-arena/${gameId}/play`);
    }
  }, [game?.status, gameId, router]);

  const startGame = async () => {
    if (!game || starting) return;

    setStartError("");
    setStarting(true);

    try {
      const { data, error: rpcError } = await supabase.rpc(
        "start_arena_game",
        {
          p_game_id: game.id,
        }
      );

      if (rpcError) {
        throw rpcError;
      }

      if (!data?.success) {
        throw new Error("Unable to start the game. Please try again.");
      }

      // Navigate the host immediately.
      router.replace(`/game-arena/${game.id}/play`);
    } catch (err) {
      console.error("Start game error:", err);

      setStartError(
        err instanceof Error
          ? err.message
          : "Something went wrong while starting the game."
      );

      setStarting(false);
    }
  };

  if (loading) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="animate-spin text-[#302B85]" size={32} />
      </main>
    );
  }

  if (error || !game) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-12">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
          <AlertCircle className="mb-3 text-red-600" size={25} />
          <p className="font-semibold text-red-800">
            {error || "Game not found."}
          </p>

          <Link
            href="/game-arena"
            className="mt-5 inline-block text-sm font-semibold text-[#302B85]"
          >
            Back to Game Arena
          </Link>
        </div>
      </main>
    );
  }

  const isHost = currentUserId === game.host_user_id;

  const joinedPlayers = players.filter(
    (player) => player.user_id !== game.host_user_id
  );

  const totalPlayers = joinedPlayers.length + 1;

  const canStart =
    isHost &&
    game.status === "waiting" &&
    game.generation_status === "completed" &&
    joinedPlayers.length >= 1 &&
    !starting;

  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-9 sm:px-8">
      <div className="mb-8">
        <Link
          href="/game-arena"
          className="text-sm font-semibold text-[#302B85] hover:underline"
        >
          ← Back to Game Arena
        </Link>

        <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#302B85]/10 px-3 py-1.5 text-xs font-semibold text-[#302B85]">
          <Gamepad2 size={15} />
          BRINLO Game Arena
        </div>

        <h1 className="mt-3 text-3xl font-bold text-gray-900">
          Game lobby
        </h1>

        <p className="mt-2 text-sm text-gray-500">
          Invite your friends and get ready to compete.
        </p>
      </div>

      <section className="mb-6 rounded-2xl bg-[#302B85] p-6 text-white sm:p-8">
        <p className="text-sm text-white/70">Room code</p>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
          <span className="text-3xl font-bold tracking-[0.25em] sm:text-4xl">
            {game.room_code}
          </span>

          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(game.room_code);
            }}
            className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#302B85] hover:bg-gray-100"
          >
            Copy code
          </button>
        </div>

        <div className="mt-6 flex flex-wrap gap-5 text-sm text-white/80">
          <span>{game.question_count} questions</span>
          <span>
            {game.voice_enabled
              ? "Voice chat enabled"
              : "Voice chat disabled"}
          </span>
          <span className="capitalize">Status: {game.status}</span>
        </div>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-7">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-gray-900">
              Players in the lobby
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Waiting for everyone to get ready.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-indigo-50 px-4 py-2 text-sm font-semibold text-[#302B85]">
            <Users size={18} />
            {totalPlayers} {totalPlayers === 1 ? "player" : "players"}
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-3 rounded-xl border border-[#302B85]/20 bg-[#302B85]/5 p-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#302B85] text-white">
              <Crown size={21} />
            </div>

            <div className="min-w-0 flex-1">
              <p className="font-semibold text-gray-900">
                {isHost ? "You (Host)" : "Game Host"}
              </p>
              <p className="text-xs text-gray-500">Room creator</p>
            </div>

            <CheckCircle2 className="text-green-600" size={20} />
          </div>

          {joinedPlayers.map((player, index) => (
            <div
              key={player.id}
              className="flex items-center gap-3 rounded-xl border border-gray-200 p-4"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-50 font-bold text-[#302B85]">
                {index + 1}
              </div>

              <div className="min-w-0 flex-1">
                <p className="font-semibold text-gray-900">
                  {player.user_id === currentUserId
                    ? "You"
                    : `Player ${index + 1}`}
                </p>

                <p className="text-xs text-gray-500">
                  Joined the lobby
                </p>
              </div>

              <CheckCircle2 className="text-green-600" size={20} />
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-5">
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <span className="h-2 w-2 animate-pulse rounded-full bg-green-500" />
            Live lobby updates enabled
          </div>

          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadLobby();
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw size={15} />
            Refresh players
          </button>
        </div>
      </section>




      {game.status === "waiting" && (
        <section className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
          <h2 className="font-bold text-amber-900">
            {isHost ? "Ready to start?" : "Waiting for the host"}
          </h2>

          <p className="mt-2 text-sm text-amber-800">
            {isHost
              ? joinedPlayers.length === 0
                ? "Share your room code. At least one other player must join before you can start."
                : game.generation_status !== "completed"
                  ? "Your questions are still being prepared. You can start once generation is complete."
                  : "Everyone is in place. You can now start the competition."
              : "You have joined successfully. Wait for the host to start the competition."}
          </p>

          {isHost && (
            <>
              {startError && (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  <AlertCircle size={18} className="mt-0.5 shrink-0" />
                  <span>{startError}</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => void startGame()}
                disabled={!canStart}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#302B85] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#25216b] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                {starting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Starting game...
                  </>
                ) : (
                  <>
                    <Play size={18} />
                    Start Game
                  </>
                )}
              </button>
            </>
          )}
        </section>
      )}

      {game.status === "active" && (
        <section className="mt-6 rounded-2xl border border-green-200 bg-green-50 p-5">
          <div className="flex items-center gap-2 font-semibold text-green-800">
            <CheckCircle2 size={20} />
            Game started successfully!
          </div>

          <p className="mt-2 text-sm text-green-700">
            Taking you to the competition...
          </p>
        </section>
      )}
    </main>
  );
}
