
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";

import { getAccountStatus } from "@/lib/supabase/account-status";


const MAX_FILE_SIZE = 50 * 1024 * 1024;



export async function GET() {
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

  try {
  const accountStatus = await getAccountStatus(user.id);

  if (accountStatus === "suspended") {
    return NextResponse.json(
      { error: "Your account is temporarily suspended." },
      { status: 403 }
    );
  }
} catch {
  return NextResponse.json(
    { error: "Unable to verify account status." },
    { status: 503 }
  );
}

  try {
    // Determine the current month in Nigeria time.
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Lagos",
      year: "numeric",
      month: "2-digit",
    }).formatToParts(new Date());

    const year = parts.find((part) => part.type === "year")?.value;
    const month = parts.find((part) => part.type === "month")?.value;

    if (!year || !month) {
      throw new Error("Unable to determine current month.");
    }

    const monthStart = new Date(
      `${year}-${month}-01T00:00:00+01:00`
    );

    const nextMonthStart = new Date(monthStart);
    nextMonthStart.setUTCMonth(nextMonthStart.getUTCMonth() + 1);

    // Check the user's active subscription.
    const { data: subscription, error: subscriptionError } =
      await supabase
        .from("user_subscriptions")
        .select("plan_code, status, current_period_start, current_period_end")
        .eq("user_id", user.id)
        .eq("status", "active")
        .lte("current_period_start", new Date().toISOString())
        .gt("current_period_end", new Date().toISOString())
        .maybeSingle();

    if (subscriptionError) throw subscriptionError;

    const planCode = subscription?.plan_code ?? "free";

    // Get the allowance configured for the user's plan.
    const { data: plan, error: planError } = await supabase
      .from("subscription_plans")
      .select("limits")
      .eq("code", planCode)
      .maybeSingle();

    if (planError) throw planError;

    const limits = plan?.limits as
      | { pdf_upload_total?: number }
      | null;

    const limit =
      limits?.pdf_upload_total ?? (planCode === "pro" ? 50 : 3);

    // Count this month's uploaded PDFs.
    const { count, error: countError } = await supabase
      .from("documents")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("created_at", monthStart.toISOString())
      .lt("created_at", nextMonthStart.toISOString());

    if (countError) throw countError;

    const used = count ?? 0;

    return NextResponse.json({
      success: true,
      planCode,
      used,
      limit,
      remaining: Math.max(0, limit - used),
      resetsAt: nextMonthStart.toISOString(),
    });
  } catch (error) {
    console.error("PDF upload usage error:", error);

    return NextResponse.json(
      { error: "Unable to load your PDF upload allowance." },
      { status: 500 }
    );
  }
}




