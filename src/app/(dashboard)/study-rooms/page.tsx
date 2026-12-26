
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Users,
  Plus,
  DoorOpen,
  Copy,
  Loader2,
  BookOpen,
  Hash,
  RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

type StudyRoom = {
  id: string;
  room_code: string;
  name: string;
  created_by: string;
  status: string;
  created_at: string;
  role: "host" | "member";
};

const supabase = createClient();

export default function StudyRoomsPage() {
  const [rooms, setRooms] = useState<StudyRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showJoinForm, setShowJoinForm] = useState(false);

  const [roomName, setRoomName] = useState("");
  const [roomCode, setRoomCode] = useState("");

 const [errorMessage, setErrorMessage] = useState("");
const [successMessage, setSuccessMessage] = useState("");
const [hostingLimitReached, setHostingLimitReached] = useState(false);

  const loadRooms = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Please log in to view your study rooms.");
      }

      const { data: memberships, error: membershipError } =
        await supabase
          .from("group_study_room_members")
          .select("room_id, role")
          .eq("user_id", user.id)
          .is("left_at", null);

      if (membershipError) throw membershipError;

      if (!memberships || memberships.length === 0) {
        setRooms([]);
        return;
      }

      const roomIds = memberships.map((item) => item.room_id);

      const { data: roomData, error: roomError } = await supabase
        .from("group_study_rooms")
        .select("id, room_code, name, created_by, status, created_at")
        .in("id", roomIds)
        .eq("status", "active")
        .order("created_at", { ascending: false });

      if (roomError) throw roomError;

      const roomsWithRoles = (roomData ?? []).map((room) => ({
        ...room,
        role:
          memberships.find((item) => item.room_id === room.id)?.role ??
          "member",
      })) as StudyRoom[];

      setRooms(roomsWithRoles);
   } catch (error) {
  const message =
    error instanceof Error
      ? error.message
      : "Unable to create your study room.";

  const isHostingLimitError = message
    .toLowerCase()
    .includes("monthly study rooms hosting limit");

  if (isHostingLimitError) {
    setHostingLimitReached(true);
    setShowCreateForm(false);
    setErrorMessage("");
    setSuccessMessage("");
    return;
  }

  setErrorMessage(message);
} finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  async function createRoom(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!roomName.trim()) return;

    setCreating(true);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const { data, error } = await supabase.rpc("create_study_room", {
        p_name: roomName.trim(),
      });

      if (error) throw error;

      const createdRoom = Array.isArray(data) ? data[0] : data;

      if (!createdRoom?.room_id || !createdRoom?.room_code) {
        throw new Error("The room was created, but its details could not be retrieved.");
      }

      setSuccessMessage(
        `Your room "${roomName.trim()}" was created successfully. Room code: ${createdRoom.room_code}`
      );

      setRoomName("");
      setShowCreateForm(false);

      await loadRooms();
   } catch (error: unknown) {
  console.error("Study room creation error:", error);

  const dbError = error as {
    message?: string;
    details?: string;
    hint?: string;
    code?: string;
  };

  const message =
    dbError?.message || "Unable to create your study room.";

  console.error("Database error details:", {
    message: dbError?.message,
    details: dbError?.details,
    hint: dbError?.hint,
    code: dbError?.code,
  });

  const isHostingLimitError = message
    .toLowerCase()
    .includes("monthly study rooms hosting limit");

  if (isHostingLimitError) {
    setHostingLimitReached(true);
    setShowCreateForm(false);
    setErrorMessage("");
    setSuccessMessage("");
    return;
  }

  setErrorMessage(message);
} finally {
      setCreating(false);
    }
  }

  async function joinRoom(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (roomCode.trim().length !== 6) {
      setErrorMessage("Please enter a valid six-character room code.");
      return;
    }

    setJoining(true);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const { error } = await supabase.rpc("join_study_room", {
        p_room_code: roomCode.trim().toUpperCase(),
      });

      if (error) throw error;

      setSuccessMessage(
        `You have successfully joined room ${roomCode.trim().toUpperCase()}.`
      );

      setRoomCode("");
      setShowJoinForm(false);

      await loadRooms();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to join this study room."
      );
    } finally {
      setJoining(false);
    }
  }

  async function copyRoomCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setSuccessMessage(`Room code ${code} copied successfully.`);
    } catch {
      setErrorMessage("Unable to copy the room code.");
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-5 py-9 sm:px-8">
      {/* Page heading */}
      <div className="mb-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#302B85]/10 px-3 py-1.5 text-xs font-semibold text-[#302B85]">
          <Users size={15} />
          BRINLO Learning Community
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
          Group Study Rooms
        </h1>

        <p className="mt-2 max-w-2xl text-sm text-gray-500 sm:text-base">
          Study together, discuss ideas and learn with other students
          in real time.
        </p>
      </div>

      {/* Main actions */}
      <div className="mb-8 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-gray-200 bg-white p-6">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#302B85]/10 text-[#302B85]">
            <Plus size={24} />
          </div>

          <h2 className="text-lg font-bold text-gray-900">
            Create a study room
          </h2>

          <p className="mt-2 text-sm leading-6 text-gray-500">
            Start a new study session and invite other students
            to join you.
          </p>

          <button
            type="button"
            onClick={() => {
              setShowCreateForm(!showCreateForm);
              setShowJoinForm(false);
              setErrorMessage("");
            }}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-[#302B85] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#25216b]"
          >
            <Plus size={17} />
            Create room
          </button>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-6">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
            <DoorOpen size={24} />
          </div>

          <h2 className="text-lg font-bold text-gray-900">
            Join a study room
          </h2>

          <p className="mt-2 text-sm leading-6 text-gray-500">
            Already have a room code? Enter it to join your
            friends and classmates.
          </p>

          <button
            type="button"
            onClick={() => {
              setShowJoinForm(!showJoinForm);
              setShowCreateForm(false);
              setErrorMessage("");
            }}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-700 transition hover:border-[#302B85] hover:text-[#302B85]"
          >
            <DoorOpen size={17} />
            Join with room code
          </button>
        </div>
      </div>

      {/* Create room form */}
      {showCreateForm && (
        <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
          <h2 className="font-bold text-gray-900">
            Create your study room
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Give your study room a name that others can recognize.
          </p>

          <form onSubmit={createRoom} className="mt-5">
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Room name
            </label>

            <input
              type="text"
              value={roomName}
              onChange={(event) => setRoomName(event.target.value)}
              placeholder="e.g. CSC 301 Group Study"
              maxLength={60}
              required
              className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none transition focus:border-[#302B85] focus:ring-2 focus:ring-[#302B85]/10"
            />

            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={creating || !roomName.trim()}
                className="flex items-center justify-center gap-2 rounded-lg bg-[#302B85] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#25216b] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {creating ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Plus size={16} />
                )}
                {creating ? "Creating..." : "Create room"}
              </button>

              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="rounded-lg border border-gray-200 px-5 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Join room form */}
      {showJoinForm && (
        <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
          <h2 className="font-bold text-gray-900">
            Join a study room
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Enter the six-character code shared by the room host.
          </p>

          <form onSubmit={joinRoom} className="mt-5">
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Room code
            </label>

            <div className="relative max-w-sm">
              <Hash
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
              />

              <input
                type="text"
                value={roomCode}
                onChange={(event) =>
                  setRoomCode(
                    event.target.value
                      .toUpperCase()
                      .replace(/[^A-F0-9]/g, "")
                      .slice(0, 6)
                  )
                }
                placeholder="ABC123"
                maxLength={6}
                required
                className="w-full rounded-xl border border-gray-200 py-3 pl-10 pr-4 text-sm font-semibold uppercase tracking-widest outline-none transition focus:border-[#302B85] focus:ring-2 focus:ring-[#302B85]/10"
              />
            </div>

            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={joining || roomCode.length !== 6}
                className="flex items-center justify-center gap-2 rounded-lg bg-[#302B85] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#25216b] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {joining ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <DoorOpen size={16} />
                )}
                {joining ? "Joining..." : "Join room"}
              </button>

              <button
                type="button"
                onClick={() => setShowJoinForm(false)}
                className="rounded-lg border border-gray-200 px-5 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Study Rooms hosting limit reached */}
{hostingLimitReached && (
  <div className="mb-6 overflow-hidden rounded-2xl border border-[#302B85]/15 bg-gradient-to-br from-[#302B85]/5 via-white to-violet-50 p-6 sm:p-7">
    <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#302B85] text-white">
          <BookOpen size={23} />
        </div>

        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#302B85]">
            BRINLO Pro
          </span>

          <h2 className="mt-1 text-lg font-bold text-gray-900">
            You've reached your monthly hosting limit
          </h2>

          <p className="mt-2 max-w-xl text-sm leading-6 text-gray-600">
            Your Free plan allows you to host 2 study rooms
            every month. Upgrade to BRINLO Pro to host
            unlimited study rooms and enjoy more freedom
            to learn together.
          </p>
        </div>
      </div>

      <Link
        href="/pricing"
        className="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#302B85] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#25216b]"
      >
        Upgrade to Pro
      </Link>
    </div>
  </div>
)}

      {/* Messages */}
      {errorMessage && (
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div className="mb-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          {successMessage}
        </div>
      )}

      {/* Rooms list */}
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-gray-900">Your study rooms</h2>
          <p className="mt-1 text-sm text-gray-500">
            Rooms you have created or joined.
          </p>
        </div>

        <button
          type="button"
          onClick={loadRooms}
          disabled={loading}
          className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-600 transition hover:border-[#302B85] hover:text-[#302B85] disabled:opacity-50"
        >
          <RefreshCw
            size={14}
            className={loading ? "animate-spin" : ""}
          />
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center rounded-xl border border-gray-200 bg-white py-16">
          <Loader2 className="animate-spin text-[#302B85]" size={26} />
        </div>
      ) : rooms.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white px-5 py-16 text-center">
          <BookOpen className="mx-auto mb-4 text-gray-300" size={40} />

          <h3 className="font-semibold text-gray-800">
            No study rooms yet
          </h3>

          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500">
            Create your first study room or join one using a
            room code shared by another student.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rooms.map((room) => (
            <div
              key={room.id}
              className="rounded-xl border border-gray-200 bg-white p-5 transition hover:border-[#302B85]/30 hover:shadow-sm"
            >
              <div className="mb-4 flex items-center justify-between">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#302B85]/10 text-[#302B85]">
                  <Users size={22} />
                </div>

                <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">
                  Active
                </span>
              </div>

              <h3 className="font-semibold text-gray-900">
                {room.name}
              </h3>

              <p className="mt-2 text-xs text-gray-500">
                {room.role === "host" ? "Room host" : "Member"}
              </p>

              <div className="mt-4 flex items-center justify-between rounded-lg bg-gray-50 px-3 py-3">
                <div>
                  <p className="text-xs text-gray-500">Room code</p>
                  <p className="mt-1 font-bold tracking-widest text-gray-800">
                    {room.room_code}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => copyRoomCode(room.room_code)}
                  title="Copy room code"
                  className="rounded-lg p-2 text-gray-500 transition hover:bg-white hover:text-[#302B85]"
                >
                  <Copy size={17} />
                </button>
              </div>

              <p className="mt-4 text-xs text-gray-400">
                Created {new Date(room.created_at).toLocaleDateString()}
              </p>

              <Link
  href={`/study-rooms/${room.id}`}
  className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#302B85] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#25216b]"
>
  Enter room
  <DoorOpen size={16} />
</Link>
            </div>
          ))}
        </div>
      )}

      <div className="mt-8 rounded-xl border border-[#302B85]/10 bg-[#302B85]/5 p-4">
        <div className="flex items-start gap-3">
          <Users size={20} className="mt-0.5 shrink-0 text-[#302B85]" />

          <div>
            <h3 className="text-sm font-semibold text-gray-900">
              Study better together
            </h3>
            <p className="mt-1 text-sm leading-6 text-gray-600">
              Each room supports up to 8 participants, including
              the host. More collaboration features are coming
              as we build the room experience.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
