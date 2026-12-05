# مزادنا (Mazadna) — منصة المزادات المباشرة والتجارة الإلكترونية

منصة مزادات حية وتجارة إلكترونية مبنية على **Next.js (App Router)** + **TypeScript (Strict)** + **Tailwind CSS** + **Supabase (Postgres, Auth SSR, Realtime, Storage, pg_cron)** + **Stripe & Paymob**.

## التشغيل السريع (أمر واحد)

```bash
cp .env.example .env.local && pnpm install && pnpm dev
```

## الأوامر الأساسية
- `pnpm dev`: تشغيل خادم التطوير
- `pnpm build`: بناء نسخة الإنتاج
- `pnpm lint`: فحص ESLint
- `pnpm typecheck`: فحص TypeScript
- `pnpm test`: تشغيل اختبارات Vitest الوحدوية
- `pnpm test:e2e`: تشغيل اختبارات Playwright E2E

## الوثائق الهندسية
- `docs/AUDIT.md` — التدقيق الأمني والبرمجي للنظام السابق
- `docs/ARCHITECTURE.md` — المعمارية وبنية المجلدات
- `docs/PRODUCT-SPEC.md` — مواصفات المنتج وقائمة التكافؤ الوظيفي
- `docs/DESIGN-SYSTEM.md` — نظام التصميم وDesign Tokens
- `docs/SECURITY.md` — نموذج التهديدات STRIDE ومعايير الأمان
- `docs/RUNBOOK.md` — دليل التشغيل والنشر والطوارئ
- `docs/FINAL-REPORT.md` — التقرير النهائي وما يتطلب إعداده للإطلاق
