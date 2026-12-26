
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAccountStatus } from "@/lib/supabase/account-status";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ documentId: string }> }
) {
  try {
    const { documentId } = await params;
    const supabase = await createClient();

    // 1. Verify the logged-in user.
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Authentication required." },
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

    // 2. Verify that this document belongs to the user.
    const { data: document, error: documentError } = await supabase
      .from("documents")
      .select("id, user_id, file_path")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (documentError || !document) {
      return NextResponse.json(
        { error: "Document not found or access denied." },
        { status: 404 }
      );
    }

    // 3. Use the admin client only after verifying ownership.
    const adminSupabase = createAdminClient();

    // 4. Remove the PDF from private Storage.
    const { error: storageError } = await adminSupabase.storage
      .from("student-pdfs")
      .remove([document.file_path]);

    if (storageError) {
      console.error("PDF storage deletion error:", storageError);

      return NextResponse.json(
        { error: "Unable to delete this PDF from storage." },
        { status: 500 }
      );
    }

    // 5. Remove the document database record.
    const { error: databaseError } = await adminSupabase
      .from("documents")
      .delete()
      .eq("id", document.id)
      .eq("user_id", user.id);

    if (databaseError) {
      console.error("PDF database deletion error:", databaseError);

      return NextResponse.json(
        {
          error:
            "The PDF file was removed, but its database record could not be deleted. Please contact support.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Document deleted successfully.",
    });
  } catch (error) {
    console.error("PDF deletion error:", error);

    return NextResponse.json(
      { error: "Something went wrong while deleting this PDF." },
      { status: 500 }
    );
  }
}
