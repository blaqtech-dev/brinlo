
import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { disablePaystackSubscription } from "@/lib/paystack";

export async function POST() {
  try {
    // Authenticate the user.
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please log in to continue." },
        { status: 401 }
      );
    }

    const admin = createAdminClient();

    // Retrieve this user's subscription.
    const { data: subscription, error: subscriptionError } =
      await admin
        .from("user_subscriptions")
        .select(
          "plan_code, status, provider, provider_subscription_code, current_period_end, cancel_at_period_end"
        )
        .eq("user_id", user.id)
        .maybeSingle();

    if (subscriptionError) throw subscriptionError;

    if (!subscription) {
      return NextResponse.json(
        { error: "Your subscription could not be found." },
        { status: 404 }
      );
    }

    if (
      subscription.plan_code !== "pro" ||
      subscription.provider !== "paystack" ||
      subscription.status !== "active"
    ) {
      return NextResponse.json(
        { error: "You do not have an active Paystack Pro subscription." },
        { status: 400 }
      );
    }

    if (
      new Date(subscription.current_period_end).getTime() <= Date.now()
    ) {
      return NextResponse.json(
        { error: "Your subscription period has already ended." },
        { status: 400 }
      );
    }

    if (subscription.cancel_at_period_end) {
      return NextResponse.json({
        success: true,
        message: "Your subscription is already scheduled for cancellation.",
      });
    }

    const subscriptionCode =
      subscription.provider_subscription_code;

    if (!subscriptionCode) {
      return NextResponse.json(
        { error: "Your Paystack subscription reference is missing." },
        { status: 400 }
      );
    }

    // Retrieve credentials from the secure credentials table.
    const { data: credentials, error: credentialsError } =
      await admin
        .from("paystack_subscription_credentials")
        .select("subscription_code, email_token")
        .eq("user_id", user.id)
        .maybeSingle();

    if (credentialsError) throw credentialsError;

    if (
      !credentials ||
      credentials.subscription_code !== subscriptionCode ||
      !credentials.email_token?.trim()
    ) {
      return NextResponse.json(
        {
          error:
            "Your subscription cancellation credentials are unavailable or do not match your active subscription.",
        },
        { status: 400 }
      );
    }

    // Disable future recurring charges through Paystack.
    await disablePaystackSubscription({
      subscriptionCode: credentials.subscription_code,
      emailToken: credentials.email_token,
    });

    // Keep Pro active until the paid period ends.
    const { data: updatedSubscription, error: updateError } =
      await admin
        .from("user_subscriptions")
        .update({
          cancel_at_period_end: true,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", user.id)
        .eq("provider_subscription_code", subscriptionCode)
        .eq("status", "active")
        .select("user_id")
        .maybeSingle();

    if (updateError) {
      console.error("Subscription cancellation update error:", updateError);

      return NextResponse.json(
        {
          error:
            "Paystack has disabled future renewals, but BRINLO could not update your subscription record. Please contact support.",
        },
        { status: 500 }
      );
    }

    if (!updatedSubscription) {
      return NextResponse.json(
        {
          error:
            "Paystack has disabled future renewals, but BRINLO could not confirm the subscription update. Please contact support.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message:
        "Your subscription has been cancelled successfully. You will keep Pro access until your current billing period ends.",
    });
  } catch (error) {
    console.error("Subscription cancellation error:", error);

    return NextResponse.json(
      {
        error:
          "Unable to cancel your subscription. Please try again or contact support.",
      },
      { status: 500 }
    );
  }
}
