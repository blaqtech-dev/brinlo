
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAccountStatus } from "@/lib/supabase/account-status";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ documentId: string }> }
) {
  const { documentId } = await params;
  const supabase = await createClient();

  try {
    // 1. Verify the logged-in student
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be logged in to search this document." },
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

    // 2. Validate the search request
    const body = await request.json();

    const query =
      typeof body.query === "string"
        ? body.query.trim()
        : "";

    const limit = Number.isInteger(body.limit)
      ? Math.min(Math.max(body.limit, 1), 10)
      : 5;

    if (query.length < 2 || query.length > 500) {
      return NextResponse.json(
        { error: "Your search must contain between 2 and 500 characters." },
        { status: 400 }
      );
    }

    // 3. Verify document ownership
    const { data: document, error: documentError } =
      await supabase
        .from("documents")
        .select("id, title")
        .eq("id", documentId)
        .eq("user_id", user.id)
        .single();

    if (documentError || !document) {
      return NextResponse.json(
        { error: "Document not found or access denied." },
        { status: 404 }
      );
    }

    // 4. Search relevant chunks using Supabase
    const { data: chunks, error: searchError } =
      await supabase.rpc("search_document_chunks", {
        search_query: query,
        target_document_id: document.id,
        match_count: limit,
      });

    if (searchError) {
      console.error("Document search error:", searchError);

      return NextResponse.json(
        { error: "Could not search this document." },
        { status: 500 }
      );
    }

    // 5. Return matching passages and page references
    return NextResponse.json({
      success: true,
      document: {
        id: document.id,
        title: document.title,
      },
      query,
      resultCount: chunks?.length ?? 0,
      results: chunks ?? [],
    });
  } catch (error) {
    console.error("Search API error:", error);

    return NextResponse.json(
      { error: "Something went wrong while searching." },
      { status: 500 }
    );
  }
}
