import Stripe from "stripe";
import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const serverEnv = getServerEnv();
  if (!serverEnv.STRIPE_SECRET_KEY || !serverEnv.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Stripe webhook not configured" }, { status: 500 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  const rawBody = await request.text();
  const stripe = new Stripe(serverEnv.STRIPE_SECRET_KEY);

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, serverEnv.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid signature" },
      { status: 400 },
    );
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const orderId = session.metadata?.order_id;
    if (orderId && session.payment_status === "paid") {
      const admin = createAdminClient();
      const idempotencyKey = `stripe-${event.id}`;

      const { error: payErr } = await admin.from("payments").upsert(
        {
          order_id: orderId,
          provider: "stripe",
          provider_session_id: session.id,
          idempotency_key: idempotencyKey,
          amount: (session.amount_total ?? 0) / 100,
          currency: session.currency ?? "egp",
          status: "succeeded",
          webhook_payload: event as unknown as Record<string, unknown>,
        },
        { onConflict: "idempotency_key" },
      );

      if (!payErr) {
        await admin
          .from("orders")
          .update({
            status: "preparing",
            payment_method: "stripe",
            paid_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", orderId)
          .eq("status", "pending_payment");
      }
    }
  }

  return NextResponse.json({ received: true });
}
