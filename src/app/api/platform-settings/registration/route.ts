
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  try {
    const admin = createAdminClient();

    const { data, error } = await admin
      .from("platform_settings")
      .select("registration_enabled")
      .eq("id", "00000000-0000-0000-0000-000000000001")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: "Unable to check registration status." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      registrationEnabled: data.registration_enabled,
    });
  } catch {
    return NextResponse.json(
      { error: "Something went wrong." },
      { status: 500 }
    );
  }
}
