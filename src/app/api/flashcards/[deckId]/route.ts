
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAccountStatus } from "@/lib/supabase/account-status";

type RouteContext = {
  params: Promise<{ deckId: string }>;
};

// GET: Load deck, cards and saved progress
export async function GET(
  _request: Request,
  { params }: RouteContext
) {
  try {
    const { deckId } = await params;
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be logged in." },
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

    const { data: deck, error: deckError } = await supabase
      .from("flashcard_decks")
      .select("id, title, document_id, created_at")
      .eq("id", deckId)
      .eq("user_id", user.id)
      .single();

    if (deckError || !deck) {
      return NextResponse.json(
        { error: "Flashcard deck not found." },
        { status: 404 }
      );
    }

    const [
      { data: cards, error: cardsError },
      { data: cardProgress, error: progressError },
      { data: deckProgress, error: deckProgressError },
    ] = await Promise.all([
      supabase
        .from("flashcards")
        .select("id, question, answer, source_pages, card_order")
        .eq("deck_id", deckId)
        .eq("user_id", user.id)
        .order("card_order", { ascending: true }),

      supabase
        .from("flashcard_card_progress")
        .select("flashcard_id, status")
        .eq("deck_id", deckId)
        .eq("user_id", user.id),

      supabase
        .from("flashcard_deck_progress")
        .select("current_card_index")
        .eq("deck_id", deckId)
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

    if (cardsError || progressError || deckProgressError) {
      console.error("Flashcard loading error:", {
        cardsError,
        progressError,
        deckProgressError,
      });

      return NextResponse.json(
        { error: "Could not load your flashcard progress." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      deck,
      cards: cards ?? [],
      cardCount: cards?.length ?? 0,
      cardProgress: cardProgress ?? [],
      currentCardIndex: deckProgress?.current_card_index ?? 0,
    });
  } catch (error) {
    console.error("Flashcard GET error:", error);

    return NextResponse.json(
      { error: "Something went wrong while loading this deck." },
      { status: 500 }
    );
  }
}

// PATCH: Save card status and/or current deck position
export async function PATCH(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { deckId } = await params;
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be logged in." },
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

    const { data: deck, error: deckError } = await supabase
      .from("flashcard_decks")
      .select("id")
      .eq("id", deckId)
      .eq("user_id", user.id)
      .single();

    if (deckError || !deck) {
      return NextResponse.json(
        { error: "Flashcard deck not found." },
        { status: 404 }
      );
    }

    // Reset all progress for this deck.
    // XP claim history is deliberately preserved.
    if (body.reset === true) {
      const { error: deleteProgressError } = await supabase
        .from("flashcard_card_progress")
        .delete()
        .eq("deck_id", deckId)
        .eq("user_id", user.id);

      if (deleteProgressError) {
        console.error("Progress reset error:", deleteProgressError);

        return NextResponse.json(
          { error: "Could not reset your flashcard progress." },
          { status: 500 }
        );
      }

      const { error: resetPositionError } = await supabase
        .from("flashcard_deck_progress")
        .upsert(
          {
            user_id: user.id,
            deck_id: deckId,
            current_card_index: 0,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,deck_id" }
        );

      if (resetPositionError) {
        console.error("Position reset error:", resetPositionError);

        return NextResponse.json(
          { error: "Could not reset your study position." },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        message: "Study progress reset successfully.",
      });
    }

    let xpResult = null;

    // Save a card's Known or Review status.
    if (body.flashcardId !== undefined) {
      if (
        typeof body.flashcardId !== "string" ||
        typeof body.status !== "string" ||
        !["known", "review"].includes(body.status)
      ) {
        return NextResponse.json(
          { error: "Invalid flashcard progress data." },
          { status: 400 }
        );
      }

      const { data: card, error: cardError } = await supabase
        .from("flashcards")
        .select("id")
        .eq("id", body.flashcardId)
        .eq("deck_id", deckId)
        .eq("user_id", user.id)
        .single();

      if (cardError || !card) {
        return NextResponse.json(
          { error: "Flashcard not found in this deck." },
          { status: 404 }
        );
      }

      if (body.status === "known") {
        // Securely mark Known and attempt the one-time XP award.
        const { data: recallResult, error: recallError } =
          await supabase.rpc("submit_flashcard_recall", {
            p_deck_id: deckId,
            p_flashcard_id: body.flashcardId,
          });

        if (recallError) {
          console.error("Flashcard recall error:", recallError);

          return NextResponse.json(
            { error: "Could not save your recall or award XP." },
            { status: 500 }
          );
        }

        xpResult = recallResult;
      } else {
        // Review status does not award XP or remove an existing claim.
        const { error: saveCardError } = await supabase
          .from("flashcard_card_progress")
          .upsert(
            {
              user_id: user.id,
              deck_id: deckId,
              flashcard_id: body.flashcardId,
              status: "review",
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id,flashcard_id" }
          );

        if (saveCardError) {
          console.error("Card progress save error:", saveCardError);

          return NextResponse.json(
            { error: "Could not save your card progress." },
            { status: 500 }
          );
        }
      }
    }

    // Save the student's current position.
    if (body.currentCardIndex !== undefined) {
      if (
        !Number.isInteger(body.currentCardIndex) ||
        body.currentCardIndex < 0
      ) {
        return NextResponse.json(
          { error: "Invalid card position." },
          { status: 400 }
        );
      }

      const { error: savePositionError } = await supabase
        .from("flashcard_deck_progress")
        .upsert(
          {
            user_id: user.id,
            deck_id: deckId,
            current_card_index: body.currentCardIndex,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,deck_id" }
        );

      if (savePositionError) {
        console.error("Deck position save error:", savePositionError);

        return NextResponse.json(
          { error: "Could not save your study position." },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      success: true,
      message: "Flashcard progress saved.",
      xp: xpResult,
    });
  } catch (error) {
    console.error("Flashcard PATCH error:", error);

    return NextResponse.json(
      { error: "Something went wrong while saving progress." },
      { status: 500 }
    );
  }
}
