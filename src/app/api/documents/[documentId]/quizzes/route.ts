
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

type GeneratedQuestion = {
  question: string;
  options: string[];
  correct_option: number;
  explanation: string;
  source_pages: number[];
};

// Select content from across the entire PDF.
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
        { error: "You must be logged in to generate a quiz." },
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
        {
          error:
            "This PDF must be processed before generating a quiz.",
        },
        { status: 400 }
      );
    }

 // 3. Retrieve existing quizzes for this PDF.
const {
  data: previousQuizzes,
  count: quizCount,
  error: quizLookupError,
} = await supabase
  .from("quizzes")
  .select("id", { count: "exact" })
  .eq("document_id", document.id)
  .eq("user_id", user.id);

if (quizLookupError) {
  console.error("Quiz lookup error:", quizLookupError);
  throw new Error("Could not check existing quizzes.");
}

const currentQuizCount = quizCount ?? 0;
const QUIZ_LIMIT = 3;

if (currentQuizCount >= QUIZ_LIMIT) {
  return NextResponse.json(
    {
      success: false,
      code: "QUIZ_LIMIT_REACHED",
      error: "You have used all 3 quiz generations for this PDF.",
      quizLimit: QUIZ_LIMIT,
      quizzesUsed: currentQuizCount,
      remaining: 0,
    },
    { status: 403 }
  );
}

const previousQuizIds = (previousQuizzes ?? []).map(
  (quiz) => quiz.id
);

// Retrieve questions from previous quiz sets.
let previousQuestions: { question: string }[] = [];

if (previousQuizIds.length > 0) {
  const { data, error } = await supabase
    .from("quiz_questions")
    .select("question")
    .eq("user_id", user.id)
    .in("quiz_id", previousQuizIds)
    .order("question_order", { ascending: true });

  if (error) {
    console.error("Previous questions retrieval error:", error);
    throw new Error("Could not retrieve previous quiz questions.");
  }

  previousQuestions = data ?? [];
}

const previousQuestionContext = previousQuestions
  .map((item, index) => `${index + 1}. ${item.question}`)
  .join("\n");

    // 4. Retrieve the PDF chunks.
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

    // Only allow page references that actually exist
    // in the selected PDF content.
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

    // 6. Generate exactly 10 multiple-choice questions.
    const groq = getGroqClient();

    const completion = await groq.chat.completions.create({
      model: GROQ_MODEL,
      temperature: 0.7,
      max_tokens: 5000,

      response_format: {
        type: "json_schema",
        json_schema: {
          name: "quiz_generation",
          strict: true,
          schema: {
            type: "object",
            properties: {
              questions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    question: { type: "string" },
                    options: {
                      type: "array",
                      items: { type: "string" },
                    },
                    correct_option: {
                      type: "integer",
                    },
                    explanation: { type: "string" },
                    source_pages: {
                      type: "array",
                      items: { type: "integer" },
                    },
                  },
                  required: [
                    "question",
                    "options",
                    "correct_option",
                    "explanation",
                    "source_pages",
                  ],
                  additionalProperties: false,
                },
              },
            },
            required: ["questions"],
            additionalProperties: false,
          },
        },
      },

      messages: [
        {
          role: "system",
          content: `
You are BRINLO, an expert university examination setter.

Create exactly 10 high-quality multiple-choice questions
using ONLY the supplied PDF content.

REQUIREMENTS:
- Each question must test an important concept, fact,
  definition, principle, formula, or application.
- Each question must have exactly FOUR options.
- There must be exactly ONE correct answer per question.
- correct_option must be the zero-based index of the correct option:
  0, 1, 2, or 3.
- Make incorrect options plausible but clearly incorrect
  according to the supplied PDF.
- Avoid ambiguous, repetitive, or trivial questions.
- Cover different topics and concepts from the supplied content.

- IMPORTANT: Previous questions from this PDF are provided below.
- Do not repeat any previous question.
- Do not simply rephrase an existing question.
- Avoid testing the same concept in essentially the same way.
- Explore different topics, subtopics, applications, comparisons,
  examples, and calculations where supported by the PDF.
- Prioritize important concepts that have not been tested before.
- Every new quiz must offer a genuinely different learning experience.
- All questions and answers must remain strictly grounded in the PDF.
- Write a useful explanation of why the correct option is right.
- Include actual PDF page numbers supporting each question.
- Do not include the correct answer inside the question text.
- Return exactly 10 questions.

Use this exact JSON structure:

{
  "questions": [
    {
      "question": "Question text",
      "options": [
        "Option A",
        "Option B",
        "Option C",
        "Option D"
      ],
      "correct_option": 0,
      "explanation": "Explanation of the correct answer.",
      "source_pages": [1, 2]
    }
  ]
}
          `,
        },
        {
          role: "user",
         content: `
PDF TITLE: ${document.title}

PREVIOUS QUESTIONS FROM THIS PDF TO AVOID:

${
  previousQuestionContext ||
  "No previous quizzes exist for this PDF. This is the first quiz."
}

IMPORTANT:
Generate 10 completely new questions.
Do not repeat or merely rephrase the previous questions.
Explore different concepts and applications from the PDF.

PDF CONTENT:

${context}
`,
        },
      ],
    });

    const responseContent =
      completion.choices[0]?.message?.content;

    if (!responseContent) {
      throw new Error("The AI did not return any quiz questions.");
    }

    // 7. Parse and validate the generated questions.
    const parsed = JSON.parse(responseContent) as {
      questions?: GeneratedQuestion[];
    };

    if (
      !Array.isArray(parsed.questions) ||
      parsed.questions.length !== 10
    ) {
      throw new Error(
        "The AI did not generate exactly 10 questions."
      );
    }

    const questions = parsed.questions.map(
      (question, index) => {
        if (
          typeof question.question !== "string" ||
          !question.question.trim() ||
          !Array.isArray(question.options) ||
          question.options.length !== 4 ||
          !question.options.every(
            (option) =>
              typeof option === "string" && option.trim()
          ) ||
          !Number.isInteger(question.correct_option) ||
          question.correct_option < 0 ||
          question.correct_option > 3 ||
          typeof question.explanation !== "string" ||
          !question.explanation.trim()
        ) {
          throw new Error(
            `The AI generated an invalid question at position ${index + 1}.`
          );
        }

        const sourcePages = Array.isArray(
          question.source_pages
        )
          ? [
              ...new Set(
                question.source_pages.filter(
                  (page) =>
                    Number.isInteger(page) &&
                    allowedPages.has(page)
                )
              ),
            ]
          : [];

        return {
          question: question.question.trim(),
          options: question.options.map((option) =>
            option.trim()
          ),
          correct_option: question.correct_option,
          explanation: question.explanation.trim(),
          source_pages: sourcePages,
        };
      }
    );


    // Prevent exact question repetition across quiz sets.
