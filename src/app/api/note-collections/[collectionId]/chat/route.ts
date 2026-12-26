
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getGroqClient, GROQ_MODEL } from "@/lib/ai/groq";
import { randomUUID } from "crypto";
import { getAccountStatus } from "@/lib/supabase/account-status";

type RouteContext = {
  params: Promise<{ collectionId: string }>;
};

type NoteFile = {
  id: string;
  original_name: string;
  created_at: string;
  sort_order: number;
  processing_status: string;
};

type NotePage = {
  note_file_id: string;
  page_number: number;
  extracted_text: string | null;
  structured_notes: string | null;
  key_concepts: unknown;
  uncertain_parts: unknown;
};

type PageReference = {
  fileName: string;
  pageNumber: number;
};

type ChatHistoryMessage = {
  role: string;
  content: string;
  page_references?: unknown;
};

const STOP_WORDS = new Set([
  "what", "where", "when", "which", "who", "why", "how",
  "the", "and", "for", "with", "from", "that", "this",
  "are", "was", "were", "does", "did", "can", "could",
  "would", "should", "explain", "tell", "about", "into",
  "your", "you", "have", "has", "more", "please", "some",
  "me", "my", "is", "of", "in", "to", "a", "an", "on",
]);

const MAX_CONTEXT_CHARACTERS = 48000;

function getKeywords(value: string): string[] {
  return (
    value
      .toLowerCase()
      .match(/[a-z0-9]+/g)
      ?.filter(
        (word) => word.length > 2 && !STOP_WORDS.has(word)
      ) ?? []
  );
}

function getOrdinalFileIndex(message: string): number | null {
  const text = message.toLowerCase();

  const ordinals: Record<string, number> = {
    first: 0,
    "1st": 0,
    second: 1,
    "2nd": 1,
    third: 2,
    "3rd": 2,
    fourth: 3,
    "4th": 3,
    fifth: 4,
    "5th": 4,
    sixth: 5,
    "6th": 5,
    seventh: 6,
    "7th": 6,
    eighth: 7,
    "8th": 7,
    ninth: 8,
    "9th": 8,
    tenth: 9,
    "10th": 9,
  };

  for (const [word, index] of Object.entries(ordinals)) {
    const pattern = new RegExp(
      `\\b${word}\\s+(?:uploaded\\s+)?(?:note|file|document)\\b|\\b(?:note|file|document)\\s+(?:number\\s+)?${word}\\b`,
      "i"
    );

    if (pattern.test(text)) {
      return index;
    }
  }

  return null;
}

function isFollowUpQuestion(message: string): boolean {
  const text = message.toLowerCase().trim();

  const refersToPreviousAnswer =
    /\b(that|it|this|those|them|these)\b/.test(text);

  const asksForContinuation =
    /\b(explain|elaborate|expand|simplify|simpler|example|examples|continue|further|detail)\b/.test(
      text
    );

  return (
    (refersToPreviousAnswer && asksForContinuation) ||
    /^(give me|show me)\s+(another\s+)?example\b/.test(text) ||
    /^(why|how)\s+(is that|does that|did that|about that)\b/.test(text)
  );
}


function isBroadNotesQuestion(message: string): boolean {
  const text = message.toLowerCase();

  const refersToMultipleNotes =
    /\b(?:all|every|each)\b.{0,50}\b(?:notes?|files?|documents?)\b/i.test(
      text
    );

  const requestsCollectionAnalysis =
    /\b(?:summari[sz]e|compare|review|read|analy[sz]e|examine|identify|list|cover)\b.{0,50}\b(?:all|every|each)\b.{0,50}\b(?:notes?|files?|documents?)\b/i.test(
      text
    );

  const collectionPhrases =
    /\b(?:entire|whole)\s+collection\b|\ball\s+(?:my\s+)?notes\b|\bmy\s+uploaded\s+notes\b|\bthese\s+notes\b|\bthe\s+whole\s+set\b|\bexplain\s+everything\b|\bmain\s+topics\b|\bkey\s+topics\b|\bkey\s+points\b|\boverview\b/i.test(
      text
    );

  return (
    refersToMultipleNotes ||
    requestsCollectionAnalysis ||
    collectionPhrases
  );
}


