
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAccountStatus } from "@/lib/supabase/account-status";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    // Check authentication
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please log in to join a game." },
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

    // Read room code
    const body = await request.json();
    const roomCode = body.roomCode;

    if (
      typeof roomCode !== "string" ||
      !/^[a-zA-Z0-9]{6}$/.test(roomCode.trim())
    ) {
      return NextResponse.json(
        { error: "Enter a valid six-character room code." },
        { status: 400 }
      );
    }

    // Call the secure Supabase function
    const { data, error } = await supabase.rpc("join_arena_game", {
      p_room_code: roomCode.trim().toUpperCase(),
    });

    if (error) {
      console.error("Game join error:", error);

      return NextResponse.json(
        { error: error.message || "Unable to join this game." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: data.already_joined
        ? "You have already joined this game."
        : "You joined the game successfully.",
      game: data,
    });
  } catch (error) {
    console.error("Join game API error:", error);

    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}