export async function POST(request: Request) {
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


  try {
  const accountStatus = await getAccountStatus(user.id);

  if (accountStatus === "suspended") {
    return NextResponse.json(
      { error: "Your account is temporarily suspended." },
      { status: 403 }
    );
  }
} catch {
  return NextResponse.json(
    { error: "Unable to verify account status." },
    { status: 503 }
  );
}


try {
  const accountStatus = await getAccountStatus(user.id);

  if (accountStatus === "suspended") {
    return NextResponse.json(
      { error: "Your account is temporarily suspended." },
      { status: 403 }
    );
  }
} catch {
  return NextResponse.json(
    { error: "Unable to verify account status." },
    { status: 503 }
  );
}
  let filePath = "";

  try {
    const body = await request.json();

    if (
      typeof body.filePath !== "string" ||
      typeof body.title !== "string" ||
      !body.filePath.trim() ||
      !body.title.trim()
    ) {
      return NextResponse.json(
        { error: "Invalid upload information." },
        { status: 400 }
      );
    }

    filePath = body.filePath.trim();

    // Only allow the authenticated user's storage folder.
    if (
      !filePath.startsWith(`${user.id}/`) ||
      filePath.split("/").includes("..")
    ) {
      return NextResponse.json(
        { error: "Invalid file location." },
        { status: 403 }
      );
    }

    // Download the actual stored file, not a hash supplied by the browser.
    const { data: pdf, error: downloadError } = await supabase.storage
      .from("student-pdfs")
      .download(filePath);

    if (downloadError || !pdf) {
      return NextResponse.json(
        { error: "Unable to verify the uploaded PDF." },
        { status: 400 }
      );
    }

    const fileBuffer = Buffer.from(await pdf.arrayBuffer());

    if (fileBuffer.length === 0 || fileBuffer.length > MAX_FILE_SIZE) {
      await supabase.storage.from("student-pdfs").remove([filePath]);

      return NextResponse.json(
        { error: "Invalid PDF file size." },
        { status: 400 }
      );
    }

    if (fileBuffer.subarray(0, 5).toString() !== "%PDF-") {
      await supabase.storage.from("student-pdfs").remove([filePath]);

      return NextResponse.json(
        { error: "The uploaded file is not a valid PDF." },
        { status: 400 }
      );
    }

    // Calculate SHA-256 from the actual PDF contents.
    const contentHash = createHash("sha256")
      .update(fileBuffer)
      .digest("hex");

    // Check whether this user already owns identical content.
    const { data: existingDocument, error: duplicateCheckError } =
      await supabase
        .from("documents")
        .select("id")
        .eq("user_id", user.id)
        .eq("content_hash", contentHash)
        .maybeSingle();

    if (duplicateCheckError) {
      await supabase.storage.from("student-pdfs").remove([filePath]);

      return NextResponse.json(
        { error: "Unable to check for duplicate documents." },
        { status: 500 }
      );
    }

    if (existingDocument) {
      await supabase.storage.from("student-pdfs").remove([filePath]);

      return NextResponse.json(
        {
          error: "You've already uploaded this PDF. Open it from your library instead.",
        },
        { status: 409 }
      );
    }

    const title = body.title.trim().replace(/\.pdf$/i, "").slice(0, 200);

   const { data: uploadResult, error: uploadError } = await supabase.rpc(
  "create_document_with_upload_limit",
  {
    p_title: title,
    p_file_path: filePath,
    p_file_size: fileBuffer.length,
    p_content_hash: contentHash,
  }
);

if (uploadError) {
  await supabase.storage.from("student-pdfs").remove([filePath]);

  console.error("PDF upload database error:", uploadError);

  return NextResponse.json(
    { error: "Unable to save your document." },
    { status: 500 }
  );
}

const result = uploadResult as {
  success?: boolean;
  code?: string;
  documentId?: string;
  used?: number;
  limit?: number;
  planCode?: string;
  upgradeRequired?: boolean;
  upgradeUrl?: string;
} | null;

if (!result?.success) {
  await supabase.storage.from("student-pdfs").remove([filePath]);

  if (result?.code === "PDF_UPLOAD_LIMIT_REACHED") {
    return NextResponse.json(
      {
        error: "You've reached your monthly PDF upload limit.",
        code: result.code,
        used: result.used,
        limit: result.limit,
        planCode: result.planCode,
        upgradeRequired: result.upgradeRequired,
        upgradeUrl: result.upgradeUrl,
      },
      { status: 403 }
    );
  }

  if (result?.code === "DUPLICATE_PDF") {
    return NextResponse.json(
      {
        error: "You've already uploaded this PDF. Open it from your library instead.",
      },
      { status: 409 }
    );
  }

  return NextResponse.json(
    { error: "Unable to save your document." },
    { status: 500 }
  );
}

return NextResponse.json(
  {
    success: true,
    documentId: result.documentId,
    used: result.used,
    limit: result.limit,
    planCode: result.planCode,
    message: "Your PDF was uploaded successfully!",
  },
  { status: 201 }
);
  } catch (error) {
    if (filePath) {
      await supabase.storage.from("student-pdfs").remove([filePath]);
    }

    console.error("PDF upload verification error:", error);

    return NextResponse.json(
      { error: "Something went wrong while verifying your PDF." },
      { status: 500 }
    );
  }
}
