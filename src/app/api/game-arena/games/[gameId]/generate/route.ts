
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getGroqClient, GROQ_MODEL } from "@/lib/ai/groq";
import { getAccountStatus } from "@/lib/supabase/account-status";
type SourcePassage = {
  source_id: string;
  source_name: string;
  page_start: number;
  page_end: number;
  content: string;
};

type GeneratedQuestion = {
  question: string;
  options: string[];
  correct_option: number;
  explanation: string;
  source_references: {
    source_id: string;
    page_number: number;
  }[];
};

type GenerationResult = {
  questions: GeneratedQuestion[];
};

function evenlySelect<T>(items: T[], maximum: number): T[] {
  if (items.length <= maximum) return items;
  if (maximum <= 1) return [items[0]];

  return Array.from({ length: maximum }, (_, index) => {
    const position = Math.round(
      (index * (items.length - 1)) / (maximum - 1)
    );

    return items[position];
  });
}

function formatJson(value: unknown): string {
  if (value === null || value === undefined) return "";

  if (typeof value === "string") return value;

  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function getAllowedPages(passages: SourcePassage[]) {
  const allowed = new Set<string>();

  for (const passage of passages) {
    for (
      let page = passage.page_start;
      page <= passage.page_end;
      page++
    ) {
      allowed.add(`${passage.source_id}:${page}`);
    }
  }

  return allowed;
}

async function getPdfPassages(
  supabase: Awaited<ReturnType<typeof createClient>>,
  game: {
    source_id: string;
    host_user_id: string;
  }
): Promise<SourcePassage[]> {
  const { data: document, error: documentError } = await supabase
    .from("documents")
    .select("id, title")
    .eq("id", game.source_id)
    .eq("user_id", game.host_user_id)
    .eq("processing_status", "completed")
    .maybeSingle();

  if (documentError || !document) {
    throw new Error("The selected PDF could not be found.");
  }

  const { data: chunks, error: chunksError } = await supabase
    .from("document_chunks")
    .select("id, content, page_start, page_end, chunk_index")
    .eq("document_id", game.source_id)
    .eq("user_id", game.host_user_id)
    .order("chunk_index", { ascending: true });

  if (chunksError) {
    throw new Error("Unable to retrieve the PDF content.");
  }

  if (!chunks || chunks.length === 0) {
    throw new Error("This PDF has no extracted content to generate questions from.");
  }

  const selectedChunks = evenlySelect(chunks, 6);

  return selectedChunks
    .filter((chunk) => typeof chunk.content === "string" && chunk.content.trim())
    .map((chunk) => {
      const start =
        Number.isInteger(chunk.page_start) && chunk.page_start > 0
          ? chunk.page_start
          : 1;

      const end =
        Number.isInteger(chunk.page_end) && chunk.page_end >= start
          ? chunk.page_end
          : start;

      return {
        source_id: document.id,
        source_name: document.title,
        page_start: start,
        page_end: end,
     content: chunk.content.slice(0, 450),
      };
    });
}

async function getNotesPassages(
  supabase: Awaited<ReturnType<typeof createClient>>,
  game: {
    source_id: string;
    host_user_id: string;
  }
): Promise<SourcePassage[]> {
  const { data: collection, error: collectionError } = await supabase
    .from("note_collections")
    .select("id, title")
    .eq("id", game.source_id)
    .eq("user_id", game.host_user_id)
    .maybeSingle();

  if (collectionError || !collection) {
    throw new Error("The selected notes collection could not be found.");
  }

  const { data: files, error: filesError } = await supabase
    .from("note_files")
    .select("id, original_name")
    .eq("collection_id", collection.id)
    .eq("user_id", game.host_user_id)
    .eq("processing_status", "completed");

  if (filesError) {
    throw new Error("Unable to retrieve the notes files.");
  }

  if (!files || files.length === 0) {
    throw new Error("This notes collection has no processed files.");
  }

  const fileIds = files.map((file) => file.id);

  const { data: pages, error: pagesError } = await supabase
    .from("note_pages")
    .select(
      "note_file_id, page_number, extracted_text, structured_notes, key_concepts"
    )
    .eq("user_id", game.host_user_id)
    .in("note_file_id", fileIds)
    .order("page_number", { ascending: true });

  if (pagesError) {
    throw new Error("Unable to retrieve the extracted notes content.");
  }

  if (!pages || pages.length === 0) {
    throw new Error("No extracted pages were found in this notes collection.");
  }

  const fileNames = new Map(
    files.map((file) => [file.id, file.original_name])
  );

  const selectedPages = evenlySelect(pages, 6);

  return selectedPages
    .filter((page) => {
      return (
        typeof page.extracted_text === "string" &&
        page.extracted_text.trim().length > 0
      );
    })
    .map((page) => {
      const structuredNotes = formatJson(page.structured_notes);
      const keyConcepts = formatJson(page.key_concepts);

      const content = [
        page.extracted_text,
        structuredNotes ? `Structured notes: ${structuredNotes}` : "",
        keyConcepts ? `Key concepts: ${keyConcepts}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      return {
        source_id: page.note_file_id,
        source_name:
          fileNames.get(page.note_file_id) || "Notes file",
        page_start: page.page_number,
        page_end: page.page_number,
      content: content.slice(0, 450),
      };
    });
}

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ gameId: string }> }
) {
  const supabase = await createClient();

  let hostUserId: string | null = null;
  let gameId: string | null = null;

  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please sign in to generate game questions." },
        { status: 401 }
      );
    }

    hostUserId = user.id;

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

    const routeParams = await params;
    gameId = routeParams.gameId;

    if (!gameId) {
      return NextResponse.json(
        { error: "A valid game ID is required." },
        { status: 400 }
      );
    }

    // Only the host can generate questions for their game.
    const { data: game, error: gameError } = await supabase
      .from("arena_games")
      .select(
        "id, host_user_id, source_type, source_id, question_count, status, generation_status"
      )
      .eq("id", gameId)
      .eq("host_user_id", user.id)
      .maybeSingle();

    if (gameError || !game) {
      return NextResponse.json(
        { error: "Game not found or you are not its host." },
        { status: 404 }
      );
    }

    if (game.status !== "waiting") {
      return NextResponse.json(
        { error: "Questions can only be generated before the game starts." },
        { status: 400 }
      );
    }

    // Avoid generating the same game's questions twice.
    if (game.generation_status === "completed") {
      const { count, error: countError } = await supabase
        .from("arena_questions")
        .select("id", { count: "exact", head: true })
        .eq("game_id", game.id);

      if (!countError && count === game.question_count) {
        return NextResponse.json({
          success: true,
          message: "Questions have already been generated.",
          questionCount: count,
          alreadyGenerated: true,
        });
      }
    }


    // Failed or expired attempts must use a new game reservation.
if (game.generation_status === "failed") {
  return NextResponse.json(
    {
      error: "This generation attempt has failed or expired. Please create a new game to try again.",
      code: "ARENA_GENERATION_FAILED",
    },
    { status: 409 }
  );
}

   const { data: startedGame, error: statusError } = await supabase
  .from("arena_games")
  .update({
    generation_status: "generating",
    generation_error: null,
  })
  .eq("id", game.id)
  .eq("host_user_id", user.id)
  .eq("generation_status", "pending")
  .select("id")
  .maybeSingle();

if (statusError || !startedGame) {
  return NextResponse.json(
    {
      error: "This game is no longer available for generation. Please create a new game.",
      code: "ARENA_GENERATION_NOT_AVAILABLE",
    },
    { status: 409 }
  );
}

    // Retrieve the actual study material selected by the host.
    let passages: SourcePassage[];

    if (game.source_type === "pdf") {
      passages = await getPdfPassages(supabase, game);
    } else if (game.source_type === "notes") {
      passages = await getNotesPassages(supabase, game);
    } else {
      throw new Error("Unsupported study material type.");
    }

    if (passages.length === 0) {
      throw new Error("No usable study content was found.");
    }

    const allowedPages = getAllowedPages(passages);

    const sourceContext = passages
      .map((passage, index) => {
        return [
          `PASSAGE ${index + 1}`,
          `SOURCE_ID: ${passage.source_id}`,
          `FILE_NAME: ${passage.source_name}`,
          `PAGE_START: ${passage.page_start}`,
          `PAGE_END: ${passage.page_end}`,
          "CONTENT:",
          passage.content,
        ].join("\n");
      })
      .join("\n\n-------------------------\n\n");

    const groq = getGroqClient();

    const questionCount = game.question_count;

    const response = await groq.chat.completions.create({
      model: GROQ_MODEL,
   temperature: 0.2,
reasoning_effort: "low",
max_completion_tokens: 6000,
    response_format: {
  type: "json_object",
},
      messages: [
        {
          role: "system",
          content: `
You are BRINLO AI, an expert educational assessment generator.

Generate multiple-choice questions using ONLY the supplied study material.

Rules:
- Generate exactly ${questionCount} questions.
- Every question must have exactly four distinct options.
- Exactly one option must be correct.
- correct_option must be the zero-based index of the correct option.
- Write clear, meaningful questions that test understanding.
- Avoid duplicate or nearly identical questions.
- Do not invent facts that are not supported by the material.
- Include a useful explanation for every correct answer.
- Every question must have between one and three valid source references.
- A source reference must use an exact SOURCE_ID and a page number within that passage's page range.
- Never invent source IDs, filenames or page numbers.
- Spread questions across the available study material.

OUTPUT REQUIREMENTS:
- Return exactly one valid JSON object.
- The object must contain one property named "questions".
- "questions" must contain exactly ${questionCount} question objects.
- Every array item must be a question object.
- Never insert empty strings, blank entries, separators, or other non-question items.
- Every question must contain all required fields.
- Return no Markdown or text outside the JSON object.
          `.trim(),
        },
        {
          role: "user",
          content: `
Create ${questionCount} exam-quality multiple-choice questions from this study material.

GAME SETTINGS:
Number of questions: ${questionCount}

STUDY MATERIAL:
${sourceContext}
          `.trim(),
        },
      ],
    });

    const rawContent = response.choices[0]?.message?.content;

    if (!rawContent || typeof rawContent !== "string") {
      throw new Error("The AI did not return any questions.");
    }

   const parsedRaw = JSON.parse(rawContent) as {
  questions?: unknown[];
};

const parsedQuestions = Array.isArray(parsedRaw.questions)
  ? parsedRaw.questions
      .filter(
        (item): item is Record<string, unknown> =>
          typeof item === "object" &&
          item !== null &&
          !Array.isArray(item)
      )
      .map((question) => {
        const rawReferences =
          question.source_references ?? question.sources;

        const sourceReferences = Array.isArray(rawReferences)
          ? rawReferences.map((reference) => {
              if (
                typeof reference !== "object" ||
                reference === null ||
                Array.isArray(reference)
              ) {
                return reference;
              }

              const ref = reference as Record<string, unknown>;

              return {
                source_id: ref.source_id,
                page_number: Number(ref.page_number ?? ref.page),
              };
            })
          : rawReferences;

        return {
          ...question,
          source_references: sourceReferences,
        } as unknown as GeneratedQuestion;
      })
  : [];

if (parsedQuestions.length !== questionCount) {
  throw new Error(
    `Expected ${questionCount} questions, but received ${parsedQuestions.length} valid question objects.`
  );
}

    // Validate every question and its source references.
  const validatedQuestions = parsedQuestions.map(
      (question, index) => {
       const invalidReasons: string[] = [];

if (
  typeof question.question !== "string" ||
  !question.question.trim()
) {
  invalidReasons.push("Invalid question text");
}

if (!Array.isArray(question.options)) {
  invalidReasons.push("Options is not an array");
} else {
  if (question.options.length !== 4) {
    invalidReasons.push(`Expected 4 options, received ${question.options.length}`);
  }

  if (
    question.options.some(
      (option) => typeof option !== "string" || !option.trim()
    )
  ) {
    invalidReasons.push("One or more options are not non-empty strings");
  }

  if (
    new Set(
      question.options
        .filter((option): option is string => typeof option === "string")
        .map((option) => option.trim().toLowerCase())
    ).size !== 4
  ) {
    invalidReasons.push("Options are duplicated or incomplete");
  }
}

if (
  !Number.isInteger(question.correct_option) ||
  question.correct_option < 0 ||
  question.correct_option > 3
) {
  invalidReasons.push(
    `Invalid correct_option: ${JSON.stringify(question.correct_option)}`
  );
}

if (
  typeof question.explanation !== "string" ||
  !question.explanation.trim()
) {
  invalidReasons.push("Invalid explanation");
}

if (!Array.isArray(question.source_references)) {
  invalidReasons.push("source_references is not an array");
}

if (invalidReasons.length > 0) {
  console.error("Invalid generated question:", {
    position: index + 1,
    reasons: invalidReasons,
    receivedFields: Object.keys(question),
    questionType: typeof question.question,
    optionsType: typeof question.options,
    optionTypes: Array.isArray(question.options)
      ? question.options.map((option) => typeof option)
      : null,
    correctOption: question.correct_option,
    correctOptionType: typeof question.correct_option,
    explanationType: typeof question.explanation,
    sourceReferencesType: typeof question.source_references,

    sourcesValue: (question as GeneratedQuestion & {
  sources?: unknown;
}).sources,
  });

  throw new Error(
    `AI generated an invalid question at position ${index + 1}: ${invalidReasons.join(", ")}`
  );
}

        const references = question.source_references
          .filter((reference) => {
            return (
              typeof reference.source_id === "string" &&
              Number.isInteger(reference.page_number) &&
              allowedPages.has(
                `${reference.source_id}:${reference.page_number}`
              )
            );
          })
          .slice(0, 3);

        if (references.length === 0) {
          throw new Error(
            `Question ${index + 1} has no valid source reference.`
          );
        }

        return {
          game_id: game.id,
          question: question.question.trim(),
          options: question.options.map((option) => option.trim()),
          correct_option: question.correct_option,
          explanation: question.explanation.trim(),
          source_pages: [
            ...new Set(references.map((reference) => reference.page_number)),
          ],
          source_references: references,
          question_order: index + 1,
        };
      }
    );

    // Remove any incomplete previous generation before saving the new set.
    const { error: deleteError } = await supabase
      .from("arena_questions")
      .delete()
      .eq("game_id", game.id);

    if (deleteError) {
      throw new Error("Unable to prepare the game's question records.");
    }

    const { error: insertError } = await supabase
      .from("arena_questions")
      .insert(validatedQuestions);

    if (insertError) {
      console.error("Arena question insert error:", insertError);
      throw new Error("Unable to save the generated game questions.");
    }

   const { data: completedGame, error: completeError } = await supabase
  .from("arena_games")
  .update({
    generation_status: "completed",
    generation_error: null,
    generated_at: new Date().toISOString(),
  })
  .eq("id", game.id)
  .eq("host_user_id", user.id)
  .eq("generation_status", "generating")
  .select("id")
  .maybeSingle();

if (completeError || !completedGame) {
  throw new Error(
    "Generation reservation expired or was released before completion. Please create a new game."
  );
}

    return NextResponse.json({
      success: true,
      message: "Game questions generated successfully.",
      questionCount: validatedQuestions.length,
      gameId: game.id,
    });
  } catch (error) {
    console.error("Arena question generation error:", error);

    if (gameId && hostUserId) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Question generation failed.";

      await supabase
        .from("arena_questions")
        .delete()
        .eq("game_id", gameId);

      await supabase
        .from("arena_games")
        .update({
          generation_status: "failed",
          generation_error: errorMessage.slice(0, 500),
        })
        .eq("id", gameId)
        .eq("host_user_id", hostUserId);
    }

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to generate game questions.",
      },
      { status: 500 }
    );
  }
}
