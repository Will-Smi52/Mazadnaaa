"use server";

import { revalidateTag } from "next/cache";
import { headers } from "next/headers";
import { createHash } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { placeBidSchema, toggleWatchlistSchema } from "./schemas";

export interface BidActionResult {
  ok: boolean;
  error?: string;
  data?: {
    amount: number;
    ends_at: string;
    extensions_used: number;
  };
}

export async function placeBidAction(input: {
  auctionId: string;
  amount: number;
  maxProxyAmount?: number | null;
}): Promise<BidActionResult> {
  const parsed = placeBidSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "قيمة المزايدة غير صالحة" };
  }

  const supabase = await createClient();
  const hdrs = await headers();
  const forwarded = hdrs.get("x-forwarded-for") ?? "unknown";
  const ipHash = createHash("sha256").update(forwarded).digest("hex").slice(0, 16);

  const { data, error } = await supabase.rpc("place_bid", {
    p_auction_id: parsed.data.auctionId,
    p_amount: parsed.data.amount,
    p_max_proxy_amount: parsed.data.maxProxyAmount ?? null,
    p_ip_hash: ipHash,
  });

  if (error) {
    const errorMap: Record<string, string> = {
      not_authenticated: "يرجى تسجيل الدخول أولاً للمزايدة",
      account_blocked: "هذا الحساب محظور من المزايدة",
      profile_incomplete: "يرجى استكمال الاسم ورقم الموبايل في حسابك أولاً",
      auction_not_found: "المزاد غير موجود",
      auction_not_open: "المزاد غير مفتوح حالياً",
      auction_not_started: "المزاد لم يبدأ بعد",
      auction_ended: "انتهى وقت المزاد",
      cannot_bid_own_auction: "لا يمكنك المزايدة على مزادك الخاص",
      already_highest_bidder: "أنت بالفعل صاحب أعلى مزايدة حالياً",
      bid_too_low: "المزايدة أقل من الحد الأدنى المطلوب",
    };
    return { ok: false, error: errorMap[error.message] ?? error.message };
  }

  revalidateTag("auctions");
  return {
    ok: true,
    data: data as BidActionResult["data"],
  };
}

export async function toggleWatchlistAction(auctionId: string): Promise<{ ok: boolean; watched: boolean }> {
  const parsed = toggleWatchlistSchema.safeParse({ auctionId });
  if (!parsed.success) return { ok: false, watched: false };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, watched: false };

  const { data: existing } = await supabase
    .from("watchlist")
    .select("auction_id")
    .eq("user_id", user.id)
    .eq("auction_id", parsed.data.auctionId)
    .maybeSingle();

  if (existing) {
    await supabase
      .from("watchlist")
      .delete()
      .eq("user_id", user.id)
      .eq("auction_id", parsed.data.auctionId);
    return { ok: true, watched: false };
  }

  await supabase.from("watchlist").insert({
    user_id: user.id,
    auction_id: parsed.data.auctionId,
  });
  return { ok: true, watched: true };
}
