
import { NextRequest, NextResponse } from "next/server";
import { RoomServiceClient } from "livekit-server-sdk";
import { createClient } from "@/lib/supabase/server";
import { getAccountStatus } from "@/lib/supabase/account-status";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ roomId: string }> }
) {
  try {
    const { roomId } = await params;
    const body = await request.json();

    const { action, targetUserId } = body as {
      action: "remove" | "end";
      targetUserId?: string;
    };

    if (!["remove", "end"].includes(action)) {
      return NextResponse.json(
        { error: "Invalid room management action." },
        { status: 400 }
      );
    }

    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please sign in again." },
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

    // Verify that the signed-in user is the active room host.
    const { data: hostMembership, error: hostError } = await supabase
      .from("group_study_room_members")
      .select("role")
      .eq("room_id", roomId)
      .eq("user_id", user.id)
      .is("left_at", null)
      .maybeSingle();

    if (
      hostError ||
      !hostMembership ||
      hostMembership.role !== "host"
    ) {
      return NextResponse.json(
        { error: "Only the active room host can perform this action." },
        { status: 403 }
      );
    }

    // Confirm that the room is still active.
    const { data: room, error: roomError } = await supabase
      .from("group_study_rooms")
      .select("id, status")
      .eq("id", roomId)
      .maybeSingle();

    if (roomError || !room || room.status !== "active") {
      return NextResponse.json(
        { error: "This study room is no longer active." },
        { status: 404 }
      );
    }

    const livekitUrl = process.env.LIVEKIT_URL;
    const livekitApiKey = process.env.LIVEKIT_API_KEY;
    const livekitApiSecret = process.env.LIVEKIT_API_SECRET;

    if (!livekitUrl || !livekitApiKey || !livekitApiSecret) {
      return NextResponse.json(
        { error: "Live voice service is not configured." },
        { status: 500 }
      );
    }

    const livekit = new RoomServiceClient(
      livekitUrl,
      livekitApiKey,
      livekitApiSecret
    );

    const livekitRoomName = `brinlo-study-${roomId}`;

    if (action === "remove") {
      if (!targetUserId || targetUserId === user.id) {
        return NextResponse.json(
          { error: "Choose another participant to remove." },
          { status: 400 }
        );
      }

      // Confirm the target is an active ordinary member.
      const { data: targetMember, error: targetError } = await supabase
        .from("group_study_room_members")
        .select("role")
        .eq("room_id", roomId)
        .eq("user_id", targetUserId)
        .is("left_at", null)
        .maybeSingle();

      if (
        targetError ||
        !targetMember ||
        targetMember.role !== "member"
      ) {
        return NextResponse.json(
          { error: "This participant cannot be removed." },
          { status: 404 }
        );
      }

      // Disconnect the participant from LiveKit if they are connected.
      const livekitRooms = await livekit.listRooms([livekitRoomName]);

      if (livekitRooms.length > 0) {
        const participants = await livekit.listParticipants(
          livekitRoomName
        );

        const participantIsConnected = participants.some(
          (participant) => participant.identity === targetUserId
        );

        if (participantIsConnected) {
          await livekit.removeParticipant(
            livekitRoomName,
            targetUserId
          );
        }
      }

      const { error: removeError } = await supabase.rpc(
        "remove_study_room_member",
        {
          p_room_id: roomId,
          p_user_id: targetUserId,
        }
      );

      if (removeError) {
        return NextResponse.json(
          { error: removeError.message },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        message: "Participant removed successfully.",
      });
    }

    // Host selected "end room".
    const livekitRooms = await livekit.listRooms([livekitRoomName]);

    if (livekitRooms.length > 0) {
      await livekit.deleteRoom(livekitRoomName);
    }

    const { error: endError } = await supabase.rpc(
      "end_study_room",
      {
        p_room_id: roomId,
      }
    );

    if (endError) {
      return NextResponse.json(
        { error: endError.message },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Study room ended successfully.",
    });
  } catch (error) {
    console.error("Study room management error:", error);

    return NextResponse.json(
      { error: "Something went wrong managing this study room." },
      { status: 500 }
    );
  }
}
