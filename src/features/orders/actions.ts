"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getPaymentProvider, type PaymentProviderName } from "@/features/payments/provider";

const checkoutSchema = z.object({
  orderId: z.string().uuid(),
  provider: z.enum(["stripe", "paymob"]),
  locale: z.enum(["ar", "en"]).default("ar"),
});

export async function startCheckoutAction(input: {
  orderId: string;
  provider: PaymentProviderName;
  locale: "ar" | "en";
}) {
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "بيانات الدفع غير صالحة" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "يرجى تسجيل الدخول" };

  const { data: order } = await supabase
    .from("orders")
    .select("id, auction_id, buyer_id, total_amount, status, auction:auctions(product:products(title))")
    .eq("id", parsed.data.orderId)
    .maybeSingle();

  if (!order || order.buyer_id !== user.id) {
    return { ok: false, error: "الطلب غير موجود" };
  }
  if (order.status !== "pending_payment") {
    return { ok: false, error: "هذا الطلب مدفوع بالفعل أو غير قابل للدفع" };
  }

  const auctionRel = order.auction as unknown as { product?: { title?: string } } | null;
  const title = auctionRel?.product?.title ?? `Order #${order.id.slice(0, 8)}`;

  const gateway = getPaymentProvider(parsed.data.provider);
  const session = await gateway.createCheckoutSession({
    orderId: order.id,
    auctionId: order.auction_id,
    title,
    amountEgp: Number(order.total_amount),
    customerEmail: user.email,
    locale: parsed.data.locale,
  });

  return { ok: true, redirectUrl: session.redirectUrl };
}

const codSchema = z.object({
  orderId: z.string().uuid(),
  governorate: z.string().min(2),
  city: z.string().min(2),
  streetAddress: z.string().min(5),
});

export async function confirmCodAction(input: {
  orderId: string;
  governorate: string;
  city: string;
  streetAddress: string;
}) {
  const parsed = codSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "يرجى استكمال عنوان التوصيل" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_cod_order", {
    p_order_id: parsed.data.orderId,
    p_governorate: parsed.data.governorate,
    p_city: parsed.data.city,
    p_street_address: parsed.data.streetAddress,
  });

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}
