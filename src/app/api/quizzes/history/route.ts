
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAccountStatus } from "@/lib/supabase/account-status";
import { unstable_rethrow } from "next/navigation";


type QuizAttempt = {
  id: string;
  quiz_id: string;
  score: number;
  total_questions: number;
  percentage: number;
  completed_at: string | null;
  created_at: string;
};

export async function GET() {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be logged in to view quiz history." },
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

    const { data: attempts, error: attemptsError } = await supabase
      .from("quiz_attempts")
      .select(
        "id, quiz_id, score, total_questions, completed_at, created_at"
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (attemptsError) throw attemptsError;

    const quizIds = [
      ...new Set((attempts ?? []).map((attempt) => attempt.quiz_id)),
    ];

    let quizzes: {
      id: string;
      title: string;
      document_id: string;
    }[] = [];

    if (quizIds.length > 0) {
      const { data: quizData, error: quizError } = await supabase
        .from("quizzes")
        .select("id, title, document_id")
        .in("id", quizIds)
        .eq("user_id", user.id);

      if (quizError) throw quizError;

      quizzes = quizData ?? [];
    }

    const quizMap = new Map(
      quizzes.map((quiz) => [quiz.id, quiz])
    );

    const history = ((attempts ?? []) as QuizAttempt[]).map(
      (attempt) => {
        const quiz = quizMap.get(attempt.quiz_id);

        return {
          ...attempt,
          percentage:
            attempt.total_questions > 0
              ? Math.round(
                  (attempt.score / attempt.total_questions) * 100
                )
              : 0,
          quiz_title: quiz?.title ?? "Untitled quiz",
          document_id: quiz?.document_id ?? null,
        };
      }
    );

    return NextResponse.json({
      success: true,
      history,
      totalAttempts: history.length,
    });
  } catch (error) {
  unstable_rethrow(error);

  console.error("Quiz history error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to retrieve quiz history.",
      },
      { status: 500 }
    );
  }
}
