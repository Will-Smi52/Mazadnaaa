// Supabase Edge Function: إنشاء جلسة دفع حقيقية على Stripe Checkout
// النشر: supabase functions deploy create-stripe-checkout
// المتغيرات المطلوبة في Supabase Edge Function Secrets:
//   STRIPE_SECRET_KEY  (sk_test_... أو sk_live_...)
//   SITE_URL           (https://mazadnaa.vercel.app)

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) {
      return new Response(JSON.stringify({ ok: false, reason: "STRIPE_NOT_CONFIGURED" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { auction_id, product_title, amount, customer_email, currency = "egp" } = await req.json();
    const siteUrl = Deno.env.get("SITE_URL") || "https://mazadnaa.vercel.app";
    const unitAmount = Math.round(Number(amount) * 100);

    const params = new URLSearchParams();
    params.set("mode", "payment");
    params.set("success_url", `${siteUrl}/auction.html?id=${encodeURIComponent(auction_id)}&stripe_session={CHECKOUT_SESSION_ID}`);
    params.set("cancel_url", `${siteUrl}/auction.html?id=${encodeURIComponent(auction_id)}&pay=1`);
    if (customer_email) params.set("customer_email", customer_email);
    params.set("line_items[0][price_data][currency]", currency);
    params.set("line_items[0][price_data][product_data][name]", product_title || `Mazadna Auction #${auction_id}`);
    params.set("line_items[0][price_data][unit_amount]", String(unitAmount));
    params.set("line_items[0][quantity]", "1");
    params.set("metadata[auction_id]", String(auction_id));

    const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });
    const session = await res.json();
    if (!res.ok) {
      return new Response(JSON.stringify({ ok: false, error: session.error?.message || "Stripe error" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ ok: true, url: session.url, session_id: session.id }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
