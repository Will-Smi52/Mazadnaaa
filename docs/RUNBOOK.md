# دليل التشغيل والطوارئ — منصة مزادنا (`RUNBOOK.md`)

**المسؤول:** DevOps / SRE

---

## ١. التشغيل المحلي بأمر واحد
```bash
cp .env.example .env.local
pnpm install && pnpm dev
```

## ٢. النشر (Staging ثم Production)
1. تطبيق الـ Migrations على بيئة Staging: `supabase db push`
2. التحقق من اجتياز بوابات الجودة: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`
3. تفعيل `pg_cron` في Supabase Dashboard لمراقبة وظيفة `mazadna-finalize-auctions`.
4. ضبط Webhooks:
   - Stripe: `https://<domain>/api/webhooks/stripe` (`checkout.session.completed`)
   - Paymob: `https://<domain>/api/webhooks/paymob`

## ٣. خطة الرجوع عند الحوادث (Rollback)
- في Vercel: اختيار Deployment السابق وتفعيل **Promote to Production** فوراً.
- في قاعدة البيانات: استعادة Snapshot ما قبل الترحيل عبر `pg_restore` (انظر `docs/MIGRATION-PLAN.md`).
