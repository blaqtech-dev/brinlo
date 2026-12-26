
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Gamepad2,
  FileText,
  FolderOpen,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Users,
  Mic,
  MicOff,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

type PdfMaterial = {
  id: string;
  title: string;
  page_count: number | null;
  created_at: string;
};

type NoteCollection = {
  id: string;
  title: string;
  description: string | null;
  fileCount: number;
};

type MaterialType = "pdf" | "notes";

type ArenaGame = {
  id: string;
  room_code: string;
  source_type: "pdf" | "notes";
  source_id: string;
  question_count: number;
  voice_enabled: boolean;
  status: string;
  created_at: string;
};

export default function GameArenaPage() {
  const supabase = useMemo(() => createClient(), []);

  const [pdfs, setPdfs] = useState<PdfMaterial[]>([]);
  const [collections, setCollections] = useState<NoteCollection[]>([]);
  const [materialType, setMaterialType] = useState<MaterialType>("pdf");
  const [selectedMaterial, setSelectedMaterial] = useState("");
  const [questionCount, setQuestionCount] = useState<15 | 20>(15);
const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [creatingGame, setCreatingGame] = useState(false);
const [generationReady, setGenerationReady] = useState(false);
const [hostingLimitReached, setHostingLimitReached] = useState(false);
  
const [createdGame, setCreatedGame] = useState<ArenaGame | null>(null);

const [roomCode, setRoomCode] = useState("");
const [joiningGame, setJoiningGame] = useState(false);
const [joinError, setJoinError] = useState("");
const [joinNotice, setJoinNotice] = useState("");
const [joinedGame, setJoinedGame] = useState<{
  game_id: string;
  player_id: string;
  room_code: string;
  status: string;
} | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadMaterials = useCallback(async () => {
    setLoading(true);
    setError("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setError("Please sign in again to access your study materials.");
      setLoading(false);
      return;
    }

    const { data: documents, error: pdfError } = await supabase
      .from("documents")
      .select("id, title, page_count, created_at")
      .eq("user_id", user.id)
      .eq("processing_status", "completed")
      .order("created_at", { ascending: false });

    if (pdfError) {
      setError("Unable to load your processed PDFs.");
      setLoading(false);
      return;
    }

    const { data: noteCollections, error: notesError } = await supabase
      .from("note_collections")
      .select("id, title, description")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (notesError) {
      setError("Unable to load your AI Notes collections.");
      setLoading(false);
      return;
    }

    const { data: noteFiles, error: filesError } = await supabase
      .from("note_files")
      .select("collection_id")
      .eq("user_id", user.id)
      .eq("processing_status", "completed");

    if (filesError) {
      setError("Unable to load your processed note files.");
      setLoading(false);
      return;
    }

    const counts: Record<string, number> = {};

    for (const file of noteFiles ?? []) {
      counts[file.collection_id] =
        (counts[file.collection_id] ?? 0) + 1;
    }

    const readyCollections = (noteCollections ?? [])
      .filter((collection) => (counts[collection.id] ?? 0) > 0)
      .map((collection) => ({
        ...collection,
        fileCount: counts[collection.id],
      }));

    setPdfs(documents ?? []);
    setCollections(readyCollections);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    void loadMaterials();
  }, [loadMaterials]);

  function changeMaterialType(type: MaterialType) {
    setMaterialType(type);
    setSelectedMaterial("");
    setNotice("");
  }


async function continueToSetup() {
  if (!selectedMaterial) {
    setError("Please select a study material first.");
    return;
  }

  setCreatingGame(true);
  setError("");
  setNotice("");
  setCreatedGame(null);
  setGenerationReady(false);
  setHostingLimitReached(false);

  let gameWasCreated = false;

  try {
    // First, create the game and reserve the hosting slot.
    const response = await fetch("/api/game-arena/games", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sourceType: materialType,
        sourceId: selectedMaterial,
        questionCount,
        voiceEnabled,
      }),
    });

    const result = await response.json();

  if (!response.ok) {
  const errorMessage =
    result.error || "Unable to create your game.";

  const isHostingLimitError =
    result.code === "ARENA_HOSTING_MONTHLY_LIMIT_REACHED" ||
    errorMessage.toLowerCase().includes("monthly game arena hosting limit") ||
    errorMessage.toLowerCase().includes("monthly hosting limit");

  if (isHostingLimitError) {
    setHostingLimitReached(true);
    setError("");
    setNotice("");
    return;
  }

  throw new Error(errorMessage);
}

    gameWasCreated = true;

    setCreatedGame(result.game);
    setNotice(
      "Your game room has been created. BRINLO AI is generating your questions. Please wait..."
    );

    // Generate questions before allowing entry into the lobby.
    const generationResponse = await fetch(
      `/api/game-arena/games/${result.game.id}/generate`,
      {
        method: "POST",
      }
    );

    const generationResult = await generationResponse.json();

    if (!generationResponse.ok) {
      throw new Error(
        generationResult.error || "Question generation failed."
      );
    }

    // Only unlock the lobby after successful question generation.
    setGenerationReady(true);

    setNotice(
      `Success! Your game is ready with ${generationResult.questionCount} questions. You can now enter the lobby.`
    );
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "Something went wrong. Please try again."
    );

    if (gameWasCreated) {
      setNotice(
        "Question generation was unsuccessful. Your hosting slot has been released. Please create a new game to try again."
      );
    }
  } finally {
    setCreatingGame(false);
  }
}


