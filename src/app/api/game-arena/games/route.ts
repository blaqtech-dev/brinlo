
import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { getAccountStatus } from "@/lib/supabase/account-status";

type CreateGameBody = {
  sourceType: "pdf" | "notes";
  sourceId: string;
  questionCount: 15 | 20;
  voiceEnabled: boolean;
};

type ArenaGame = {
  id: string;
  room_code: string;
  source_type: string;
  source_id: string;
  question_count: number;
  voice_enabled: boolean;
  status: string;
  created_at: string;
};

type CreateGameResult = {
  allowed: boolean;
  reason?: string;
  used?: number;
  limit?: number | null;
  plan_code?: string;
  game?: ArenaGame;
};

function generateRoomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(6);

  return Array.from(bytes)
    .map((byte) => alphabet[byte % alphabet.length])
    .join("");
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please sign in to create a game." },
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

    const body = (await request.json()) as CreateGameBody;

    const { sourceType, sourceId, questionCount, voiceEnabled } = body;

    if (
      !["pdf", "notes"].includes(sourceType) ||
      typeof sourceId !== "string" ||
      !sourceId.trim() ||
      ![15, 20].includes(questionCount) ||
      typeof voiceEnabled !== "boolean"
    ) {
      return NextResponse.json(
        { error: "Please provide valid game settings." },
        { status: 400 }
      );
    }

    // Verify that the selected material belongs to the host.
    if (sourceType === "pdf") {
      const { data: document, error } = await supabase
        .from("documents")
        .select("id")
        .eq("id", sourceId)
        .eq("user_id", user.id)
        .eq("processing_status", "completed")
        .maybeSingle();

      if (error || !document) {
        return NextResponse.json(
          {
            error:
              "The selected PDF is unavailable or has not been processed.",
          },
          { status: 400 }
        );
      }
    }

    if (sourceType === "notes") {
      const { data: collection, error: collectionError } =
        await supabase
          .from("note_collections")
          .select("id")
          .eq("id", sourceId)
          .eq("user_id", user.id)
          .maybeSingle();

      if (collectionError || !collection) {
        return NextResponse.json(
          { error: "The selected notes collection was not found." },
          { status: 400 }
        );
      }

      const { count, error: filesError } = await supabase
        .from("note_files")
        .select("id", { count: "exact", head: true })
        .eq("collection_id", sourceId)
        .eq("user_id", user.id)
        .eq("processing_status", "completed");

      if (filesError || !count) {
        return NextResponse.json(
          {
            error:
              "This collection has no successfully processed note files.",
          },
          { status: 400 }
        );
      }
    }

    // Create the game through the secure database function.
    // The function checks the user's monthly hosting allowance.
    let game: ArenaGame | null = null;
    let creationError: string | null = null;

    for (let attempt = 0; attempt < 5; attempt++) {
      const roomCode = generateRoomCode();

      const { data, error } = await supabase.rpc(
        "create_arena_game_with_host_limit",
        {
          p_room_code: roomCode,
          p_source_type: sourceType,
          p_source_id: sourceId,
          p_question_count: questionCount,
          p_voice_enabled: voiceEnabled,
        }
      );

      if (error) {
        creationError = error.message;

        // Retry only if the room code already exists.
        if (error.code === "23505") {
          continue;
        }

        break;
      }

      const result = data as CreateGameResult;

      // Monthly hosting allowance has been reached.
      if (!result.allowed) {
        return NextResponse.json(
          {
            error:
              "You've reached your monthly Game Arena hosting limit.",
            code: "ARENA_HOSTING_MONTHLY_LIMIT_REACHED",
            used: result.used,
            limit: result.limit,
            planCode: result.plan_code,
            upgradeUrl: "/pricing",
            upgradeRequired: result.plan_code !== "pro",
          },
          { status: 429 }
        );
      }

      if (result.game) {
        game = result.game;
        break;
      }

      creationError = "The database did not return the created game.";
      break;
    }

    if (!game) {
      console.error("Arena game creation error:", creationError);

      return NextResponse.json(
        {
          error: "Unable to create the game. Please try again.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Game created successfully.",
      game,
    });
  } catch (error) {
    console.error("Arena game creation error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Something went wrong while creating the game.",
      },
      { status: 500 }
    );
  }
}
