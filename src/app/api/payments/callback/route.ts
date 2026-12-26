
import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import { verifyPaystackTransaction } from "@/lib/paystack";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const reference = url.searchParams.get("reference");

  const pricingUrl = new URL("/pricing", request.url);

  if (!reference) {
    pricingUrl.searchParams.set("payment", "invalid");
    return NextResponse.redirect(pricingUrl);
  }

  try {
    const admin = createAdminClient();

    // 1. Find the original payment record.
    const { data: transaction, error: transactionError } =
      await admin
        .from("payment_transactions")
        .select("*")
        .eq("provider", "paystack")
        .eq("provider_reference", reference)
        .maybeSingle();

    if (transactionError || !transaction) {
      console.error("Payment record lookup error:", transactionError);

      pricingUrl.searchParams.set("payment", "not-found");
      return NextResponse.redirect(pricingUrl);
    }

    // 2. Verify the transaction directly with Paystack.
    const payment = await verifyPaystackTransaction(reference);

    // 3. Validate all important payment details.
   const validPayment =
  payment.status === "success" &&
  payment.reference === reference &&
  payment.amount === transaction.amount_kobo &&
  payment.currency === transaction.currency &&
  payment.customer?.customer_code &&
  payment.paid_at;

    const metadataValid =
      payment.metadata?.user_id === transaction.user_id &&
      payment.metadata?.plan_code === "pro" &&
      payment.metadata?.payment_type === "subscription";

    if (
      !validPayment ||
      !metadataValid ||
      payment.amount !== 250000 ||
      payment.currency !== "NGN" ||
      !payment.customer?.customer_code ||
      !payment.paid_at
    ) {
      console.error("Paystack verification details did not match.");

      pricingUrl.searchParams.set("payment", "verification-failed");
      return NextResponse.redirect(pricingUrl);
    }

    // 4. Atomically mark the payment successful and activate Pro.
    const { error: fulfilmentError } = await admin.rpc(
      "fulfill_paystack_subscription_payment",
      {
        p_reference: reference,
        p_paid_at: payment.paid_at,
        p_customer_code: payment.customer.customer_code,
      }
    );

    if (fulfilmentError) {
      console.error("Subscription activation error:", fulfilmentError);

      pricingUrl.searchParams.set("payment", "activation-failed");
      return NextResponse.redirect(pricingUrl);
    }

    pricingUrl.searchParams.set("payment", "success");

    return NextResponse.redirect(pricingUrl);
  } catch (error) {
    console.error("Paystack callback error:", error);

    pricingUrl.searchParams.set("payment", "error");
    return NextResponse.redirect(pricingUrl);
  }
}