async function joinGame() {
  const code = roomCode.trim().toUpperCase();

  if (!/^[A-Z0-9]{6}$/.test(code)) {
    setJoinError("Please enter a valid six-character room code.");
    return;
  }

  setJoiningGame(true);
  setJoinError("");
  setJoinNotice("");
  setJoinedGame(null);

  try {
    const response = await fetch("/api/game-arena/join", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        roomCode: code,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Unable to join this game.");
    }

    setJoinedGame(result.game);
    setJoinNotice(result.message);
  } catch (err) {
    setJoinError(
      err instanceof Error
        ? err.message
        : "Something went wrong. Please try again."
    );
  } finally {
    setJoiningGame(false);
  }
}


  const hasMaterials =
    materialType === "pdf" ? pdfs.length > 0 : collections.length > 0;

  return (
    <main className="mx-auto w-full max-w-7xl px-5 py-9 sm:px-8">
      <section className="mb-9">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#302B85]/10 px-3 py-1.5 text-xs font-semibold text-[#302B85]">
          <Gamepad2 size={15} />
          BRINLO Game Arena
        </div>

        <h1 className="text-3xl font-bold tracking-tight text-gray-900">
          Learn, compete and win.
        </h1>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-500 sm:text-base">
          Challenge your friends with AI-generated questions
          from your own study materials.
        </p>
      </section>

      <section className="mb-8 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <Gamepad2 className="mb-3 text-[#302B85]" size={23} />
          <h3 className="font-semibold text-gray-900">Create a game</h3>
          <p className="mt-1 text-sm text-gray-500">
            Start a new multiplayer challenge.
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <Users className="mb-3 text-[#302B85]" size={23} />
          <h3 className="font-semibold text-gray-900">Play together</h3>
          <p className="mt-1 text-sm text-gray-500">
            Invite friends to compete with you.
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <Sparkles className="mb-3 text-[#302B85]" size={23} />
          <h3 className="font-semibold text-gray-900">AI-powered questions</h3>
          <p className="mt-1 text-sm text-gray-500">
            Questions come directly from your materials.
          </p>
        </div>
      </section>



<section className="mb-8 rounded-2xl border border-gray-200 bg-white p-5 sm:p-7">
  <div className="mb-5 flex items-center gap-3">
    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-[#302B85]">
      <Users size={22} />
    </div>

    <div>
      <h2 className="text-xl font-bold text-gray-900">
        Join an existing game
      </h2>
      <p className="mt-1 text-sm text-gray-500">
        Have a room code? Enter it to join your friends.
      </p>
    </div>
  </div>

  <div className="flex flex-col gap-3 sm:flex-row">
    <input
      type="text"
      value={roomCode}
      onChange={(e) => {
        setRoomCode(e.target.value.toUpperCase().slice(0, 6));
        setJoinError("");
        setJoinNotice("");
        setJoinedGame(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !joiningGame) {
          void joinGame();
        }
      }}
      placeholder="ENTER ROOM CODE"
      maxLength={6}
      autoComplete="off"
      className="min-h-12 flex-1 rounded-xl border border-gray-200 bg-gray-50 px-4 text-center text-lg font-bold tracking-[0.25em] text-gray-900 outline-none transition placeholder:text-sm placeholder:font-medium placeholder:tracking-normal focus:border-[#302B85] focus:bg-white"
    />

    <button
      type="button"
      onClick={joinGame}
      disabled={joiningGame || roomCode.trim().length !== 6}
      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#302B85] px-7 text-sm font-semibold text-white transition hover:bg-[#25216b] disabled:cursor-not-allowed disabled:opacity-50"
    >
      {joiningGame ? (
        <>
          <Loader2 size={18} className="animate-spin" />
          Joining...
        </>
      ) : (
        <>
          <Users size={18} />
          Join game
        </>
      )}
    </button>
  </div>

  {joinError && (
    <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
      <AlertCircle size={17} />
      {joinError}
    </div>
  )}

  {joinNotice && (
    <div className="mt-4 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-700">
      {joinNotice}
    </div>
  )}

  {joinedGame && (
    <div className="mt-4 rounded-xl border border-[#302B85]/20 bg-[#302B85]/5 p-4">
      <div className="flex items-center gap-2 font-semibold text-[#302B85]">
        <CheckCircle2 size={19} />
        Successfully joined!
      </div>

      <p className="mt-2 text-sm text-gray-600">
        Room code: <strong>{joinedGame.room_code}</strong>
      </p>

      <p className="mt-1 text-xs text-gray-500">
        Waiting for the host to start the game.
      </p>

      <Link
  href={`/game-arena/${joinedGame.game_id}/lobby`}
  className="mt-4 inline-flex items-center justify-center rounded-xl bg-[#302B85] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#25216b]"
>
  Enter game lobby
</Link>
    </div>
  )}
</section>


      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-7">
        <div className="mb-7">
          <h2 className="text-xl font-bold text-gray-900">
            Create a new game
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Choose the study material you want to use.
          </p>
        </div>

        <div className="mb-7">
          <h3 className="mb-3 text-sm font-semibold text-gray-800">
            1. Choose material type
          </h3>

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => changeMaterialType("pdf")}
              className={`flex items-center gap-4 rounded-xl border p-4 text-left transition ${
                materialType === "pdf"
                  ? "border-[#302B85] bg-[#302B85]/5"
                  : "border-gray-200 hover:border-gray-300"
              }`}
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600">
                <FileText size={22} />
              </div>

              <div className="flex-1">
                <p className="font-semibold text-gray-900">PDF documents</p>
                <p className="mt-1 text-xs text-gray-500">
                  Select one processed PDF.
                </p>
              </div>

              {materialType === "pdf" && (
                <CheckCircle2 className="text-[#302B85]" size={20} />
              )}
            </button>

            <button
              type="button"
              onClick={() => changeMaterialType("notes")}
              className={`flex items-center gap-4 rounded-xl border p-4 text-left transition ${
                materialType === "notes"
                  ? "border-[#302B85] bg-[#302B85]/5"
                  : "border-gray-200 hover:border-gray-300"
              }`}
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <FolderOpen size={22} />
              </div>

              <div className="flex-1">
                <p className="font-semibold text-gray-900">AI Notes</p>
                <p className="mt-1 text-xs text-gray-500">
                  Select a complete note collection.
                </p>
              </div>

              {materialType === "notes" && (
                <CheckCircle2 className="text-[#302B85]" size={20} />
              )}
            </button>
          </div>
        </div>

        <div className="mb-8">
          <h3 className="mb-3 text-sm font-semibold text-gray-800">
            2. Select your study material
          </h3>

          {loading ? (
            <div className="flex justify-center rounded-xl border border-gray-200 py-14">
              <Loader2 className="animate-spin text-[#302B85]" size={25} />
            </div>
          ) : !hasMaterials ? (
            <div className="rounded-xl border border-dashed border-gray-300 px-5 py-12 text-center">
              {materialType === "pdf" ? (
                <FileText className="mx-auto mb-3 text-gray-300" size={30} />
              ) : (
                <FolderOpen className="mx-auto mb-3 text-gray-300" size={30} />
              )}

              <p className="font-semibold text-gray-800">
                No processed {materialType === "pdf" ? "PDFs" : "note collections"} found
              </p>

              <p className="mt-2 text-sm text-gray-500">
                {materialType === "pdf"
                  ? "Upload and process a PDF in My Library first."
                  : "Upload and process notes in AI Notes first."}
              </p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {materialType === "pdf" &&
                pdfs.map((pdf) => (
                  <button
                    key={pdf.id}
                    type="button"
                    onClick={() => {
                      setSelectedMaterial(pdf.id);
                      setError("");
                      setNotice("");
                    }}
                    className={`flex items-center gap-3 rounded-xl border p-4 text-left transition ${
                      selectedMaterial === pdf.id
                        ? "border-[#302B85] bg-[#302B85]/5"
                        : "border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                      <FileText size={20} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-gray-900">
                        {pdf.title}
                      </p>
                      <p className="mt-1 text-xs text-green-700">
                        Successfully processed
                      </p>
                    </div>

                    {selectedMaterial === pdf.id && (
                      <CheckCircle2 className="shrink-0 text-[#302B85]" size={19} />
                    )}
                  </button>
                ))}

              {materialType === "notes" &&
                collections.map((collection) => (
                  <button
                    key={collection.id}
                    type="button"
                    onClick={() => {
                      setSelectedMaterial(collection.id);
                      setError("");
                      setNotice("");
                    }}
                    className={`flex items-center gap-3 rounded-xl border p-4 text-left transition ${
                      selectedMaterial === collection.id
                        ? "border-[#302B85] bg-[#302B85]/5"
                        : "border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                      <FolderOpen size={20} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-gray-900">
                        {collection.title}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        {collection.fileCount} processed{" "}
                        {collection.fileCount === 1 ? "file" : "files"}
                      </p>
                    </div>

                    {selectedMaterial === collection.id && (
                      <CheckCircle2 className="shrink-0 text-[#302B85]" size={19} />
                    )}
                  </button>
                ))}
            </div>
          )}
        </div>

        <div className="mb-8">
          <h3 className="mb-3 text-sm font-semibold text-gray-800">
            3. Choose number of questions
          </h3>

          <div className="grid max-w-md grid-cols-2 gap-3">
            {[15, 20].map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => {
                  setQuestionCount(count as 15 | 20);
                  setNotice("");
                }}
                className={`rounded-xl border px-5 py-4 text-center transition ${
                  questionCount === count
                    ? "border-[#302B85] bg-[#302B85]/5 text-[#302B85]"
                    : "border-gray-200 text-gray-600 hover:border-gray-300"
                }`}
              >
                <span className="block text-2xl font-bold">{count}</span>
                <span className="mt-1 block text-xs font-medium">
                  Questions
                </span>
              </button>
            ))}
          </div>
        </div>



<div className="mb-8">
  <h3 className="mb-3 text-sm font-semibold text-gray-800">
    4. Voice chat settings
  </h3>

  <div className="flex flex-col gap-4 rounded-xl border border-gray-200 p-4 sm:flex-row sm:items-center sm:justify-between">
    <div className="flex items-start gap-3">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-[#302B85]">
        {voiceEnabled ? <Mic size={22} /> : <MicOff size={22} />}
      </div>

      <div>
        <p className="font-semibold text-gray-900">
          Enable voice chat
        </p>
        <p className="mt-1 max-w-md text-xs leading-5 text-gray-500">
          Let players talk to one another in the lobby,
          during the competition and after the results.
          You can change this setting later.
        </p>
      </div>
    </div>

    <button
      type="button"
      role="switch"
      aria-checked={voiceEnabled}
      onClick={() => setVoiceEnabled((current) => !current)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition ${
        voiceEnabled ? "bg-[#302B85]" : "bg-gray-300"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
          voiceEnabled ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  </div>

  <p className="mt-2 text-xs text-gray-500">
    {voiceEnabled
      ? "Voice chat will start enabled when your game is created."
      : "Your game will start with voice chat disabled."}
  </p>
</div>

{error && !hostingLimitReached && (
  <div className="mb-5 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
    <AlertCircle size={17} />
    {error}
  </div>
)}


{hostingLimitReached && (
  <div className="mb-6 overflow-hidden rounded-2xl border border-[#302B85]/20 bg-gradient-to-br from-[#302B85]/5 to-violet-50 p-5 sm:p-6">
    <div className="flex items-start gap-3">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#302B85] text-white">
        <Sparkles size={22} />
      </div>

      <div className="flex-1">
        <h3 className="text-lg font-bold text-gray-900">
          You've reached your monthly hosting limit
        </h3>

        <p className="mt-2 text-sm leading-6 text-gray-600">
          Free members can host one Game Arena session per month.
          Upgrade to BRINLO Pro to host unlimited games and enjoy
          more learning opportunities.
        </p>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/pricing"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#302B85] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#25216b]"
          >
            <Sparkles size={17} />
            Upgrade to Pro
          </Link>

          <button
            type="button"
            onClick={() => {
              setHostingLimitReached(false);
              setError("");
            }}
            className="rounded-xl border border-gray-200 bg-white px-5 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
          >
            Maybe later
          </button>
        </div>
      </div>
    </div>
  </div>
)}


        {notice && (
          <div className="mb-5 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-700">
            {notice}
          </div>
        )}


        {createdGame && (
  <div className="mb-6 rounded-2xl border border-[#302B85]/20 bg-[#302B85]/5 p-5">
    <div className="flex items-center gap-2 text-[#302B85]">
      <CheckCircle2 size={20} />
      <h3 className="font-bold">
  {generationReady
    ? "Your game is ready!"
    : creatingGame
      ? "Preparing your game..."
      : "Game created, but questions aren't ready"}
</h3>
    </div>

  <p className="mt-3 text-sm text-gray-600">
  {generationReady
    ? "Your questions have been generated successfully. Share this room code with your friends:"
    : "Your room code is ready. Please wait for BRINLO AI to finish generating your questions."}
</p>

    <div className="mt-3 flex items-center justify-between rounded-xl border border-gray-200 bg-white p-4">
      <span className="text-2xl font-bold tracking-[0.2em] text-[#302B85]">
        {createdGame.room_code}
      </span>

      <button
        type="button"
        onClick={() =>
          navigator.clipboard.writeText(createdGame.room_code)
        }
        className="rounded-lg bg-[#302B85] px-3 py-2 text-xs font-semibold text-white hover:bg-[#25216b]"
      >
        Copy code
      </button>
    </div>

    <p className="mt-3 text-xs text-gray-500">
      Game status: Waiting for players
    </p>
  {generationReady ? (
  <Link
    href={`/game-arena/${createdGame.id}/lobby`}
    className="mt-5 inline-flex items-center justify-center rounded-xl bg-[#302B85] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#25216b]"
  >
    Enter game lobby
  </Link>
) : creatingGame ? (
  <div className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gray-100 px-5 py-3 text-sm font-semibold text-gray-500">
    <Loader2 size={17} className="animate-spin" />
    Generating questions...
  </div>
) : (
  <p className="mt-4 text-sm font-medium text-red-600">
    Lobby unavailable because question generation failed.
  </p>
)}
  </div>
)}

      <button
  type="button"
  onClick={continueToSetup}
  disabled={loading || creatingGame || !hasMaterials || !selectedMaterial}
  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#302B85] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#25216b] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
>
 {creatingGame ? (
  <>
    <Loader2 size={18} className="animate-spin" />
    Generating questions...
  </>
  ) : (
    <>
      <Gamepad2 size={18} />
      Create game
    </>
  )}
</button>
      </section>
    </main>
  );
}
