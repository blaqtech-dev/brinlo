
import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";



const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY;
const PAYSTACK_PRO_PLAN_CODE = "PLN_cquxx3e21afriz1";
type PaystackEvent = {
  event?: string;
  data?: Record<string, any>;
};

function verifySignature(
  rawBody: string,
  signature: string | null
): boolean {
  if (!PAYSTACK_SECRET_KEY || !signature) return false;

  if (!/^[a-f0-9]{128}$/i.test(signature)) return false;

  const expected = createHmac("sha512", PAYSTACK_SECRET_KEY)
    .update(rawBody)
    .digest();

  const received = Buffer.from(signature, "hex");

  return (
    expected.length === received.length &&
    timingSafeEqual(expected, received)
  );
}

async function verifyPaystackTransaction(reference: string) {
  const response = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    {
      headers: {
        Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
      },
      cache: "no-store",
    }
  );

  const result = await response.json();

  if (!response.ok || !result.status) {
    throw new Error("Could not verify Paystack transaction.");
  }

  return result.data;
}

export async function POST(request: Request) {
  if (!PAYSTACK_SECRET_KEY) {
    return NextResponse.json(
      { error: "Payment configuration error." },
      { status: 500 }
    );
  }

  const rawBody = await request.text();

  const signature = request.headers.get("x-paystack-signature");

  if (!verifySignature(rawBody, signature)) {
    return NextResponse.json(
      { error: "Invalid webhook signature." },
      { status: 401 }
    );
  }

  let event: PaystackEvent;

  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { error: "Invalid webhook payload." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const data = event.data;

  if (!data) {
    return NextResponse.json({ received: true });
  }

  try {
    switch (event.event) {
     case "charge.success": {
  const reference = data.reference;

  if (typeof reference !== "string" || !reference) {
    throw new Error("Missing transaction reference.");
  }


  // Ignore successful payments belonging to other products.
if (
  Number(data.amount) !== 250000 ||
  data.currency !== "NGN"
) {
  return NextResponse.json({
    received: true,
    ignored: true,
  });
}
  // 1. Verify the transaction directly with Paystack.
  const payment = await verifyPaystackTransaction(reference);

  const customerCode = payment.customer?.customer_code;

  if (
    payment.status !== "success" ||
    payment.reference !== reference ||
    payment.amount !== 250000 ||
    payment.currency !== "NGN" ||
    !customerCode ||
    !payment.paid_at
  ) {
    throw new Error("Verified payment does not match BRINLO Pro.");
  }

  // 2. Find an existing checkout or renewal transaction.
  const { data: existingPayment, error: lookupError } =
    await admin
      .from("payment_transactions")
      .select(
        "id, user_id, plan_code, amount_kobo, currency, status, metadata"
      )
      .eq("provider", "paystack")
      .eq("provider_reference", reference)
      .maybeSingle();

  if (lookupError) throw lookupError;

  let paymentRow = existingPayment;
  let isRenewal = false;

  // 3. If there is no transaction, identify it as a possible renewal.
  if (!paymentRow) {
    const { data: subscription, error: subscriptionError } =
      await admin
        .from("user_subscriptions")
        .select(
          "user_id, provider_customer_code, provider_subscription_code, plan_code"
        )
        .eq("provider", "paystack")
        .eq("provider_customer_code", customerCode)
        .eq("plan_code", "pro")
        .maybeSingle();

    if (subscriptionError) throw subscriptionError;

    if (!subscription) {
      throw new Error(
        "No BRINLO Pro subscription matches this Paystack customer."
      );
    }

    const { error: insertError } = await admin
      .from("payment_transactions")
      .insert({
        user_id: subscription.user_id,
        plan_code: "pro",
        provider: "paystack",
        provider_reference: reference,
        amount_kobo: 250000,
        currency: "NGN",
        status: "pending",
        metadata: {
          payment_type: "subscription_renewal",
          source: "paystack_webhook",
          provider_customer_code: customerCode,
          provider_subscription_code:
            subscription.provider_subscription_code,
        },
      });

    if (insertError && insertError.code !== "23505") {
      throw insertError;
    }

    // Retrieve the newly inserted transaction or an existing
    // transaction created by another webhook attempt.
    const { data: insertedPayment, error: secondLookupError } =
      await admin
        .from("payment_transactions")
        .select(
          "id, user_id, plan_code, amount_kobo, currency, status, metadata"
        )
        .eq("provider", "paystack")
        .eq("provider_reference", reference)
        .single();

    if (secondLookupError) throw secondLookupError;

    paymentRow = insertedPayment;
  }

  // 4. Validate the stored BRINLO payment.
  if (
    paymentRow.plan_code !== "pro" ||
    paymentRow.amount_kobo !== 250000 ||
    paymentRow.currency !== "NGN"
  ) {
    throw new Error("Stored payment does not match BRINLO Pro.");
  }

  if (paymentRow.status === "success") {
    return NextResponse.json({
      received: true,
      alreadyProcessed: true,
    });
  }

  if (paymentRow.status !== "pending") {
    throw new Error("Payment is not pending.");
  }

  isRenewal =
    paymentRow.metadata?.payment_type === "subscription_renewal";

  // 5. Validate the identity of the initial checkout.
  if (!isRenewal) {
    const verifiedUserId = payment.metadata?.user_id;
    const verifiedPlanCode = payment.metadata?.plan_code;
    const verifiedPaymentType = payment.metadata?.payment_type;

    const storedEmail = paymentRow.metadata?.customer_email
      ?.trim()
      .toLowerCase();

    const verifiedEmail = payment.customer?.email
      ?.trim()
      .toLowerCase();

    if (
      verifiedUserId !== paymentRow.user_id ||
      verifiedPlanCode !== "pro" ||
      verifiedPaymentType !== "subscription" ||
      !storedEmail ||
      verifiedEmail !== storedEmail
    ) {
      throw new Error(
        "Initial payment identity does not match BRINLO checkout."
      );
    }
  }

  // 6. For renewals, verify the customer still matches the
  // existing BRINLO Pro subscription.
  if (isRenewal) {
    const { data: subscription, error: renewalLookupError } =
      await admin
        .from("user_subscriptions")
        .select("user_id, provider_customer_code, plan_code")
        .eq("provider", "paystack")
        .eq("provider_customer_code", customerCode)
        .eq("plan_code", "pro")
        .maybeSingle();

    if (renewalLookupError) throw renewalLookupError;

    if (
      !subscription ||
      subscription.user_id !== paymentRow.user_id
    ) {
      throw new Error(
        "Renewal customer does not match the stored BRINLO subscription."
      );
    }
  }

  // 7. Fulfil the verified payment atomically.
  const { error: fulfilmentError } = await admin.rpc(
    "fulfill_paystack_subscription_payment",
    {
      p_reference: reference,
      p_paid_at: payment.paid_at,
      p_customer_code: customerCode,
      p_is_renewal: isRenewal,
    }
  );

  if (fulfilmentError) throw fulfilmentError;

  return NextResponse.json({ received: true });
}

  
case "subscription.create": {
  const subscriptionCode = data.subscription_code;
  const customerCode = data.customer?.customer_code;
  const customerEmail = data.customer?.email
    ?.trim()
    .toLowerCase();

  const planCode =
    typeof data.plan === "string"
      ? data.plan
      : data.plan?.plan_code;

      // Ignore subscriptions belonging to other products.
if (planCode !== PAYSTACK_PRO_PLAN_CODE) {
  return NextResponse.json({
    received: true,
    ignored: true,
  });
}

  const emailToken = data.email_token;

  if (
    typeof subscriptionCode !== "string" ||
    !subscriptionCode ||
    typeof customerCode !== "string" ||
    !customerCode ||
    !customerEmail ||
    planCode !== PAYSTACK_PRO_PLAN_CODE ||
    typeof emailToken !== "string" ||
    !emailToken.trim()
  ) {
    throw new Error("Invalid BRINLO subscription event or missing credentials.");
  }

  // First, try to identify an existing BRINLO subscription
  // using the exact Paystack customer code.
  const { data: existingSubscription, error: existingSubscriptionError } =
    await admin
      .from("user_subscriptions")
      .select("user_id")
      .eq("provider", "paystack")
      .eq("provider_customer_code", customerCode)
      .eq("plan_code", "pro")
      .maybeSingle();

  if (existingSubscriptionError) {
    throw existingSubscriptionError;
  }

  let paymentQuery = admin
    .from("payment_transactions")
    .select("id, user_id, status, metadata")
    .eq("provider", "paystack")
    .eq("plan_code", "pro")
    .in("status", ["pending", "success"])
    .order("created_at", { ascending: false })
    .limit(1);

  if (existingSubscription) {
    // Match the customer to the existing BRINLO account.
    paymentQuery = paymentQuery.eq(
      "user_id",
      existingSubscription.user_id
    );
  } else {
    // During initial checkout, match the saved checkout email.
    paymentQuery = paymentQuery.contains("metadata", {
      customer_email: customerEmail,
    });
  }

  const { data: paymentRows, error: paymentLookupError } =
    await paymentQuery;

  if (paymentLookupError) throw paymentLookupError;

  const paymentRow = paymentRows?.[0];

  if (!paymentRow) {
    throw new Error(
      "Could not match Paystack subscription to a BRINLO payment."
    );
  }

  // Save the email token only in the restricted credentials table.
  const { error: credentialsError } = await admin
    .from("paystack_subscription_credentials")
    .upsert(
      {
        user_id: paymentRow.user_id,
        subscription_code: subscriptionCode,
        email_token: emailToken,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

  if (credentialsError) throw credentialsError;

  // Store non-secret subscription references in payment metadata.
  // The fulfilment RPC uses the subscription code when processing payment.
  const updatedMetadata = {
    ...(paymentRow.metadata || {}),
    provider_subscription_code: subscriptionCode,
    provider_customer_code: customerCode,
  };

  const { error: metadataUpdateError } = await admin
    .from("payment_transactions")
    .update({ metadata: updatedMetadata })
    .eq("id", paymentRow.id);

  if (metadataUpdateError) throw metadataUpdateError;

  // If payment was already fulfilled, update its subscription record.
  // If pending, the fulfilment RPC will save these details later.
  if (paymentRow.status === "success") {
    const { data: updatedSubscriptions, error: subscriptionUpdateError } =
      await admin
        .from("user_subscriptions")
        .update({
          provider_subscription_code: subscriptionCode,
          provider_customer_code: customerCode,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", paymentRow.user_id)
        .eq("provider", "paystack")
        .eq("plan_code", "pro")
        .select("id");

    if (subscriptionUpdateError) throw subscriptionUpdateError;

    if (!updatedSubscriptions || updatedSubscriptions.length === 0) {
      throw new Error(
        "Payment is successful but its BRINLO subscription record was not found."
      );
    }
  }

  return NextResponse.json({ received: true });
}

      case "subscription.not_renew": {
        const subscriptionCode = data.subscription_code;

        if (!subscriptionCode) {
          throw new Error("Missing subscription code.");
        }

        const { error } = await admin
          .from("user_subscriptions")
          .update({ cancel_at_period_end: true })
          .eq("provider", "paystack")
          .eq("provider_subscription_code", subscriptionCode);

        if (error) throw error;

        return NextResponse.json({ received: true });
      }

   case "subscription.disable": {
  const subscriptionCode = data.subscription_code;

  if (!subscriptionCode) {
    throw new Error("Missing subscription code.");
  }

  // Preserve access if the user's paid period has not ended.
  const { error: cancellationError } = await admin
    .from("user_subscriptions")
    .update({ cancel_at_period_end: true })
    .eq("provider", "paystack")
    .eq("provider_subscription_code", subscriptionCode);

  if (cancellationError) throw cancellationError;

  // Only expire subscriptions whose paid period has ended.
  const { error: expiryError } = await admin
    .from("user_subscriptions")
    .update({ status: "expired" })
    .eq("provider", "paystack")
    .eq("provider_subscription_code", subscriptionCode)
    .eq("status", "active")
    .lte("current_period_end", new Date().toISOString());

  if (expiryError) throw expiryError;

  return NextResponse.json({ received: true });
}

     case "invoice.payment_failed": {
  const invoiceCode = data.invoice_code;
  const invoiceAmount = data.amount;
  const subscriptionCode = data.subscription?.subscription_code;
  const customerCode = data.customer?.customer_code;

  // Ignore failed invoices belonging to other products.
if (Number(invoiceAmount) !== 250000) {
  return NextResponse.json({
    received: true,
    ignored: true,
  });
}

  if (
    typeof invoiceCode !== "string" ||
    !invoiceCode ||
    typeof invoiceAmount !== "number" ||
    !subscriptionCode ||
    !customerCode
  ) {
    throw new Error("Invalid failed subscription invoice.");
  }

  if (invoiceAmount !== 250000) {
    throw new Error("Failed invoice amount does not match BRINLO Pro.");
  }

  // Identify the correct BRINLO Pro subscription.
  const { data: subscription, error: subscriptionError } =
    await admin
      .from("user_subscriptions")
      .select("user_id, plan_code, provider_customer_code")
      .eq("provider", "paystack")
      .eq("provider_subscription_code", subscriptionCode)
      .eq("provider_customer_code", customerCode)
      .eq("plan_code", "pro")
      .maybeSingle();

  if (subscriptionError) throw subscriptionError;

  if (!subscription) {
    throw new Error(
      "Could not match failed invoice to a BRINLO Pro subscription."
    );
  }

  // Record the failed invoice without changing the user's paid access.
  const { error: insertError } = await admin
    .from("payment_transactions")
    .insert({
      user_id: subscription.user_id,
      plan_code: "pro",
      provider: "paystack",
      provider_reference: `invoice:${invoiceCode}`,
      amount_kobo: invoiceAmount,
      currency: "NGN",
      status: "failed",
      metadata: {
        payment_type: "subscription_renewal_failed",
        invoice_code: invoiceCode,
        provider_subscription_code: subscriptionCode,
        provider_customer_code: customerCode,
        failure_reason:
          typeof data.description === "string"
            ? data.description
            : "Subscription payment failed.",
        period_start: data.period_start ?? null,
        period_end: data.period_end ?? null,
        source: "paystack_webhook",
      },
    });

  // Duplicate invoice notifications must not create duplicate records.
  if (insertError && insertError.code !== "23505") {
    throw insertError;
  }

  return NextResponse.json({
    received: true,
    recorded: !insertError,
  });
}

case "invoice.create":
case "invoice.update":
  // These events do not independently grant Pro access.
  // Successful charges are handled by charge.success.
  return NextResponse.json({ received: true });

      default:
        // Acknowledge events BRINLO does not need to process.
        return NextResponse.json({ received: true });
    }
  } catch (error) {
    console.error("BRINLO Paystack webhook error:", error);

    return NextResponse.json(
      { error: "Webhook processing failed." },
      { status: 500 }
    );
  }
}
