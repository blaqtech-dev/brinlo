
import { NextResponse } from "next/server";
import { AccessToken } from "livekit-server-sdk";
import { createClient } from "@/lib/supabase/server";
import { getAccountStatus } from "@/lib/supabase/account-status";
export async function POST(
  _request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  try {
    const { roomId } = await context.params;

    // Confirm the user is authenticated.
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be logged in to join voice chat." },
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

    // Confirm the user is an active member of this room.
    const { data: membership, error: membershipError } =
      await supabase
        .from("group_study_room_members")
        .select("room_id")
        .eq("room_id", roomId)
        .eq("user_id", user.id)
        .is("left_at", null)
        .maybeSingle();

    if (membershipError || !membership) {
      return NextResponse.json(
        { error: "You are not an active member of this study room." },
        { status: 403 }
      );
    }

    // Confirm the room is still active.
    const { data: room, error: roomError } = await supabase
      .from("group_study_rooms")
      .select("id, status")
      .eq("id", roomId)
      .maybeSingle();

    if (roomError || !room || room.status !== "active") {
      return NextResponse.json(
        { error: "This study room is unavailable." },
        { status: 404 }
      );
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

    // Give this user a temporary token for this room.
    const roomName = `brinlo-study-${roomId}`;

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
    console.error("Study room voice token error:", error);

    return NextResponse.json(
      { error: "Unable to prepare voice chat." },
      { status: 500 }
    );
  }
}
