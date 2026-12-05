// مزادنا - الإعدادات المركزية
// بعد إنشاء مشروع Supabase المجاني: ضع الرابط والمفتاح هنا، وأضف إيميل المالك.
// طالما الحقول فاضية، الموقع يعمل في "وضع العرض" ببيانات تجريبية على الجهاز فقط.

export const CONFIG = {
  // من إعدادات المشروع في Supabase: Project Settings > API
  SUPABASE_URL: "https://xvudyntqdmyjtiodqwbj.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_rlxUsOfc5-GS-MCeC8XFCw_XpBLZ9qz",   // مفتاح publishable (آمن للمتصفح مع RLS)

  // السوبر أدمن الرسمي للمنصة
  ADMIN_EMAILS: ["mazadnaa.eg@gmail.com"],

  BRAND: {
    name: "مزادنا",
    tagline: "مزادات حقيقية، لحظة بلحظة",
    currency: "ج.م",
  },

  // قيم الزيادة المتاحة عند المزايدة
  BID_INCREMENTS: [50, 100, 250],

  // لو فاض أقل من كده على النهاية، أي مزايدة تمدد الوقت (حماية من الخطف الأخير)
  ANTI_SNIPING_SECONDS: 60,

  // رابط بوابة الدفع لتحويل الفائز تلقائياً (Paymob / Fawry / XPay / InstaPay)
  PAYMENT_CHECKOUT_URL: "",
};
