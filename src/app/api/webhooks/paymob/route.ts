import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyPaymobHmac } from "@/features/payments/provider";

export async function POST(request: Request) {
  const serverEnv = getServerEnv();
  if (!serverEnv.PAYMOB_HMAC_SECRET) {
    return NextResponse.json({ error: "Paymob HMAC not configured" }, { status: 500 });
  }

  const url = new URL(request.url);
  const hmacParam = url.searchParams.get("hmac") ?? "";
  const body = (await request.json()) as { obj?: Record<string, unknown> };
  const tx = body.obj;

  if (!tx || !verifyPaymobHmac(tx, hmacParam, serverEnv.PAYMOB_HMAC_SECRET)) {
    return NextResponse.json({ error: "Invalid HMAC signature" }, { status: 400 });
  }

  const orderObj = tx.order as { merchant_order_id?: string } | undefined;
  const orderId = orderObj?.merchant_order_id;
  const isSuccess = tx.success === true;

  if (orderId && isSuccess) {
    const admin = createAdminClient();
    const idempotencyKey = `paymob-${String(tx.id)}`;
    await admin.from("payments").upsert(
      {
        order_id: orderId,
        provider: "paymob",
        provider_session_id: String(tx.id),
        idempotency_key: idempotencyKey,
        amount: Number(tx.amount_cents ?? 0) / 100,
        currency: "egp",
        status: "succeeded",
        webhook_payload: tx,
      },
      { onConflict: "idempotency_key" },
    );

    await admin
      .from("orders")
      .update({
        status: "preparing",
        payment_method: "paymob",
        paid_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", orderId)
      .eq("status", "pending_payment");
  }

  return NextResponse.json({ received: true });
}
