
"use client";

import { useState } from "react";
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useParticipants,
  useLocalParticipant,
  useRoomContext,
} from "@livekit/components-react";
import {
  Mic,
  MicOff,
  PhoneOff,
  Users,
  Volume2,
} from "lucide-react";

type GameArenaVoiceProps = {
  gameId: string;
};

function VoiceControls({
  onLeave,
}: {
  onLeave: () => void;
}) {
  const participants = useParticipants();
  const { localParticipant, isMicrophoneEnabled } =
    useLocalParticipant();
  const room = useRoomContext();

  const [micError, setMicError] = useState("");

  async function toggleMicrophone() {
    setMicError("");

    try {
      await localParticipant.setMicrophoneEnabled(
        !isMicrophoneEnabled
      );
    } catch {
      setMicError(
        "Could not access your microphone. Check your browser permissions."
      );
    }
  }

  function leaveVoiceRoom() {
    room.disconnect();
    onLeave();
  }

  return (
    <div>
      <RoomAudioRenderer />

      <div className="mt-5 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-green-700">
          <span className="h-2 w-2 rounded-full bg-green-500" />
          Voice connected
        </div>

        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Users size={16} />
          {participants.length} connected
        </div>
      </div>

      <div className="mt-5 rounded-xl border border-gray-100 bg-gray-50 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
          Players in voice chat
        </p>

        <div className="mt-3 space-y-3">
          {participants.map((participant) => (
            <div
              key={participant.identity}
              className="flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#302B85]/10 text-sm font-bold text-[#302B85]">
                  {participant.isLocal ? "Y" : "P"}
                </div>

                <span className="text-sm font-medium text-gray-800">
                  {participant.isLocal ? "You" : "Game player"}
                </span>
              </div>

              <span className="text-xs text-green-600">
                Connected
              </span>
            </div>
          ))}
        </div>
      </div>

      {micError && (
        <p className="mt-3 text-sm text-red-600">
          {micError}
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => void toggleMicrophone()}
          className={`flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition ${
            isMicrophoneEnabled
              ? "bg-green-100 text-green-700 hover:bg-green-200"
              : "bg-gray-200 text-gray-700 hover:bg-gray-300"
          }`}
        >
          {isMicrophoneEnabled ? (
            <Mic size={17} />
          ) : (
            <MicOff size={17} />
          )}

          {isMicrophoneEnabled ? "Mute microphone" : "Unmute microphone"}
        </button>

        <button
          type="button"
          onClick={leaveVoiceRoom}
          className="flex items-center gap-2 rounded-xl bg-red-50 px-5 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-100"
        >
          <PhoneOff size={17} />
          Leave voice
        </button>
      </div>

      <p className="mt-3 flex items-center justify-center gap-2 text-center text-xs text-gray-400">
        <Volume2 size={14} />
        Your microphone starts muted when you join.
      </p>
    </div>
  );
}

export default function GameArenaVoice({
  gameId,
}: GameArenaVoiceProps) {
  const [token, setToken] = useState("");
  const [serverUrl, setServerUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function joinVoiceRoom() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/game-arena/games/${gameId}/voice-token`,
        {
          method: "POST",
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Could not join game voice chat."
        );
      }

      setToken(result.token);
      setServerUrl(result.serverUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  function leaveVoiceRoom() {
    setToken("");
    setServerUrl("");
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-6">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
          <Mic size={21} />
        </div>

        <div>
          <h2 className="font-bold text-gray-900">
            Game voice chat
          </h2>
          <p className="text-xs text-gray-500">
            Talk with other players in real time.
          </p>
        </div>
      </div>

      {!token ? (
        <div className="mt-6 rounded-xl border border-dashed border-gray-200 bg-gray-50 px-5 py-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#302B85]/10 text-[#302B85]">
            <Mic size={25} />
          </div>

          <h3 className="mt-4 font-semibold text-gray-900">
            Join the conversation
          </h3>

          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-gray-500">
            Connect with your teammates and discuss the game
            while answering questions.
          </p>

          {error && (
            <p className="mt-4 text-sm text-red-600">
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={() => void joinVoiceRoom()}
            disabled={loading}
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#302B85] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#25216b] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Mic size={17} />
            {loading ? "Connecting..." : "Join voice chat"}
          </button>
        </div>
      ) : (
        <LiveKitRoom
          token={token}
          serverUrl={serverUrl}
          connect={true}
          audio={false}
          video={false}
          onDisconnected={leaveVoiceRoom}
          onError={(connectionError) => {
            setError(connectionError.message);
          }}
        >
          <VoiceControls onLeave={leaveVoiceRoom} />
        </LiveKitRoom>
      )}
    </div>
  );
}
