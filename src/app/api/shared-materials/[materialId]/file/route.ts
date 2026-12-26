
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAccountStatus } from "@/lib/supabase/account-status";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ materialId: string }> }
) {
  try {
    const { materialId } = await params;

    // 1. Verify the logged-in student.
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please log in to access this material." },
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

    // 2. Check that the student can access this shared listing.
    // RLS allows owners and other students to see published public listings.
    const { data: material, error: materialError } = await supabase
      .from("shared_materials")
      .select("id, document_id, owner_id, visibility, status")
      .eq("id", materialId)
      .maybeSingle();

    if (materialError || !material) {
      return NextResponse.json(
        { error: "Material not found or access denied." },
        { status: 404 }
      );
    }

    const isOwner = material.owner_id === user.id;
    const isPublic =
      material.visibility === "public" &&
      material.status === "published";

    if (!isOwner && !isPublic) {
      return NextResponse.json(
        { error: "You are not allowed to access this material." },
        { status: 403 }
      );
    }

    if (!material.document_id || material.status === "removed") {
      return NextResponse.json(
        { error: "This material is not an available PDF." },
        { status: 404 }
      );
    }

    // 3. Use admin access only after authorization.
    // The service-role key never reaches the browser.
    const admin = createAdminClient();

    const { data: document, error: documentError } = await admin
      .from("documents")
      .select("file_path, mime_type")
      .eq("id", material.document_id)
      .eq("user_id", material.owner_id)
      .maybeSingle();

    if (documentError || !document || !document.file_path) {
      return NextResponse.json(
        { error: "The original PDF could not be found." },
        { status: 404 }
      );
    }

    if (document.mime_type !== "application/pdf") {
      return NextResponse.json(
        { error: "This file is not a PDF." },
        { status: 400 }
      );
    }

    // 4. Generate a temporary link to the private PDF.
    const { data: signedUrl, error: signedUrlError } = await admin.storage
      .from("student-pdfs")
      .createSignedUrl(document.file_path, 60 * 5);

    if (signedUrlError || !signedUrl?.signedUrl) {
      return NextResponse.json(
        { error: "Unable to prepare the PDF. Please try again." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      signedUrl: signedUrl.signedUrl,
    });
  } catch (error) {
    console.error("Shared PDF access error:", error);

    return NextResponse.json(
      { error: "Something went wrong while opening this PDF." },
      { status: 500 }
    );
  }
}
