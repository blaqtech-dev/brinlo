
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAccountStatus } from "@/lib/supabase/account-status";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ quizId: string }> }
) {
  const { quizId } = await params;
  const supabase = await createClient();

  try {
    // 1. Verify the logged-in student.
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be logged in to access this quiz." },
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
    // 2. Retrieve the quiz and verify ownership.
    const { data: quiz, error: quizError } =
      await supabase
        .from("quizzes")
        .select("id, title, document_id, created_at")
        .eq("id", quizId)
        .eq("user_id", user.id)
        .single();

    if (quizError || !quiz) {
      return NextResponse.json(
        { error: "Quiz not found or access denied." },
        { status: 404 }
      );
    }

    // 3. Retrieve questions without exposing correct answers.
    const { data: questions, error: questionsError } =
      await supabase.rpc("get_quiz_questions", {
        p_quiz_id: quiz.id,
      });

    if (questionsError) {
      console.error("Quiz questions retrieval error:", questionsError);

      throw new Error("Could not retrieve quiz questions.");
    }

    if (!questions || questions.length === 0) {
      return NextResponse.json(
        { error: "No questions were found for this quiz." },
        { status: 404 }
      );
    }

    // 4. Return quiz information and safe question data.
    return NextResponse.json({
      success: true,
      quiz,
      questions,
      questionCount: questions.length,
    });
  } catch (error) {
    console.error("Quiz retrieval error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to retrieve this quiz.",
      },
      { status: 500 }
    );
  }
}



type QuizQuestion = {
  id: string;
  question: string;
  options: string[];
  explanation: string;
  source_pages: number[];
  question_order: number;
};

type GradedAnswer = {
  question_id: string;
  selected_option: number;
  correct_option: number;
  is_correct: boolean;
};

type SubmissionResult = {
  success: boolean;
  attempt_id: string;
  score: number;
  total_questions: number;
  percentage: number;
  review: GradedAnswer[];
};

export async function POST(
  request: Request,
  { params }: { params: Promise<{ quizId: string }> }
) {
  const { quizId } = await params;
  const supabase = await createClient();

  try {
    // 1. Verify the logged-in student.
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be logged in to submit this quiz." },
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

    // 2. Verify quiz ownership.
    const { data: quiz, error: quizError } =
      await supabase
        .from("quizzes")
        .select("id, title")
        .eq("id", quizId)
        .eq("user_id", user.id)
        .single();

    if (quizError || !quiz) {
      return NextResponse.json(
        { error: "Quiz not found or access denied." },
        { status: 404 }
      );
    }

    // 3. Read and validate submitted answers.
    const body = await request.json();
    const answers = body.answers;

    if (
      !Array.isArray(answers) ||
      answers.length === 0 ||
      answers.length > 100
    ) {
      return NextResponse.json(
        { error: "Please submit valid quiz answers." },
        { status: 400 }
      );
    }

    const validAnswers = answers.every(
      (answer) =>
        answer &&
        typeof answer.question_id === "string" &&
        Number.isInteger(answer.selected_option) &&
        answer.selected_option >= 0 &&
        answer.selected_option <= 3
    );

    if (!validAnswers) {
      return NextResponse.json(
        { error: "One or more submitted answers are invalid." },
        { status: 400 }
      );
    }

    // 4. Grade the quiz securely in Supabase.
    const { data: result, error: gradingError } =
      await supabase.rpc("submit_quiz_attempt", {
        p_quiz_id: quiz.id,
        p_answers: answers,
      });

    if (gradingError || !result) {
      console.error("Quiz grading error:", gradingError);

      return NextResponse.json(
        {
          error:
            gradingError?.message ||
            "Unable to grade this quiz.",
        },
        { status: 400 }
      );
    }

    const grading = result as SubmissionResult;

    // 5. Retrieve question details for answer review.
    const { data: questions, error: questionsError } =
      await supabase.rpc("get_quiz_questions", {
        p_quiz_id: quiz.id,
      });

    if (questionsError) {
      console.error("Quiz review retrieval error:", questionsError);

      throw new Error(
        "Your quiz was graded, but the answer review could not be loaded."
      );
    }

    // 6. Combine question details with the server's grading.
   const review = (questions ?? []).map((question: QuizQuestion) => {
      const gradedAnswer = grading.review.find(
        (answer) => answer.question_id === question.id
      );

      return {
        ...question,
        selected_option: gradedAnswer?.selected_option,
        correct_option: gradedAnswer?.correct_option,
        is_correct: gradedAnswer?.is_correct ?? false,
      };
    });

    // 7. Return the completed quiz result.
    return NextResponse.json({
      success: true,
      quizTitle: quiz.title,
      attemptId: grading.attempt_id,
      score: grading.score,
      totalQuestions: grading.total_questions,
      percentage: grading.percentage,
      review,
    });
  } catch (error) {
    console.error("Quiz submission error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Quiz submission failed. Please try again.",
      },
      { status: 500 }
    );
  }
}
