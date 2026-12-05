// Supabase Edge Function: إرسال إيميل تلقائي للمالك وللفائز عند الفوز أو تأكيد الدفع
import { serve } from "https://deno.land/std@0.177.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function sendEmail(apiKey: string, to: string, subject: string, html: string) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "Mazadna <onboarding@resend.dev>", to: [to], subject, html }),
  });
  return res.ok;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const body = await req.json();
    const apiKey = Deno.env.get("RESEND_API_KEY");
    const adminEmail = Deno.env.get("ADMIN_EMAIL") || "mazadnaa.eg@gmail.com";
    const siteUrl = Deno.env.get("SITE_URL") || "https://mazadnaa.vercel.app";

    if (!apiKey) {
      return new Response(JSON.stringify({ ok: false, reason: "RESEND_API_KEY not configured" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { event, auction_id, product_title, reserve_met, winning_amount, winner_email, winner_name, winner_phone, city, address, payment_method, highest_bid } = body;
    const payLink = `${siteUrl}/auction.html?id=${encodeURIComponent(auction_id)}&pay=1`;

    if (event === "payment_confirmed") {
      await sendEmail(
        apiKey,
        adminEmail,
        `تم الدفع — جاهز للشحن: ${product_title}`,
        `<div dir="rtl" style="font-family:sans-serif;line-height:1.8">
          <h2>تم تأكيد الدفع من العميل — يرجى تجهيز الشحن</h2>
          <p>المنتج: <strong>${product_title}</strong></p>
          <p>المبلغ: <strong>${winning_amount} ج.م</strong> (${payment_method || "-"})</p>
          <p>العميل: <strong>${winner_name || "-"}</strong> | ${winner_email || "-"} | ${winner_phone || "-"}</p>
          <p>العنوان: <strong>${city || "-"} — ${address || "-"}</strong></p>
          <p><a href="${siteUrl}/orders.html">فتح صفحة الطلبات والشحن</a></p>
        </div>`
      );
      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (reserve_met && winner_email) {
      await sendEmail(
        apiKey,
        winner_email,
        `مبروك! فزت بمزاد ${product_title} — مزادنا`,
        `<div dir="rtl" style="font-family:sans-serif;line-height:1.8">
          <h2>مبروك يا ${winner_name || "عزيزنا"}!</h2>
          <p>فزت بمزاد <strong>${product_title}</strong> بمبلغ <strong>${winning_amount} ج.م</strong>.</p>
          <p><a href="${payLink}" style="display:inline-block;background:#128a6f;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold">إتمام الدفع وتأكيد الشحن الآن</a></p>
        </div>`
      );
      await sendEmail(
        apiKey,
        adminEmail,
        `فائز جديد بمزاد ${product_title}`,
        `<div dir="rtl" style="font-family:sans-serif;line-height:1.8">
          <h2>تم إغلاق المزاد بنجاح (تجاوز السعر الاحتياطي Reserve)</h2>
          <p>المنتج: <strong>${product_title}</strong></p>
          <p>السعر النهائي: <strong>${winning_amount} ج.م</strong></p>
          <p>بيانات الفائز: <strong>${winner_name || "-"}</strong> | ${winner_email} | ${winner_phone || "-"}</p>
          <p><a href="${siteUrl}/orders.html">متابعة الطلب والشحن</a></p>
        </div>`
      );
    } else {
      await sendEmail(
        apiKey,
        adminEmail,
        `انتهى مزاد ${product_title} بدون الوصول للحد الاحتياطي`,
        `<div dir="rtl" style="font-family:sans-serif;line-height:1.8">
          <h2>انتهى المزاد ولم يصل للسعر الاحتياطي (Reserve)</h2>
          <p>المنتج: <strong>${product_title}</strong></p>
          <p>أعلى مزايدة: <strong>${highest_bid || 0} ج.م</strong></p>
        </div>`
      );
    }

    return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: String(e) }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
