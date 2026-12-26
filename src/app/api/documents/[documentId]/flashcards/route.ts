
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getGroqClient, GROQ_MODEL } from "@/lib/ai/groq";
import { getAccountStatus } from "@/lib/supabase/account-status";

type SourceChunk = {
  chunk_index: number;
  content: string;
  page_start: number;
  page_end: number;
};

type GeneratedCard = {
  question: string;
  answer: string;
  source_pages: number[];
};

// Select chunks from across the entire PDF.
function selectRepresentativeChunks(
  chunks: SourceChunk[],
  maximum = 12
): SourceChunk[] {
  if (chunks.length <= maximum) return chunks;

  const selected: SourceChunk[] = [];

  for (let i = 0; i < maximum; i++) {
    const index = Math.round(
      (i * (chunks.length - 1)) / (maximum - 1)
    );

    selected.push(chunks[index]);
  }

  return selected;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ documentId: string }> }
) {
  const { documentId } = await params;
  const supabase = await createClient();

  try {
    // 1. Verify the logged-in student.
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be logged in to generate flashcards." },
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

    // 2. Verify document ownership and processing status.
    const { data: document, error: documentError } =
      await supabase
        .from("documents")
        .select("id, title, processing_status")
        .eq("id", documentId)
        .eq("user_id", user.id)
        .single();

    if (documentError || !document) {
      return NextResponse.json(
        { error: "Document not found or access denied." },
        { status: 404 }
      );
    }

    if (document.processing_status !== "completed") {
      return NextResponse.json(
        { error: "This PDF must be processed before generating flashcards." },
        { status: 400 }
      );
    }

    // 3. Check whether this PDF already has a saved deck.
    const { data: existingDeck, error: deckLookupError } =
      await supabase
        .from("flashcard_decks")
        .select("id, title")
        .eq("document_id", document.id)
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

    if (deckLookupError) {
      console.error("Flashcard deck lookup error:", deckLookupError);
      throw new Error("Could not check existing flashcard decks.");
    }

    if (existingDeck) {
      return NextResponse.json({
        success: true,
        existing: true,
        message: "A flashcard deck already exists for this PDF.",
        deckId: existingDeck.id,
        deckTitle: existingDeck.title,
      });
    }

    // 4. Retrieve the PDF's chunks.
    const { data: allChunks, error: chunksError } =
      await supabase
        .from("document_chunks")
        .select("chunk_index, content, page_start, page_end")
        .eq("document_id", document.id)
        .eq("user_id", user.id)
        .order("chunk_index", { ascending: true });

    if (chunksError) {
      console.error("Chunk retrieval error:", chunksError);
      throw new Error("Could not retrieve the PDF content.");
    }

    if (!allChunks || allChunks.length === 0) {
      return NextResponse.json(
        { error: "No readable content was found in this PDF." },
        { status: 400 }
      );
    }

    // 5. Select representative content across the PDF.
    const selectedChunks = selectRepresentativeChunks(
      allChunks as SourceChunk[],
      12
    );

    const context = selectedChunks
      .map(
        (chunk) =>
          `CHUNK ${chunk.chunk_index + 1}
PDF PAGES: ${chunk.page_start}-${chunk.page_end}
CONTENT:
${chunk.content.slice(0, 2200)}`
      )
      .join("\n\n---\n\n");

    // Only allow page references that actually exist in the selected content.
    const allowedPages = new Set<number>();

    for (const chunk of selectedChunks) {
      for (
        let page = chunk.page_start;
        page <= chunk.page_end;
        page++
      ) {
        allowedPages.add(page);
      }
    }

    // 6. Ask the existing Groq model to generate flashcards.
    const groq = getGroqClient();

    const completion = await groq.chat.completions.create({
      model: GROQ_MODEL,
      temperature: 0.3,
      max_tokens: 3000,
   
response_format: {
  type: "json_schema",
  json_schema: {
    name: "flashcard_generation",
    strict: true,
    schema: {
      type: "object",
      properties: {
        cards: {
          type: "array",
          items: {
            type: "object",
            properties: {
              question: { type: "string" },
              answer: { type: "string" },
              source_pages: {
                type: "array",
                items: { type: "integer" },
              },
            },
            required: ["question", "answer", "source_pages"],
            additionalProperties: false,
          },
        },
      },
      required: ["cards"],
      additionalProperties: false,
    },
  },
},

      messages: [
        {
          role: "system",
          content: `
You are BRINLO, an expert university study assistant.

Create exactly 10 high-quality flashcards using only the supplied PDF content.

Requirements:
- Each question must test an important concept, fact, definition, principle, formula, or explanation.
- Each answer must be accurate, clear, and useful for studying.
- Keep questions focused on one learning point.
- Avoid repetitive questions and trivial questions.
- Cover different topics from the supplied content.
- Do not invent information or use outside knowledge.
- Keep answers concise but sufficiently explanatory.
- Include the actual PDF page numbers supporting each card.
- Return valid JSON only, using this exact structure:

{
  "cards": [
    {
      "question": "A clear study question",
      "answer": "A concise but useful answer",
      "source_pages": [1, 2]
    }
  ]
}

The cards array must contain exactly 10 cards.
          `,
        },
        {
          role: "user",
          content: `
PDF TITLE: ${document.title}

Use the following selected passages from across the PDF:

${context}
          `,
        },
      ],
    });

    const responseContent =
      completion.choices[0]?.message?.content;

    if (!responseContent) {
      throw new Error("The AI did not return any flashcards.");
    }

    // 7. Parse and validate the generated cards.
    const parsed = JSON.parse(responseContent) as {
      cards?: GeneratedCard[];
    };

    if (!Array.isArray(parsed.cards) || parsed.cards.length !== 10) {
      throw new Error("The AI did not generate exactly 10 flashcards.");
    }

    const cards = parsed.cards.map((card) => {
      if (
        typeof card.question !== "string" ||
        typeof card.answer !== "string" ||
        !card.question.trim() ||
        !card.answer.trim()
      ) {
        throw new Error("The AI generated an invalid flashcard.");
      }

      const sourcePages = Array.isArray(card.source_pages)
        ? [...new Set(
            card.source_pages.filter(
              (page) =>
                Number.isInteger(page) && allowedPages.has(page)
            )
          )]
        : [];

      return {
        question: card.question.trim(),
        answer: card.answer.trim(),
        source_pages: sourcePages,
      };
    });

    // 8. Create the flashcard deck.
    const deckTitle = `${document.title} Flashcards`;

    const { data: deck, error: createDeckError } =
      await supabase
        .from("flashcard_decks")
        .insert({
          user_id: user.id,
          document_id: document.id,
          title: deckTitle,
        })
        .select("id, title")
        .single();

    if (createDeckError || !deck) {
      console.error("Deck creation error:", createDeckError);
      throw new Error("Could not save your flashcard deck.");
    }

    // 9. Save all 10 flashcards.
    const flashcardRows = cards.map((card, index) => ({
      deck_id: deck.id,
      user_id: user.id,
      question: card.question,
      answer: card.answer,
      source_pages: card.source_pages,
      card_order: index,
    }));

    const { error: insertCardsError } = await supabase
      .from("flashcards")
      .insert(flashcardRows);

    if (insertCardsError) {
      console.error("Flashcard insertion error:", insertCardsError);

      // Remove the incomplete deck if saving its cards fails.
      await supabase
        .from("flashcard_decks")
        .delete()
        .eq("id", deck.id)
        .eq("user_id", user.id);

      throw new Error("Could not save the generated flashcards.");
    }

    // 10. Return the saved deck.
    return NextResponse.json({
      success: true,
      existing: false,
      message: "10 flashcards generated successfully.",
      deckId: deck.id,
      deckTitle: deck.title,
      cardCount: cards.length,
    });
  } catch (error) {
    console.error("Flashcard generation error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Flashcard generation failed. Please try again.",
      },
      { status: 500 }
    );
  }
}
