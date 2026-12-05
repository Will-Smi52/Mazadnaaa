# المعمارية الهندسية — منصة مزادنا (`ARCHITECTURE.md`)

**المسؤول:** Tech Lead / Solution Architect  
**النسخة:** 2.0 (Next.js App Router + Supabase)

---

## ١. المبادئ الحاكمة
1. **Database as Source of Truth:** المزايدة الذرّية، التمديد (Anti-Sniping)، المزايدة الوكيلة، الاحتياطي السري (`product_reserves`)، وإغلاق المزادات (`pg_cron`)، وآلة حالات الطلبات، والصلاحيات (`user_roles`) تُحسم جميعها داخل PostgreSQL.
2. **Zero Client Trust:** المتصفح للعرض والتفاعل فقط. لا يُحسب سعر ولا يُغلق مزاد ولا يُؤكد دفع من العميل.
3. **Server Components Default:** كل الصفحات تبدأ كـ Server Components مع `@supabase/ssr`؛ ويُحصر `"use client"` في العدّاد المتزامن مع السيرفر، المزايدة اللحظية، والنماذج التفاعلية.
4. **Locale & Direction First:** مسارات `/ar` (الأساسية، RTL) و`/en` (LTR) عبر `next-intl`، مع Tailwind Logical Properties (`ms-`, `me-`, `ps-`, `pe-`).

---

## ٢. بنية المجلدات
```text
src/
  app/
    [locale]/
      (storefront)/     # المتجر: الرئيسية، البحث، التصنيفات، المزاد
      (account)/        # حسابي، مزايداتي، المراقبة، الطلبات، المدفوعات
      (auth)/           # دخول، تسجيل، استعادة كلمة المرور
      (admin)/admin/    # لوحة الإدارة: منتجات، مزادات، طلبات، عملاء، مؤشرات، سجل، إعدادات، بائعين
    api/
      webhooks/stripe/  # Stripe Webhook (تحقق توقيع + Idempotency)
      webhooks/paymob/  # Paymob HMAC Webhook
      health/           # فحص الجاهزية
  components/
    ui/                 # shadcn/ui primitives
    layout/             # Header, Footer, Theme/Locale toggles, Mobile nav
    auction/            # Countdown, BidPanel, ProxyBid, BidFeed, Gallery
    product/            # ProductCard, FilterBar, SearchAutocomplete
  features/
    auctions/           # schemas, queries, actions, types
    bids/
    orders/
    payments/           # PaymentProvider interface + Stripe/Paymob/COD
    users/
    notifications/
    catalog/
    sellers/
  lib/
    env.ts              # Zod env validation
    supabase/           # client.ts, server.ts, admin.ts
    i18n/
    utils.ts
```

---

## ٣. استراتيجية العرض والأداء (Rendering & Caching)
| المسار | الاستراتيجية | المبرر |
|---|---|---|
| `/[locale]` (الرئيسية) | ISR (`revalidate = 30`) + `revalidateTag('auctions')` | سرعة LCP فائقة مع تحديث فوري عند إضافة/إغلاق مزاد |
| `/[locale]/categories/[slug]` | ISR (`revalidate = 60`) | فهرسة SEO ممتازة وتقليل الضغط على القاعدة |
| `/[locale]/auctions/[id]` | SSR (`dynamic = 'force-dynamic'`) + Realtime Client Island | سعر ووقت السيرفر لحظياً عند الفتح + تحديث فوري عبر WebSockets |
| `/[locale]/(account)/*` & `admin/*` | SSR محمي عبر `middleware.ts` + Server Guards | بيانات خاصة لا تُخزن في CDN |

---

## ٤. مزامنة وقت السيرفر (Server Clock Sync)
كل صفحة مزاد تمرر `serverNow` (توقيت Postgres/Next.js) إلى العدّاد لحساب `clockOffset = serverNow - Date.now()`. يُستخدم `Date.now() + clockOffset` في جميع الحسابات لضمان تطابق العدّاد حتى لو كانت ساعة جهاز المستخدم غير مضبوطة.
