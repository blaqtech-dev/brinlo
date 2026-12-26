
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Users,
  ArrowLeft,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Lock,
  LogOut,
  UserX,
  DoorOpen,
  X,
} from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import StudyRoomChat from "@/components/study-rooms/study-room-chat";
import StudyRoomVoice from "@/components/study-rooms/study-room-voice";
import StudyRoomMaterials from "@/components/study-rooms/study-room-materials";

type StudyRoom = {
  id: string;
  room_code: string;
  name: string;
  created_by: string;
  status: string;
  created_at: string;
};

type RoomMember = {
  user_id: string;
  role: "host" | "member";
  joined_at: string;
};

const supabase = createClient();

export default function StudyRoomWorkspacePage() {
  const params = useParams<{ roomId: string }>();
  const router = useRouter();
  const roomId = params.roomId;

  const [room, setRoom] = useState<StudyRoom | null>(null);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [onlineMemberIds, setOnlineMemberIds] = useState<string[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [actionLoading, setActionLoading] = useState("");
  const [actionError, setActionError] = useState("");

  const loadRoom = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Please log in to access this study room.");
      }

      setCurrentUserId(user.id);

      const { data: membership, error: membershipError } =
        await supabase
          .from("group_study_room_members")
          .select("role")
          .eq("room_id", roomId)
          .eq("user_id", user.id)
          .is("left_at", null)
          .maybeSingle();

      if (membershipError) throw membershipError;

      if (!membership) {
        throw new Error(
          "You are not a member of this room. Join it using its room code first."
        );
      }

      const { data: roomData, error: roomError } = await supabase
        .from("group_study_rooms")
        .select("id, room_code, name, created_by, status, created_at")
        .eq("id", roomId)
        .maybeSingle();

      if (roomError) throw roomError;

      if (!roomData) {
        throw new Error("This study room could not be found.");
      }

      if (roomData.status !== "active") {
        throw new Error("This study room has already ended.");
      }

      const { data: memberData, error: memberError } =
        await supabase
          .from("group_study_room_members")
          .select("user_id, role, joined_at")
          .eq("room_id", roomId)
          .is("left_at", null)
          .order("joined_at", { ascending: true });

      if (memberError) throw memberError;

      setRoom(roomData as StudyRoom);
      setMembers((memberData ?? []) as RoomMember[]);
    } catch (error) {
      setRoom(null);
      setMembers([]);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to open this study room."
      );
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    if (roomId) {
      void loadRoom();
    }
  }, [roomId, loadRoom]);

  // Live room presence.
  useEffect(() => {
    if (!room || !currentUserId) return;

    const presenceChannel = supabase.channel(
      `study-room-presence-${roomId}`,
      {
        config: {
          presence: {
            key: currentUserId,
          },
        },
      }
    );

    presenceChannel.on(
      "presence",
      { event: "sync" },
      () => {
        const presenceState = presenceChannel.presenceState();
        setOnlineMemberIds(Object.keys(presenceState));
      }
    );

    presenceChannel.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        await presenceChannel.track({
          user_id: currentUserId,
          online_at: new Date().toISOString(),
        });
      }
    });

    return () => {
      void supabase.removeChannel(presenceChannel);
    };
  }, [roomId, currentUserId, room]);

  // Detect when this user is removed or the room is ended.
  useEffect(() => {
    if (!room || !currentUserId) return;

    const managementChannel = supabase
      .channel(`study-room-management-${roomId}-${currentUserId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "group_study_room_members",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const updatedMember = payload.new as {
            user_id?: string;
            left_at?: string | null;
          };

          if (
            updatedMember.user_id === currentUserId &&
            updatedMember.left_at
          ) {
            router.replace("/study-rooms");
            return;
          }

          void loadRoom();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "group_study_rooms",
          filter: `id=eq.${roomId}`,
        },
        (payload) => {
          const updatedRoom = payload.new as {
            status?: string;
          };

          if (updatedRoom.status === "ended") {
            router.replace("/study-rooms");
            return;
          }

          void loadRoom();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(managementChannel);
    };
  }, [roomId, currentUserId, room, router, loadRoom]);

  // Ordinary members leave their own room.
  const handleLeaveRoom = async () => {
    const confirmed = window.confirm(
      "Are you sure you want to leave this study room?"
    );

    if (!confirmed) return;

    setActionLoading("leave");
    setActionError("");

    try {
      const { error } = await supabase.rpc("leave_study_room", {
        p_room_id: roomId,
      });

      if (error) throw error;

      router.replace("/study-rooms");
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Unable to leave this room."
      );
      setActionLoading("");
    }
  };

  // Host removes an ordinary participant.
  const handleRemoveMember = async (targetUserId: string) => {
    const confirmed = window.confirm(
      "Are you sure you want to remove this participant from the room?"
    );

    if (!confirmed) return;

    setActionLoading(`remove-${targetUserId}`);
    setActionError("");

    try {
      const response = await fetch(
        `/api/study-rooms/${roomId}/manage`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: "remove",
            targetUserId,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to remove participant.");
      }

      await loadRoom();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Unable to remove participant."
      );
    } finally {
      setActionLoading("");
    }
  };

  // Host ends the entire room.
  const handleEndRoom = async () => {
    const confirmed = window.confirm(
      "End this study room for everyone? All participants will be disconnected."
    );

    if (!confirmed) return;

    setActionLoading("end");
    setActionError("");

    try {
      const response = await fetch(
        `/api/study-rooms/${roomId}/manage`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: "end",
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to end study room.");
      }

      router.replace("/study-rooms");
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Unable to end this room."
      );
      setActionLoading("");
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="text-center">
          <Loader2
            size={30}
            className="mx-auto animate-spin text-[#302B85]"
          />
          <p className="mt-3 text-sm text-gray-500">
            Opening your study room...
          </p>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-16 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
          <Lock size={26} />
        </div>

        <h1 className="mt-5 text-xl font-bold text-gray-900">
          Unable to access this room
        </h1>

        <p className="mt-2 text-sm leading-6 text-gray-500">
          {errorMessage || "This room is unavailable."}
        </p>

        <Link
          href="/study-rooms"
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#302B85] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#25216b]"
        >
          <ArrowLeft size={16} />
          Back to study rooms
        </Link>
      </div>
    );
  }

  const isHost = room.created_by === currentUserId;

  return (
    <div className="mx-auto max-w-7xl px-5 py-7 sm:px-8">
      <Link
        href="/study-rooms"
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-gray-500 transition hover:text-[#302B85]"
      >
        <ArrowLeft size={17} />
        Back to study rooms
      </Link>

      {/* Room header */}
      <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700">
              <span className="h-2 w-2 rounded-full bg-green-500" />
              Active study room
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-gray-900">
              {room.name}
            </h1>

            <p className="mt-2 text-sm text-gray-500">
              Room code:{" "}
              <span className="font-bold tracking-widest text-[#302B85]">
                {room.room_code}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl bg-gray-50 px-4 py-3">
              <p className="text-xs text-gray-500">Participants</p>
              <p className="mt-1 text-lg font-bold text-gray-900">
                {members.length} / 8
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadRoom()}
              disabled={loading}
              title="Refresh room"
              className="rounded-xl border border-gray-200 p-3 text-gray-600 transition hover:border-[#302B85] hover:text-[#302B85]"
            >
              <RefreshCw size={18} />
            </button>

            {isHost ? (
              <button
                type="button"
                onClick={() => void handleEndRoom()}
                disabled={!!actionLoading}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
              >
                {actionLoading === "end" ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <DoorOpen size={17} />
                )}
                End room
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleLeaveRoom()}
                disabled={!!actionLoading}
                className="inline-flex items-center gap-2 rounded-xl border border-red-200 px-4 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
              >
                {actionLoading === "leave" ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <LogOut size={17} />
                )}
                Leave room
              </button>
            )}
          </div>
        </div>

        {actionError && (
          <div className="mt-5 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <p>{actionError}</p>
            <button
              type="button"
              onClick={() => setActionError("")}
              aria-label="Dismiss error"
            >
              <X size={17} />
            </button>
          </div>
        )}
      </div>

      {/* Workspace */}
      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        {/* Main area */}
        <div className="space-y-5">
          <StudyRoomChat
            roomId={room.id}
            currentUserId={currentUserId}
          />

          <StudyRoomVoice roomId={room.id} />

          <StudyRoomMaterials
            roomId={room.id}
            currentUserId={currentUserId}
            isHost={isHost}
          />
        </div>

        {/* Participants panel */}
        <aside className="h-fit rounded-2xl border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-gray-900">
                Participants
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                People in this room
              </p>
            </div>

            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#302B85]/10 text-[#302B85]">
              <Users size={18} />
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {members.map((member) => {
              const memberIsHost = member.role === "host";
              const isYou = member.user_id === currentUserId;
              const isOnline = onlineMemberIds.includes(member.user_id);
              const isRemoving =
                actionLoading === `remove-${member.user_id}`;

              return (
                <div
                  key={member.user_id}
                  className="flex items-center gap-3 rounded-xl bg-gray-50 p-3"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#302B85]/10 text-sm font-bold text-[#302B85]">
                    {memberIsHost ? "H" : "M"}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-gray-800">
                      {isYou
                        ? "You"
                        : memberIsHost
                          ? "Room host"
                          : "Participant"}
                    </p>

                    <p className="mt-0.5 text-xs text-gray-500">
                      {memberIsHost ? "Host" : "Member"}
                    </p>

                    <div className="mt-1 flex items-center gap-1.5">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          isOnline ? "bg-green-500" : "bg-gray-300"
                        }`}
                      />

                      <span className="text-[11px] text-gray-500">
                        {isOnline ? "Online" : "Offline"}
                      </span>
                    </div>
                  </div>

                  {memberIsHost ? (
                    <ShieldCheck
                      size={17}
                      className="shrink-0 text-[#302B85]"
                    />
                  ) : isHost ? (
                    <button
                      type="button"
                      onClick={() =>
                        void handleRemoveMember(member.user_id)
                      }
                      disabled={!!actionLoading}
                      title="Remove participant"
                      aria-label="Remove participant"
                      className="rounded-lg p-2 text-gray-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                    >
                      {isRemoving ? (
                        <Loader2 size={17} className="animate-spin" />
                      ) : (
                        <UserX size={17} />
                      )}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>

          {isHost && (
            <div className="mt-5 rounded-xl border border-[#302B85]/10 bg-[#302B85]/5 p-3">
              <p className="text-xs font-semibold text-[#302B85]">
                You are the room host
              </p>
              <p className="mt-1 text-xs leading-5 text-gray-600">
                You can remove participants or end the room for everyone.
              </p>
            </div>
          )}

          <p className="mt-5 text-center text-xs text-gray-400">
            Maximum of 8 participants per room
          </p>
        </aside>
      </div>
    </div>
  );
}
