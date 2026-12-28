
import { createAdminClient } from "../../../../lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function getPreviousWeekStartInLagos(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  const localDate = new Date(
    Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day)
    )
  );

  // Find Monday of the current Nigerian calendar week.
  const day = localDate.getUTCDay();
  const daysSinceMonday = (day + 6) % 7;

  localDate.setUTCDate(
    localDate.getUTCDate() - daysSinceMonday - 7
  );

  return localDate.toISOString().slice(0, 10);
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");

  if (!cronSecret || authorization !== `Bearer ${cronSecret}`) {
    return Response.json(
      { success: false, message: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const weekStart = getPreviousWeekStartInLagos();
    const supabase = createAdminClient();

    const { data, error } = await supabase.rpc(
      "close_weekly_competition_internal",
      {
        p_week_start: weekStart,
      }
    );

    if (error) {
      console.error("Weekly prize closure failed:", error);

      return Response.json(
        {
          success: false,
          message: "Could not close the weekly competition.",
        },
        { status: 500 }
      );
    }

    return Response.json({
      success: true,
      weekStart,
      result: data,
    });
  } catch (error) {
    console.error("Weekly prize cron error:", error);

    return Response.json(
      {
        success: false,
        message: "An unexpected error occurred.",
      },
      { status: 500 }
    );
  }
}
