import Stripe from "stripe";
import { createHmac } from "crypto";
import { getServerEnv, getClientEnv } from "@/lib/env";

export type PaymentProviderName = "stripe" | "paymob";

export interface CheckoutInput {
  orderId: string;
  auctionId: string;
  title: string;
  amountEgp: number;
  customerEmail?: string;
  locale: string;
}

export interface CheckoutResult {
  provider: PaymentProviderName;
  redirectUrl: string;
  sessionId: string;
}

export interface PaymentProvider {
  name: PaymentProviderName;
  createCheckoutSession(input: CheckoutInput): Promise<CheckoutResult>;
}

export class StripePaymentProvider implements PaymentProvider {
  name: PaymentProviderName = "stripe";

  async createCheckoutSession(input: CheckoutInput): Promise<CheckoutResult> {
    const serverEnv = getServerEnv();
    const clientEnv = getClientEnv();
    if (!serverEnv.STRIPE_SECRET_KEY) {
      throw new Error("Stripe is not configured");
    }

    const stripe = new Stripe(serverEnv.STRIPE_SECRET_KEY);
    const siteUrl = clientEnv.NEXT_PUBLIC_SITE_URL;
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        customer_email: input.customerEmail,
        success_url: `${siteUrl}/${input.locale}/account?payment=success&order_id=${encodeURIComponent(input.orderId)}`,
        cancel_url: `${siteUrl}/${input.locale}/account?payment=cancelled&order_id=${encodeURIComponent(input.orderId)}`,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "egp",
              unit_amount: Math.round(input.amountEgp * 100),
              product_data: {
                name: input.title,
              },
            },
          },
        ],
        metadata: {
          order_id: input.orderId,
          auction_id: input.auctionId,
        },
      },
      { idempotencyKey: `checkout-${input.orderId}-${Math.round(input.amountEgp * 100)}` },
    );

    if (!session.url) throw new Error("Failed to create Stripe checkout URL");
    return {
      provider: "stripe",
      redirectUrl: session.url,
      sessionId: session.id,
    };
  }
}

export class PaymobPaymentProvider implements PaymentProvider {
  name: PaymentProviderName = "paymob";

  async createCheckoutSession(input: CheckoutInput): Promise<CheckoutResult> {
    const serverEnv = getServerEnv();
    if (!serverEnv.PAYMOB_API_KEY || !serverEnv.PAYMOB_INTEGRATION_ID || !serverEnv.PAYMOB_IFRAME_ID) {
      throw new Error("Paymob is not configured");
    }

    // 1. Auth token
    const authRes = await fetch("https://accept.paymob.com/api/auth/tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: serverEnv.PAYMOB_API_KEY }),
    });
    const authData = (await authRes.json()) as { token?: string };
    if (!authData.token) throw new Error("Paymob auth failed");

    // 2. Register order
    const amountCents = Math.round(input.amountEgp * 100);
    const orderRes = await fetch("https://accept.paymob.com/api/ecommerce/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        auth_token: authData.token,
        delivery_needed: false,
        amount_cents: amountCents,
        currency: "EGP",
        merchant_order_id: input.orderId,
        items: [{ name: input.title, amount_cents: amountCents, quantity: 1 }],
      }),
    });
    const orderData = (await orderRes.json()) as { id?: number };
    if (!orderData.id) throw new Error("Paymob order creation failed");

    // 3. Payment key
    const keyRes = await fetch("https://accept.paymob.com/api/acceptance/payment_keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        auth_token: authData.token,
        amount_cents: amountCents,
        expiration: 3600,
        order_id: orderData.id,
        currency: "EGP",
        integration_id: Number(serverEnv.PAYMOB_INTEGRATION_ID),
        billing_data: {
          email: input.customerEmail ?? "customer@mazadna.eg",
          first_name: "Mazadna",
          last_name: "Buyer",
          phone_number: "+201000000000",
          apartment: "NA",
          floor: "NA",
          street: "NA",
          building: "NA",
          shipping_method: "NA",
          postal_code: "NA",
          city: "Cairo",
          country: "EG",
          state: "Cairo",
        },
      }),
    });
    const keyData = (await keyRes.json()) as { token?: string };
    if (!keyData.token) throw new Error("Paymob payment key failed");

    return {
      provider: "paymob",
      redirectUrl: `https://accept.paymob.com/api/acceptance/iframes/${serverEnv.PAYMOB_IFRAME_ID}?payment_token=${encodeURIComponent(keyData.token)}`,
      sessionId: String(orderData.id),
    };
  }
}

export function verifyPaymobHmac(payload: Record<string, unknown>, receivedHmac: string, secret: string): boolean {
  const fields = [
    "amount_cents",
    "created_at",
    "currency",
    "error_occured",
    "has_parent_transaction",
    "id",
    "integration_id",
    "is_3d_secure",
    "is_auth",
    "is_capture",
    "is_refunded",
    "is_standalone_payment",
    "is_voided",
    "order",
    "owner",
    "pending",
    "source_data.pan",
    "source_data.sub_type",
    "source_data.type",
    "success",
  ];

  const getNested = (obj: Record<string, unknown>, path: string): string => {
    const parts = path.split(".");
    let cur: unknown = obj;
    for (const p of parts) {
      if (cur && typeof cur === "object" && p in cur) {
        cur = (cur as Record<string, unknown>)[p];
      } else {
        return "";
      }
    }
    return String(cur ?? "");
  };

  const concatenated = fields.map((f) => getNested(payload, f)).join("");
  const computed = createHmac("sha512", secret).update(concatenated).digest("hex");
  return computed.toLowerCase() === receivedHmac.toLowerCase();
}

export function getPaymentProvider(provider: PaymentProviderName): PaymentProvider {
  return provider === "paymob" ? new PaymobPaymentProvider() : new StripePaymentProvider();
}
