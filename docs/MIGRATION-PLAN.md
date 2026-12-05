# خطة ترحيل البيانات الحية والرجوع (`MIGRATION-PLAN.md`)

**المسؤول:** Senior Backend / Database Engineer & DevOps

---

## ١. استراتيجية الترحيل الآمن (Zero Data Loss)
1. **النسخ الاحتياطي الإلزامي (Snapshot):** قبل أي عملية، أخذ نسخة احتياطية كاملة (`pg_dump --format=custom`) من قاعدة الإنتاج `xvudyntqdmyjtiodqwbj`.
2. **تجربة الترحيل (Dry-Run) على Staging:**
   - استعادة النسخة في مشروع Staging مستقل.
   - تطبيق الـ 4 Migrations بالترتيب (`0001` ← `0004`).
   - ترحيل أدوار المشرفين من `profiles.is_admin = true` إلى `public.user_roles (user_id, 'super_admin')`.
   - ترحيل الطلبات القديمة من حقول `auctions (payment_status, shipping_status, tracking_number...)` إلى جداول `orders`, `payments`, `shipments` عبر سكربت `INSERT ... ON CONFLICT DO NOTHING`.
3. **التحقق:** تشغيل `supabase/tests/01_rls_and_bidding.test.sql` ومطابقة أعداد المنتجات والمزادات والمزايدات والطلبات.

---

## ٢. خطة الرجوع (Rollback Plan)
في حال فشل أي اختبار على الإنتاج:
1. إيقاف التوجيه إلى تطبيق Next.js وإعادة توجيه DNS/Vercel إلى حزمة `legacy/` الثابتة.
2. استعادة Snapshot قاعدة البيانات من قبل الترحيل (`pg_restore`).
3. مراجعة السجلات في `activity_log` وSentry قبل إعادة المحاولة.
