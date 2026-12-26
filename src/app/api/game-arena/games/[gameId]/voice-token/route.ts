
import { NextResponse } from "next/server";
import { getAccountStatus } from "@/lib/supabase/account-status";
import { AccessToken } from "livekit-server-sdk";
import { createClient } from "@/lib/supabase/server";

export async function POST(
  _request: Request,
  context: { params: Promise<{ gameId: string }> }
) {
  try {
    const { gameId } = await context.params;

    const supabase = await createClient();

    // Confirm the user is authenticated.
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be logged in to join game voice chat." },
        { status: 401 }
      );
    }

    let accountStatus;

try {
  accountStatus = await getAccountStatus(user.id);
} catch {
  return NextResponse.json(
    { error: "Unable to verify account status." },
    { status: 503 }
  );
}

if (accountStatus === "suspended") {
  return NextResponse.json(
    { error: "Your account is temporarily suspended." },
    { status: 403 }
  );
}

    // Confirm the game exists and is available.
    const { data: game, error: gameError } = await supabase
      .from("arena_games")
      .select("id, status, host_user_id")
      .eq("id", gameId)
      .maybeSingle();

    if (gameError || !game) {
      return NextResponse.json(
        { error: "This game could not be found." },
        { status: 404 }
      );
    }

    // Voice is available in the lobby and during gameplay.
    if (!["waiting", "active"].includes(game.status)) {
      return NextResponse.json(
        { error: "Voice chat is unavailable for this game." },
        { status: 400 }
      );
    }

    // The host can join the voice room before the game starts.
    const isHost = game.host_user_id === user.id;

    // Other users must be registered, non-forfeited players.
    if (!isHost) {
      const { data: player, error: playerError } = await supabase
        .from("arena_players")
        .select("id")
        .eq("game_id", gameId)
        .eq("user_id", user.id)
        .is("forfeited_at", null)
        .maybeSingle();

      if (playerError || !player) {
        return NextResponse.json(
          { error: "You are not an eligible player in this game." },
          { status: 403 }
        );
      }
    }

    // Read LiveKit credentials on the server only.
    const livekitUrl = process.env.LIVEKIT_URL;
    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;

    if (!livekitUrl || !apiKey || !apiSecret) {
      return NextResponse.json(
        { error: "Voice chat is not configured yet." },
        { status: 500 }
      );
    }

    // Every participant in this game joins the same voice room.
    const roomName = `brinlo-game-${gameId}`;

    const accessToken = new AccessToken(apiKey, apiSecret, {
      identity: user.id,
      ttl: "1h",
    });

    accessToken.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    const token = await accessToken.toJwt();

    return NextResponse.json({
      token,
      serverUrl: livekitUrl,
      roomName,
    });
  } catch (error) {
    console.error("Game Arena voice token error:", error);

    return NextResponse.json(
      { error: "Unable to prepare game voice chat." },
      { status: 500 }
    );
  }
}
