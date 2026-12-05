# نموذج التهديدات والأمان — منصة مزادنا (`SECURITY.md`)

**المسؤول:** Security Engineer (AppSec)

---

## ١. نمذجة التهديدات (STRIDE)
| التهديد | المسار المستهدف | المعالجة المطبقة |
|---|---|---|
| **Spoofing (انتحال الهوية)** | تزوير صلاحية الأدمن أو تأكيد الدفع | جدول `user_roles` محمي بـ RLS + `is_admin()` (`SECURITY DEFINER SET search_path = ''`) + إزالة `ADMIN_EMAILS` من المتصفح. |
| **Tampering (التلاعب)** | تعديل `is_blocked` أو `phone_verified` أو مبلغ الدفع | Trigger `guard_profile_sensitive_columns` يمنع تعديل الحقول الحساسة من غير الأدمن؛ ومبالغ الدفع تُحسب من `orders.total_amount` بالخادم وتُعتمد فقط من Stripe/Paymob Webhook الموقّع. |
| **Repudiation (الإنكار)** | إنكار المزايدة أو تعديلات الإدارة | جدول `bids` غير قابل للتعديل + `activity_log` + تخزين `ip_hash` و`webhook_payload`. |
| **Information Disclosure** | كشف السعر الاحتياطي أو `proxy_bids` أو `bidder_id` | `product_reserves` معزول بـ RLS؛ `proxy_bids` للمزايد فقط؛ واجهة العرض تستخدم `public_auction_bids` لإخفاء `bidder_id`. |
| **Denial of Service** | إغراق المزايدة أو التسجيل بالروبوتات | دعم Upstash Redis Rate Limiting + Cloudflare Turnstile + قفل الصف `SELECT ... FOR UPDATE` + حد أقصى لتمديدات Anti-Sniping. |
| **Elevation of Privilege** | تصعيد الصلاحيات عبر RLS أو `search_path` | كل دوال `SECURITY DEFINER` مضبوطة بـ `set search_path = ''` مع فحص داخلي للصلاحيات. |

---

## ٢. ترويسات الأمان ورفع الملفات
- ترويسات `HSTS`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy` مفعّلة في `next.config.ts`.
- فحص الأسرار عبر `gitleaks` في GitHub Actions CI.
