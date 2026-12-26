
import "server-only";

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY;

const PAYSTACK_BASE_URL = "https://api.paystack.co";

if (!PAYSTACK_SECRET_KEY) {
  throw new Error("Missing PAYSTACK_SECRET_KEY environment variable.");
}

type PaystackResponse<T> = {
  status: boolean;
  message: string;
  data: T;
};

export type PaystackInitializeData = {
  authorization_url: string;
  access_code: string;
  reference: string;
};


export type PaystackVerifyData = {
  id: number;
  status: string;
  reference: string;
  amount: number;
  currency: string;
  paid_at: string | null;
  customer: {
    customer_code: string;
    email: string;
  };
  plan?: {
    plan_code: string;
  };
  metadata?: {
    user_id?: string;
    plan_code?: string;
    payment_type?: string;
  };
};


export type PaystackSubscriptionData = {
  subscription_code: string;
  email_token: string;
  status: string;
  amount: number;
  domain: string;
  customer: {
    customer_code: string;
    email: string;
  };
  plan: {
    plan_code: string;
    name: string;
    interval: string;
    currency: string;
  };
};


async function paystackRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${PAYSTACK_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
    cache: "no-store",
  });

  const result =
    (await response.json()) as PaystackResponse<T>;

  if (!response.ok || !result.status) {
    throw new Error(
      result.message || "Paystack request failed."
    );
  }

  return result.data;
}

export async function initializePaystackTransaction(data: {
  email: string;
  amount: number;
  reference: string;
  planCode: string;
  callbackUrl: string;
  userId: string;
}) {
  return paystackRequest<PaystackInitializeData>(
    "/transaction/initialize",
    {
      method: "POST",
      body: JSON.stringify({
        email: data.email,
        amount: data.amount,
        reference: data.reference,
        plan: data.planCode,
        callback_url: data.callbackUrl,
        metadata: {
          user_id: data.userId,
          plan_code: "pro",
          payment_type: "subscription",
        },
      }),
    }
  );
}

export async function verifyPaystackTransaction(
  reference: string
) {
  return paystackRequest<PaystackVerifyData>(
    `/transaction/verify/${encodeURIComponent(reference)}`,
    {
      method: "GET",
    }
  );
}



export async function disablePaystackSubscription(data: {
  subscriptionCode: string;
  emailToken: string;
}) {
  return paystackRequest<Record<string, unknown>>(
    "/subscription/disable",
    {
      method: "POST",
      body: JSON.stringify({
        code: data.subscriptionCode,
        token: data.emailToken,
      }),
    }
  );
}



export async function fetchPaystackSubscription(
  subscriptionCode: string
) {
  return paystackRequest<PaystackSubscriptionData>(
    `/subscription/${encodeURIComponent(subscriptionCode)}`,
    {
      method: "GET",
    }
  );
}