function normalizeQuestion(question: string) {
  return question
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const previousQuestionKeys = new Set(
  previousQuestions.map((item) =>
    normalizeQuestion(item.question)
  )
);

const generatedQuestionKeys = new Set<string>();

for (const question of questions) {
  const key = normalizeQuestion(question.question);

  if (
    previousQuestionKeys.has(key) ||
    generatedQuestionKeys.has(key)
  ) {
    throw new Error(
      "The AI generated a repeated question. Please try generating the quiz again."
    );
  }

  generatedQuestionKeys.add(key);
}

    // 8. Create the quiz.
   const quizTitle = `${document.title} Quiz ${currentQuizCount + 1}`;

    const { data: quiz, error: createQuizError } =
      await supabase
        .from("quizzes")
        .insert({
          user_id: user.id,
          document_id: document.id,
          title: quizTitle,
        })
        .select("id, title")
        .single();

   if (createQuizError || !quiz) {
  if (createQuizError?.message?.includes("QUIZ_LIMIT_REACHED")) {
    return NextResponse.json(
      {
        success: false,
        code: "QUIZ_LIMIT_REACHED",
        error: "You have reached the 3-quiz limit for this PDF.",
        quizLimit: 3,
      },
      { status: 403 }
    );
  }

  console.error("Quiz creation error:", createQuizError);
  throw new Error("Could not save your quiz.");
}

    // 9. Save the generated questions.
    const questionRows = questions.map(
      (question, index) => ({
        quiz_id: quiz.id,
        user_id: user.id,
        question: question.question,
        options: question.options,
        correct_option: question.correct_option,
        explanation: question.explanation,
        source_pages: question.source_pages,
        question_order: index,
      })
    );

    const { error: insertQuestionsError } =
      await supabase
        .from("quiz_questions")
        .insert(questionRows);

    if (insertQuestionsError) {
      console.error(
        "Quiz question insertion error:",
        insertQuestionsError
      );

      // Remove the incomplete quiz if saving questions fails.
      await supabase
        .from("quizzes")
        .delete()
        .eq("id", quiz.id)
        .eq("user_id", user.id);

      throw new Error("Could not save the generated questions.");
    }

    // 10. Return the saved quiz.
    return NextResponse.json({
      success: true,
      existing: false,
      message: "10 quiz questions generated successfully.",
      quizId: quiz.id,
      quizTitle: quiz.title,
      questionCount: questions.length,
    });
  } catch (error) {
    console.error("Quiz generation error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Quiz generation failed. Please try again.",
      },
      { status: 500 }
    );
  }
}
