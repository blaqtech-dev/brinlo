
import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { getAccountStatus } from "@/lib/supabase/account-status";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

import { initializePaystackTransaction } from "@/lib/paystack";

const PAYSTACK_PRO_PLAN_CODE = "PLN_lbkuprhqc9iexxx";

export async function POST(request: Request) {
  try {
    // 1. Verify the logged-in user.
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user || !user.email) {
      return NextResponse.json(
        { error: "Please log in before upgrading to BRINLO Pro." },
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
        { error: "Your account is suspended. You cannot start a new subscription." },
        { status: 403 }
      );
    }

    const admin = createAdminClient();

    // 2. Retrieve the Pro plan from the database.
    const { data: plan, error: planError } = await admin
      .from("subscription_plans")
      .select("code, amount_kobo, currency, is_active")
      .eq("code", "pro")
      .eq("is_active", true)
      .single();

    if (planError || !plan) {
      console.error("Pro plan lookup error:", planError);

      return NextResponse.json(
        { error: "The Pro subscription plan is currently unavailable." },
        { status: 500 }
      );
    }

    if (
      plan.amount_kobo !== 250000 ||
      plan.currency !== "NGN"
    ) {
      console.error("Unexpected Pro plan pricing:", plan);

      return NextResponse.json(
        { error: "The Pro subscription pricing is not configured correctly." },
        { status: 500 }
      );
    }

    // 3. Prevent duplicate checkout for an active Pro subscription.
    const { data: existingSubscription, error: subscriptionError } =
      await admin
        .from("user_subscriptions")
        .select("plan_code, status, current_period_end")
        .eq("user_id", user.id)
        .maybeSingle();

    if (subscriptionError) {
      console.error("Subscription lookup error:", subscriptionError);

      return NextResponse.json(
        { error: "Could not check your current subscription." },
        { status: 500 }
      );
    }

    if (
      existingSubscription?.plan_code === "pro" &&
      existingSubscription.status === "active" &&
      new Date(existingSubscription.current_period_end).getTime() >
        Date.now()
    ) {
      return NextResponse.json(
        {
          error: "You already have an active BRINLO Pro subscription.",
          code: "ALREADY_PRO",
        },
        { status: 409 }
      );
    }

    // 4. Generate a unique payment reference.
    const reference = `BRINLO_${randomUUID().replace(/-/g, "")}`;

    // 5. Record the pending transaction before contacting Paystack.
    const { error: transactionError } = await admin
      .from("payment_transactions")
      .insert({
        user_id: user.id,
        plan_code: plan.code,
        provider: "paystack",
        provider_reference: reference,
        amount_kobo: plan.amount_kobo,
        currency: plan.currency,
        status: "pending",
        metadata: {
  payment_type: "subscription",
  plan_code: "pro",
  customer_email: user.email.toLowerCase(),
},
      });

    if (transactionError) {
      console.error("Payment transaction creation error:", transactionError);

      return NextResponse.json(
        { error: "Could not start your payment. Please try again." },
        { status: 500 }
      );
    }

    // 6. Initialize the recurring payment with Paystack.
    const callbackUrl = new URL(
      "/api/payments/callback",
      request.url
    ).toString();

    try {
      const payment = await initializePaystackTransaction({
        email: user.email,
        amount: plan.amount_kobo,
        reference,
        planCode: PAYSTACK_PRO_PLAN_CODE,
        callbackUrl,
        userId: user.id,
      });

      return NextResponse.json({
        success: true,
        authorizationUrl: payment.authorization_url,
        reference: payment.reference,
      });
    } catch (paymentError) {
      console.error("Paystack initialization error:", paymentError);

      // Mark the failed initialization in the transaction history.
      await admin
        .from("payment_transactions")
        .update({ status: "failed" })
        .eq("provider_reference", reference)
        .eq("user_id", user.id);

      return NextResponse.json(
        { error: "Paystack could not initialize your payment. Please try again." },
        { status: 502 }
      );
    }
  } catch (error) {
    console.error("Payment initialization route error:", error);

    return NextResponse.json(
      { error: "Something went wrong while starting your payment." },
      { status: 500 }
    );
  }
}
