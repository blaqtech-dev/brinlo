
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAccountStatus } from "@/lib/supabase/account-status";

const MAX_FILE_SIZE = 50 * 1024 * 1024;

export async function POST() {
  try {
    // Verify the logged-in user.
    const supabase = await createClient();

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
    // Use admin access only for this authenticated user's records.
    const adminSupabase = createAdminClient();

    const { data: documents, error: documentsError } =
      await adminSupabase
        .from("documents")
        .select("id, title, file_path")
        .eq("user_id", user.id)
        .is("content_hash", null)
        .limit(20);

    if (documentsError) {
      throw new Error("Unable to retrieve documents for verification.");
    }

    const results: Array<{
      title: string;
      status: string;
    }> = [];

    for (const document of documents ?? []) {
      try {
        // Ensure the file belongs to this user's Storage folder.
        if (!document.file_path.startsWith(`${user.id}/`)) {
          results.push({
            title: document.title,
            status: "Invalid storage path",
          });
          continue;
        }

        // Download the actual PDF bytes from private Storage.
        const { data: pdf, error: downloadError } =
          await adminSupabase.storage
            .from("student-pdfs")
            .download(document.file_path);

        if (downloadError || !pdf) {
          results.push({
            title: document.title,
            status: "File unavailable",
          });
          continue;
        }

        const fileBuffer = Buffer.from(await pdf.arrayBuffer());

        if (
          fileBuffer.length === 0 ||
          fileBuffer.length > MAX_FILE_SIZE ||
          fileBuffer.subarray(0, 5).toString() !== "%PDF-"
        ) {
          results.push({
            title: document.title,
            status: "Invalid PDF",
          });
          continue;
        }

        // Calculate SHA-256 from the actual PDF contents.
        const contentHash = createHash("sha256")
          .update(fileBuffer)
          .digest("hex");

        // Check whether another document already has this content.
        const { data: existingDocument, error: duplicateError } =
          await adminSupabase
            .from("documents")
            .select("id")
            .eq("user_id", user.id)
            .eq("content_hash", contentHash)
            .neq("id", document.id)
            .maybeSingle();

        if (duplicateError) {
          results.push({
            title: document.title,
            status: "Duplicate check failed",
          });
          continue;
        }

        if (existingDocument) {
          results.push({
            title: document.title,
            status: "Duplicate of an already-hashed document",
          });
          continue;
        }

        // Update only this user's document if its hash is still missing.
        const { error: updateError } = await adminSupabase
          .from("documents")
          .update({ content_hash: contentHash })
          .eq("id", document.id)
          .eq("user_id", user.id)
          .is("content_hash", null);

        if (updateError) {
          if (updateError.code === "23505") {
            results.push({
              title: document.title,
              status: "Duplicate detected",
            });
            continue;
          }

          results.push({
            title: document.title,
            status: "Hash update failed",
          });
          continue;
        }

        results.push({
          title: document.title,
          status: "Hash saved",
        });
      } catch (error) {
        console.error(
          `Hash backfill failed for document ${document.id}:`,
          error
        );

        results.push({
          title: document.title,
          status: "Verification failed",
        });
      }
    }

    return NextResponse.json({
      success: true,
      processed: results.length,
      results,
      message: "Document hash verification completed.",
    });
  } catch (error) {
    console.error("Document hash backfill error:", error);

    return NextResponse.json(
      { error: "Unable to verify older document hashes." },
      { status: 500 }
    );
  }
}