function normalizeFileName(value: string): string {
  return value
    .toLowerCase()
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function getFilenameMatches(
  message: string,
  files: NoteFile[]
): NoteFile[] {
  const normalizedMessage = normalizeFileName(message);

  return files.filter((file) => {
    const originalName = file.original_name.toLowerCase();

    const normalizedName = normalizeFileName(
      file.original_name
    );

    return (
      message.toLowerCase().includes(originalName) ||
      (normalizedName.length >= 5 &&
        normalizedMessage.includes(normalizedName))
    );
  });
}

function getPageContent(
  page: NotePage,
  fileName: string
): string {
  const content = [
    page.extracted_text?.trim()
      ? `TRANSCRIPTION:\n${page.extracted_text.trim()}`
      : "",
    page.structured_notes?.trim()
      ? `STRUCTURED STUDY NOTES:\n${page.structured_notes.trim()}`
      : "",
    Array.isArray(page.key_concepts) &&
    page.key_concepts.length > 0
      ? `KEY CONCEPTS:\n${page.key_concepts.join(", ")}`
      : "",
    Array.isArray(page.uncertain_parts) &&
    page.uncertain_parts.length > 0
      ? `UNCERTAIN PARTS:\n${page.uncertain_parts.join("; ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  return `FILE: ${fileName}\nPAGE: ${page.page_number}\n${content}`;
}

function buildPageContext(
  pages: NotePage[],
  fileNames: Map<string, string>
): {
  context: string;
  references: PageReference[];
  wasLimited: boolean;
} {
  const references = pages.map((page) => ({
    fileName:
      fileNames.get(page.note_file_id) ?? "Unknown file",
    pageNumber: page.page_number,
  }));

  if (pages.length === 0) {
    return {
      context: "",
      references: [],
      wasLimited: false,
    };
  }

  const sections = pages.map((page) =>
    getPageContent(
      page,
      fileNames.get(page.note_file_id) ?? "Unknown file"
    )
  );

  const fullContext = sections.join(
    "\n\n--------------------\n\n"
  );

  if (fullContext.length <= MAX_CONTEXT_CHARACTERS) {
    return {
      context: fullContext,
      references,
      wasLimited: false,
    };
  }

  // Share the available context fairly across all selected pages.
  const separator = "\n\n--------------------\n\n";
  const separatorSpace =
    separator.length * Math.max(0, sections.length - 1);

  const availableCharacters = Math.max(
    1000,
    MAX_CONTEXT_CHARACTERS - separatorSpace
  );

  const charactersPerPage = Math.floor(
    availableCharacters / sections.length
  );

  const limitedSections = sections.map((section) => {
    if (section.length <= charactersPerPage) {
      return section;
    }

    return (
      section.slice(0, charactersPerPage) +
      "\n[This page's content was shortened to fit the AI context limit.]"
    );
  });

  return {
    context: limitedSections.join(separator),
    references,
    wasLimited: true,
  };
}

export async function POST(
  request: Request,
  { params }: RouteContext
) {
  let quotaSupabase:
    | Awaited<ReturnType<typeof createClient>>
    | null = null;

  let quotaReservationId: string | null = null;

  try {
    const { collectionId } = await params;

    const supabase = await createClient();
    quotaSupabase = supabase;

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please log in to use AI Notes." },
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

    const body = await request.json();

    const message =
      typeof body.message === "string"
        ? body.message.trim()
        : "";

    const requestedConversationId =
      typeof body.conversationId === "string"
        ? body.conversationId
        : null;

    if (!message || message.length > 4000) {
      return NextResponse.json(
        { error: "Enter a question of up to 4,000 characters." },
        { status: 400 }
      );
    }

    // Verify collection ownership.
    const { data: collection, error: collectionError } =
      await supabase
        .from("note_collections")
        .select("id, title")
        .eq("id", collectionId)
        .eq("user_id", user.id)
        .single();

    if (collectionError || !collection) {
      return NextResponse.json(
        { error: "Notes collection not found." },
        { status: 404 }
      );
    }

    // Load files in the same order displayed on the collection page.
    const { data: fileData, error: filesError } =
      await supabase
        .from("note_files")
        .select(
          "id, original_name, created_at, sort_order, processing_status"
        )
        .eq("collection_id", collectionId)
        .eq("user_id", user.id)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });

    if (filesError) {
      throw filesError;
    }

    const files = (fileData ?? []) as NoteFile[];

    if (files.length === 0) {
      return NextResponse.json(
        { error: "Upload some notes before chatting with AI." },
        { status: 400 }
      );
    }

    const fileNames = new Map(
      files.map((file) => [file.id, file.original_name])
    );

    // Retrieve every available page belonging to this collection.
    const { data: pageData, error: pagesError } =
      await supabase
        .from("note_pages")
        .select(
          "note_file_id, page_number, extracted_text, structured_notes, key_concepts, uncertain_parts"
        )
        .eq("user_id", user.id)
        .in(
          "note_file_id",
          files.map((file) => file.id)
        )
        .order("page_number", { ascending: true });

    if (pagesError) {
      throw pagesError;
    }

    const availablePages = (pageData ?? []) as NotePage[];

    const readablePages = availablePages.filter(
      (page) =>
        Boolean(page.extracted_text?.trim()) ||
        Boolean(page.structured_notes?.trim())
    );

    if (readablePages.length === 0) {
      return NextResponse.json(
        {
          error:
            "No notes have been processed yet. Process your uploaded notes first.",
        },
        { status: 400 }
      );
    }

    // Find or create the collection conversation.
    let conversationId: string;

    if (requestedConversationId) {
      const { data: conversation, error: conversationError } =
        await supabase
          .from("note_chat_conversations")
          .select("id")
          .eq("id", requestedConversationId)
          .eq("collection_id", collectionId)
          .eq("user_id", user.id)
          .single();

      if (conversationError || !conversation) {
        return NextResponse.json(
          { error: "Conversation not found." },
          { status: 404 }
        );
      }

      conversationId = conversation.id;
    } else {
      const { data: conversation, error: createError } =
        await supabase
          .from("note_chat_conversations")
          .insert({
            user_id: user.id,
            collection_id: collectionId,
            title: message.slice(0, 70),
          })
          .select("id")
          .single();

      if (createError || !conversation) {
        throw createError ||
          new Error("Unable to create conversation.");
      }

      conversationId = conversation.id;
    }

    // Load recent conversation history.
    const { data: previousMessages, error: historyError } =
      await supabase
        .from("note_chat_messages")
        .select("role, content, page_references")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: false })
        .limit(10);

    if (historyError) {
      throw historyError;
    }

    const history = (
      (previousMessages ?? []) as ChatHistoryMessage[]
    ).reverse();

    // Detect specific filenames and ordinal references.
    const filenameMatches = getFilenameMatches(message, files);

    if (filenameMatches.length > 1) {
      return NextResponse.json(
        {
          error: `I found multiple matching filenames: ${filenameMatches
            .map((file) => file.original_name)
            .join(", ")}. Please specify the exact filename.`,
        },
        { status: 409 }
      );
    }

    const requestedFile = filenameMatches[0] ?? null;

    const requestedFileIndex = requestedFile
      ? null
      : getOrdinalFileIndex(message);

    const requestedPage = message.match(
      /\bpage\s+(\d+)\b/i
    );

    const broadQuestion = isBroadNotesQuestion(message);

    let selectedPages: NotePage[] = [];

    // Explicitly identify which files are being discussed.
    let targetFiles = files;

    if (requestedFile) {
      targetFiles = [requestedFile];
    } else if (requestedFileIndex !== null) {
      const targetFile = files[requestedFileIndex];

      if (!targetFile) {
        return NextResponse.json(
          {
            error: `I couldn't find the ${
              requestedFileIndex + 1
            }${
              requestedFileIndex === 0
                ? "st"
                : requestedFileIndex === 1
                  ? "nd"
                  : requestedFileIndex === 2
                    ? "rd"
                    : "th"
            } note in this collection.`,
          },
          { status: 404 }
        );
      }

      targetFiles = [targetFile];
    }

    const targetFileIds = targetFiles.map(
      (file) => file.id
    );

    const targetPages = readablePages.filter((page) =>
      targetFileIds.includes(page.note_file_id)
    );

    // A specific page request takes priority.
    if (requestedPage) {
      const pageNumber = Number(requestedPage[1]);

      selectedPages = targetPages.filter(
        (page) => page.page_number === pageNumber
      );

      if (selectedPages.length === 0) {
        return NextResponse.json(
          {
            error: `I couldn't find readable page ${pageNumber} in the selected notes.`,
          },
          { status: 404 }
        );
      }

      // If multiple files contain the requested page number,
      // ask the student to specify the note.
      if (
        !requestedFile &&
        requestedFileIndex === null &&
        new Set(
          selectedPages.map((page) => page.note_file_id)
        ).size > 1
      ) {
        const matchingFiles = [
          ...new Set(
            selectedPages.map(
              (page) =>
                fileNames.get(page.note_file_id) ??
                "Unknown file"
            )
          ),
        ];

        return NextResponse.json(
          {
            error: `I found page ${pageNumber} in multiple notes: ${matchingFiles.join(
              ", "
            )}. Please specify which note you mean.`,
          },
          { status: 409 }
        );
      }
    } else if (
      requestedFile ||
      requestedFileIndex !== null
    ) {
      // Use all readable pages from the selected note.
      selectedPages = targetPages;
    } else if (broadQuestion) {
      // Important: broad questions use ALL readable pages.
      // They do not use keyword ranking or an eight-page limit.
      selectedPages = readablePages;
    } else {
      // For focused questions, rank the most relevant pages.
      const keywords = getKeywords(message);

      const scoredPages = readablePages
        .map((page) => {
          const transcription = (
            page.extracted_text ?? ""
          ).toLowerCase();

          const structuredNotes = (
            page.structured_notes ?? ""
          ).toLowerCase();

          const keyConcepts = Array.isArray(
            page.key_concepts
          )
            ? page.key_concepts.join(" ").toLowerCase()
            : "";

          const fields = [
            { content: transcription, weight: 1 },
            { content: structuredNotes, weight: 2 },
            { content: keyConcepts, weight: 3 },
          ];

          let score = 0;
          let matchedKeywords = 0;

          for (const word of keywords) {
            let keywordFound = false;

            for (const field of fields) {
              const escapedWord = word.replace(
                /[.*+?^${}()|[\]\\]/g,
                "\\$&"
              );

              const matches =
                field.content.match(
                  new RegExp(`\\b${escapedWord}\\b`, "g")
                ) ?? [];

              if (matches.length > 0) {
                keywordFound = true;
                score +=
                  Math.min(matches.length, 3) *
                  field.weight;
              }
            }

            if (keywordFound) {
              matchedKeywords++;
            }
          }

          if (keywords.length > 0) {
            score +=
              (matchedKeywords / keywords.length) * 5;
          }

          const normalizedQuery = keywords.join(" ");

          const combinedContent = [
            transcription,
            structuredNotes,
            keyConcepts,
          ].join(" ");

          if (
            normalizedQuery.length > 5 &&
            combinedContent.includes(normalizedQuery)
          ) {
            score += 6;
          }

          return {
            page,
            score,
            matchedKeywords,
          };
        })
        .filter((item) => item.score > 0)
        .sort(
          (a, b) =>
            b.score - a.score ||
            b.matchedKeywords - a.matchedKeywords
        );

      selectedPages = scoredPages
        .slice(0, 10)
        .map((item) => item.page);

      // Reuse previous sources for follow-up questions
      // when keyword retrieval finds nothing.
      if (
        selectedPages.length === 0 &&
        isFollowUpQuestion(message)
      ) {
        const previousAnswer = [...history]
          .reverse()
          .find((item) => item.role === "assistant");

        const previousReferences =
          previousAnswer?.page_references;

        if (Array.isArray(previousReferences)) {
          selectedPages = previousReferences
            .map((reference) => {
              if (
                typeof reference !== "object" ||
                reference === null ||
                !("fileName" in reference) ||
                !("pageNumber" in reference)
              ) {
                return null;
              }

              const ref = reference as PageReference;

              return (
                readablePages.find(
                  (page) =>
                    fileNames.get(page.note_file_id) ===
                      ref.fileName &&
                    page.page_number === ref.pageNumber
                ) ?? null
              );
            })
            .filter(
              (page): page is NotePage => page !== null
            );
        }
      }

      // If no relevant keyword was found, use all notes
      // for general questions instead of an arbitrary subset.
      if (
        selectedPages.length === 0 &&
        !isFollowUpQuestion(message)
      ) {
        selectedPages = readablePages;
      }
    }

    if (selectedPages.length === 0) {
      return NextResponse.json(
        {
          error:
            "I couldn't find readable content for that question. Please check that the relevant note has been processed.",
        },
        { status: 404 }
      );
    }

    // Prepare the AI context and accurate source references.
    const {
      context: pageContext,
      references: pageReferences,
      wasLimited,
    } = buildPageContext(selectedPages, fileNames);

    const unprocessedFiles = files.filter(
      (file) =>
        !readablePages.some(
          (page) => page.note_file_id === file.id
        )
    );

    const unprocessedNotice =
      unprocessedFiles.length > 0
        ? `\n\nUPLOADED BUT NOT YET READABLE NOTES:\n${unprocessedFiles
            .map((file) => file.original_name)
            .join(", ")}\nThese files have no readable saved AI content. Never pretend you have read them.`
        : "";

    // Reserve one daily AI Notes question.
    const { data: quotaResult, error: quotaError } =
      await supabase.rpc("reserve_ai_daily_question", {
        p_feature: "ai_notes",
        p_request_id: randomUUID(),
      });

    if (quotaError) {
      throw quotaError;
    }

    const quota = quotaResult as {
      allowed?: boolean;
      reason?: string;
      reservation_id?: string;
      used?: number;
      limit?: number;
      plan_code?: string;
    };

    if (!quota?.allowed) {
      return NextResponse.json(
        {
          error:
            "You've reached your daily AI Notes question limit.",
          code: "AI_DAILY_LIMIT_REACHED",
          used: quota?.used,
          limit: quota?.limit,
          planCode: quota?.plan_code,
          upgradeUrl: "/pricing",
          upgradeRequired: quota?.plan_code !== "pro",
        },
        { status: 429 }
      );
    }

    if (!quota.reservation_id) {
      throw new Error(
        "Unable to reserve AI Notes usage."
      );
    }

    quotaReservationId = quota.reservation_id;

    const groq = getGroqClient();

    const completion = await groq.chat.completions.create({
      model: GROQ_MODEL,
      temperature: 0.3,
      max_tokens: 1600,
      messages: [
        {
          role: "system",
          content: `
You are BRINLO AI Notes Tutor, a helpful university-level learning assistant.

COLLECTION:
${collection.title}

UPLOADED NOTE CONTENT:
${pageContext}
${unprocessedNotice}

${wasLimited ? "IMPORTANT: Some page content was shortened to fit the available context. Do not assume you have seen every word of those pages." : ""}

YOUR MAIN RESPONSIBILITY:
Help the student understand the actual notes they uploaded. Use the supplied content as your primary source.

1. USE THE PROVIDED NOTES
- Read all supplied note content before answering.
- Do not ignore any supplied file or page.
- For questions about all notes, consider every supplied note.
- Do not claim a note is missing when its content is included above.
- Never ask for content that is already supplied.

2. ANSWER ACCURATELY
- Use relevant information even if the student's wording differs from the notes.
- Treat structured study notes as helpful organised material.
- Never invent definitions, formulas, examples or source references.
- Mention uncertainty where handwriting or recognition is unclear.

3. HANDLE COLLECTION-WIDE QUESTIONS
- When asked to summarise all notes, cover every supplied note separately.
- Give each note its filename as a heading.
- When asked to compare notes, identify the relevant information from each note before comparing them.
- When generating exam questions from all notes, distribute questions across the supplied notes rather than concentrating on only one.
- Never say that a note is missing if its readable content is supplied.

4. HANDLE INDIVIDUAL NOTES
- Focus on the specified filename or ordinal note.
- Ordinal order follows the student's displayed collection order.
- Explain individual pages when requested.
- Do not mix information from unrelated notes unless comparison is requested.

5. EXPLAIN SIMPLY
- Use everyday English for difficult academic ideas.
- Break complicated explanations into manageable steps.
- Include useful examples when they help understanding.
- Explain technical terms when necessary.

6. DISTINGUISH SOURCE MATERIAL FROM GENERAL KNOWLEDGE
- The uploaded notes are the primary source.
- If a useful explanation goes beyond the notes, label it as additional explanation.
- Never pretend general knowledge came from the student's notes.
- If the notes do not cover a topic, say so clearly.

7. EXAM PREPARATION
- Generate likely practice questions based on the actual supplied material.
- Include answers when requested.
- Use a mixture of definitions, explanations, comparisons and applications where appropriate.
- Never guarantee that a question will appear in an examination.

8. FOLLOW-UP QUESTIONS
- Remember the recent conversation.
- Understand requests such as "explain that again", "give another example" and "make it simpler".
- Do not ask the student to repeat information already available.

9. SOURCE REFERENCES
- Cite supporting material using [filename — Page number].
- Use only filenames and page numbers supplied in the context.
- Do not invent references.

10. RESPONSE STYLE
- Be friendly, patient and concise.
- Use headings and bullet points when useful.
- Avoid unnecessary introductions and repetition.
- Give detailed steps only when needed.

Your goal is to help the student understand and confidently revise their uploaded notes.
`,
        },
        ...history
          .filter(
            (item) =>
              item.role === "user" ||
              item.role === "assistant"
          )
          .map((item) => ({
            role: item.role as "user" | "assistant",
            content: item.content,
          })),
        {
          role: "user",
          content: message,
        },
      ],
    });

    const answer = completion.choices[0]?.message?.content;

    if (typeof answer !== "string" || !answer.trim()) {
      throw new Error("The AI did not return an answer.");
    }

    // Save the student's question.
    const { error: userMessageError } = await supabase
      .from("note_chat_messages")
      .insert({
        conversation_id: conversationId,
        role: "user",
        content: message,
      });

    if (userMessageError) {
      throw userMessageError;
    }

    // Save the AI response and source references.
    const { error: assistantMessageError } = await supabase
      .from("note_chat_messages")
      .insert({
        conversation_id: conversationId,
        role: "assistant",
        content: answer,
        page_references: pageReferences,
      });

    if (assistantMessageError) {
      throw assistantMessageError;
    }

    // Complete the quota reservation after saving the response.
    const { error: quotaCompleteError } =
      await supabase.rpc("complete_ai_daily_question", {
        p_reservation_id: quotaReservationId,
      });

    if (quotaCompleteError) {
      console.error(
        "Unable to complete AI Notes quota reservation:",
        quotaCompleteError
      );

      throw quotaCompleteError;
    }

    quotaReservationId = null;

    await supabase
      .from("note_chat_conversations")
      .update({
        updated_at: new Date().toISOString(),
      })
      .eq("id", conversationId)
      .eq("user_id", user.id);

    return NextResponse.json({
      success: true,
      conversationId,
      answer,
      pageReferences,
    });
  } catch (error) {
    if (quotaSupabase && quotaReservationId) {
      const { error: releaseError } =
        await quotaSupabase.rpc(
          "release_ai_daily_question",
          {
            p_reservation_id: quotaReservationId,
          }
        );

      if (releaseError) {
        console.error(
          "Unable to release AI Notes quota reservation:",
          releaseError
        );
      }
    }

    console.error(
      "Collection AI Notes Chat error:",
      error
    );

    const errorMessage =
      error instanceof Error ? error.message : "";

    if (
      errorMessage.includes("429") ||
      errorMessage.toLowerCase().includes("rate limit")
    ) {
      return NextResponse.json(
        {
          error:
            "The AI is temporarily busy. Please try again shortly.",
        },
        { status: 429 }
      );
    }

    return NextResponse.json(
      {
        error:
          "Unable to answer your question right now. Please try again.",
      },
      { status: 500 }
    );
  }
}
