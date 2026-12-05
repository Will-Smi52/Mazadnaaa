# التقرير الهندسي والتسليمي الشامل — منصة مزادنا (Mazadna)

**إعداد:** فريق التطوير المتكامل (مدير المشروع، UI/UX، Frontend، Backend & Database، Cybersecurity، QA & Testing)  
**تاريخ التسليم:** 5 ديسمبر 2026  
**رابط المنصة الحي:** https://mazadnaa.vercel.app  
**مستودع الكود (GitHub - خاص):** https://github.com/Will-Smi52/Mazadnaa  
**قاعدة البيانات (Supabase):** مشروع `xvudyntqdmyjtiodqwbj`  
**السوبر أدمن الرسمي:** `mazadnaa.eg@gmail.com`

---

## ١. الملخص التنفيذي والمنهجية الهندسية

تم بناء وتطوير منصة **مزادنا** كمنصة مزادات إلكترونية حية لحظة بلحظة (Real-Time Live Auctions) مصممة على غرار المتاجر الكبرى (مثل أمازون ونون) مع فصل تام بين تجربة **الزائر/المشتري** و**السوبر أدمن**، وتعمل على بنية سحابية حديثة (Static CDN على Vercel + PostgreSQL / Realtime / Auth / Storage / Edge Functions على Supabase).

### المنهجية المتبعة في التصميم والتطوير:
1. **تجربة مستخدم أولاً (Storefront-First UX):** إزالة أي حواجز بصرية في الصفحة الرئيسية حتى تظهر كروت المنتجات المضغوطة فوراً في أول شاشة، مع بحث وفلاتر وتصنيفات وترتيب ونظام صفحات (`25 / 50 / 100 / الكل`).
2. **الأمان في قلب قاعدة البيانات (Database-Enforced Security):** كل القواعد الحساسة (المزايدة الذرّية، التمديد التلقائي، التحقق من اكتمال بيانات العميل، الحظر، السعر الاحتياطي السري `Reserve Price`، تأكيد الدفع، والإشعارات) تُنفّذ داخل PostgreSQL عبر دوال `SECURITY DEFINER` وسياسات `RLS` وليس في المتصفح فقط.
3. **الفصل التام للأدوار (Role Separation):** القائمة الجانبية (`☰`) تتغير تلقائياً حسب الصلاحية؛ السوبر أدمن يرى أدوات إدارة المنصة فقط، بينما المستخدم العادي يرى حسابه ومزايداته وطلباته وتوصيله ومدفوعاته فقط، والزائر يرى المتجر كاملاً.
4. **قابلية التشغيل المزدوج (Demo & Live):** وجود `DemoDB` محلي و`LiveDB` متصل بـ Supabase بنفس الواجهة البرمجية لتسهيل الاختبار والتطوير.

---

## ٢. دورة العمل والمنطق التجاري الكامل (End-to-End Flow)

```text
[1] السوبر أدمن يضيف المنتج (كود تلقائي 10001+ / 6 صور Drive أو رفع مباشر / حد أدنى وأقصى / Reserve سري)
       │  (أو يستورد عشرات المنتجات دفعة واحدة من شيت Excel)
       ▼
[2] فتح مزاد (مباشر الآن أو مجدول لوقت قادم) ──► يظهر فوراً في الرئيسية index.html
       │
       ▼
[3] العميل يسجل حساباً (الاسم + إيميل حقيقي + كلمة مرور + موبايل بشريحة شبكة حقيقية)
       │  • حظر نطاقات Temp-Mail تلقائياً
       │  • التحقق من بادئات شرائح الموبايل حسب الدولة (فودافون/أورنج/اتصالات/WE...)
       ▼
[4] المزايدة الحية في auction.html (مزايدة سريعة أو مخصصة + Anti-Sniping آخر 60 ثانية)
       │  • تحديث لحظي للسعر لكل الزوار عبر Supabase Realtime
       │  • إشعار فوري (🔔) للمزايد السابق عند تجاوز مزايدته (Outbid)
       ▼
[5] انتهاء المزاد (تلقائياً عند 00:00:00 عبر finalize_expired_auction أو يدوياً عبر close_auction)
       │  • مقارنة أعلى مزايدة مع السعر الاحتياطي السري (product_reserves)
       ├─► أقل من Reserve: يُقفل بدون بيع ولا يُكشف السعر السري + إشعار للمشاركين والمالك
       └─► تجاوز Reserve: يتحدد الفائز + إشعار فوري للفائز والمالك + شريط المراحل الـ 4
       │
       ▼
[6] مرحلة الدفع والشحن والتسليم:
       ├─► الدفع الإلكتروني عبر Stripe (create-stripe-checkout ◄──► verify-stripe-payment)
       │   أو الدفع عند الاستلام (COD)
       ▼
[7] تحول تلقائي إلى orders.html (بانتظار الدفع ──► جاري التجهيز ──► تم الشحن + رقم تتبع ──► تم التسليم)
    مع تحديث فوري عند العميل في account.html وإشعار لحظي (🔔) في كل خطوة.
```

---

## ٣. جرد شامل لجميع ملفات المشروع ودور كل ملف

### أ. صفحات الويب (HTML Pages)
| الملف | الدور والمستخدم المستهدف |
|---|---|
| [index.html](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/index.html) | الصفحة الرئيسية للمتجر: كروت المزادات المضغوطة، بحث (يشمل كود المنتج `#10001`)، فلترة بالتصنيفات، ترتيب، نظام صفحات (`25/50/100/الكل`)، ونافذة تسجيل الدخول/إنشاء الحساب بتبويبين. |
| [auction.html](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/auction.html) | غرفة المزاد المباشر: معرض حتى 6 صور، شارة كود المنتج، عداد تنازلي، مزايدة سريعة ومخصصة، قفل تلقائي عند انتهاء الوقت، شريط مراحل الفوز الـ 4، ونافذة الدفع وتأكيد عنوان الشحن. |
| [account.html](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/account.html) | بوابة العميل الخاصة: 4 أقسام (بيانات الحساب وعنوان التوصيل، مزايداتي ومنتجاتي، الطلبات والتوصيل مع التتبع، والمدفوعات). |
| [admin.html](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/admin.html) | لوحة تحكم السوبر أدمن: إضافة/تعديل/حذف المنتجات (مع رفع صورة وضغطها، و3 خانات سعر تشمل الـ Reserve السري)، استيراد وتصدير شيت Excel (كود `10001+` و6 صور Google Drive)، فتح/تعديل/قفل/حذف المزادات، تحديد متعدد، وصفحات. |
| [orders.html](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/orders.html) | إدارة الطلبات والشحن للسوبر أدمن: متابعة المزادات المباعة، بيانات وعنوان الفائز، أزرار 1-Click (`تأكيد الدفع` / `شحن الطلب` / `تم التسليم` / `واتساب`)، إدخال شركة الشحن ورقم التتبع، وتصدير Excel/PDF. |
| [users.html](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/users.html) | إدارة العملاء والتوثيق للسوبر أدمن: إضافة/حذف/توثيق/حظر العملاء، عرض الشبكة والموبايل، بحث، فلاتر، تحديد متعدد، وتصدير Excel/PDF. |
| [dashboard.html](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/dashboard.html) | لوحة المؤشرات والإحصائيات: إجمالي المستخدمين والمزادات والمبيعات، رسم بياني لآخر 14 يوم، وتصدير التقارير Excel/PDF. |
| [logs.html](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/logs.html) | سجل النشاط الكامل (Audit Log): بحث وفلترة بنوع الحدث وترتيب وتصدير Excel/PDF. |
| [privacy.html](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/privacy.html) | صفحة سياسة الخصوصية الرسمية للمنصة وتطبيق الأندرويد. |

### ب. ملفات البرمجة والتنسيق (JavaScript & CSS)
| الملف | المسؤولية البرمجية |
|---|---|
| [assets/js/config.js](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/assets/js/config.js) | الإعدادات المركزية: رابط ومفتاح Supabase، السوبر أدمن (`mazadnaa.eg@gmail.com`)، قيم الزيادة، مدة Anti-Sniping (`60` ثانية)، ورابط بوابة الدفع الخارجي الاختياري. |
| [assets/js/db.js](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/assets/js/db.js) | طبقة البيانات الموحدة (`DemoDB` و`LiveDB`): كل عمليات المنتجات، المزادات، المزايدات، العملاء، الطلبات والشحن، Stripe Checkout، والإشعارات اللحظية. |
| [assets/js/chrome.js](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/assets/js/chrome.js) | الترويسة الموحدة: زر القائمة الجانبية الذكي `☰` (يفصل قائمة السوبر أدمن عن قائمة العميل)، جرس الإشعارات اللحظي `🔔`، وأيقونات اللغة والمظهر عكس اللوجو. |
| [assets/js/ui.js](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/assets/js/ui.js) | الأدوات المشتركة: `esc()` لمنع XSS، `normalizeImageUrl()` لتحويل روابط Google Drive لصور مباشرة، ضغط الصور على Canvas، المؤقتات التنازلية، التنبيهات Toast، والتقسيم لصفحات (`paginateList` / `renderPager`). |
| [assets/js/reports.js](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/assets/js/reports.js) | محرك التقارير والاستيراد والتحقق: استيراد/تصدير Excel (عبر SheetJS)، طباعة/تصدير PDF عربي RTL، حظر نطاقات Temp-Mail، والتحقق من بادئات شرائح الموبايل حسب الدولة. |
| [assets/js/home.js](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/assets/js/home.js) | منطق الصفحة الرئيسية: البحث (مع حماية ضد تعبئة المتصفح التلقائية)، الفلاتر، الترتيب، الصفحات، وتبويبات الدخول/التسجيل. |
| [assets/js/auction.js](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/assets/js/auction.js) | منطق غرفة المزاد: معرض الـ 6 صور، المزايدة السريعة والمخصصة، بوابة استكمال البيانات، الإغلاق التلقائي عند انتهاء الوقت، شريط مراحل الطلب، والتحويل لـ Stripe. |
| [assets/js/account.js](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/assets/js/account.js) | منطق بوابة العميل (`account.html`). |
| [assets/js/admin.js](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/assets/js/admin.js) | منطق لوحة التحكم (CRUD المنتجات والمزادات، استيراد/تصدير Excel وPDF، والتحديد المتعدد). |
| [assets/js/orders.js](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/assets/js/orders.js) | منطق إدارة الطلبات والشحن والتتبع. |
| [assets/js/users.js](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/assets/js/users.js) | منطق إدارة العملاء (إضافة/حذف/توثيق/حظر/تصدير). |
| [assets/js/dashboard.js](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/assets/js/dashboard.js) | منطق لوحة المؤشرات والرسوم البيانية وتصدير تقاريرها. |
| [assets/js/logs.js](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/assets/js/logs.js) | منطق سجل النشاط والبحث والفلترة والتصدير. |
| [assets/js/i18n.js](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/assets/js/i18n.js) | محرك الترجمة الفورية عربي/إنجليزي (`RTL` / `LTR`) وتنسيق الأرقام والتواريخ. |
| [assets/js/theme.js](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/assets/js/theme.js) | محرك المظهر (تلقائي / فاتح / غامق) قبل رسم الصفحة لمنع الوميض. |
| [assets/css/style.css](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/assets/css/style.css) | نظام التصميم الكامل (الهوية الفحمي/الزمردي/الفضي + الوضع الفاتح، خط `IBM Plex Sans Arabic` + `Inter`، عرض الموبايل `≤600px` والتابلت `≤900px`). |

### ج. قاعدة البيانات والباك إند (Supabase SQL & Edge Functions)
| الملف | الدور |
|---|---|
| [supabase/setup-complete.sql](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/supabase/setup-complete.sql) | التأسيس الكامل للجداول الأساسية، `place_bid`، `is_admin`، الصلاحيات، ومخزن الصور `product-images`. |
| [supabase/users-verification-upgrade.sql](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/supabase/users-verification-upgrade.sql) | حقول الموبايل والشبكة والتوثيق والحظر + منع تكرار رقم الموبايل (`UNIQUE`). |
| [supabase/reserve-and-winner-upgrade.sql](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/supabase/reserve-and-winner-upgrade.sql) | جدول `product_reserves` السري + دالة `close_auction` المرجعة لبيانات الفائز. |
| [supabase/catalog-and-account-upgrade.sql](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/supabase/catalog-and-account-upgrade.sql) | تسلسل كود المنتج `10001+` + مصفوفة الـ 6 صور `images` + عنوان التوصيل `city` و`address`. |
| [supabase/security-hardening.sql](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/supabase/security-hardening.sql) | تشديد `place_bid` لمنع المزايدة بدون استكمال الاسم والموبايل. |
| [supabase/orders-shipping-upgrade.sql](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/supabase/orders-shipping-upgrade.sql) | أعمدة الشحن والتتبع + دالة `confirm_order_payment` + دالة `finalize_expired_auction` + صلاحيات إضافة وحذف العملاء. |
| [supabase/notifications-upgrade.sql](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/supabase/notifications-upgrade.sql) | جدول `notifications` + المشغلات التلقائية (Outbid، فوز، خسارة، دفع، شحن، تسليم، وتنبيهات المالك). |
| [supabase/functions/create-stripe-checkout/index.ts](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/supabase/functions/create-stripe-checkout/index.ts) | إنشاء جلسة دفع حقيقية على Stripe Checkout. |
| [supabase/functions/verify-stripe-payment/index.ts](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/supabase/functions/verify-stripe-payment/index.ts) | التحقق السيرفري من إتمام الدفع عبر Stripe قبل تحويل الطلب إلى `paid`. |
| [supabase/functions/notify-auction-winner/index.ts](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/supabase/functions/notify-auction-winner/index.ts) | إرسال إيميلات الفوز والدفع والشحن للفائز والسوبر أدمن عبر Resend. |

### د. التشغيل المحلي، النشر، والأندرويد (DevOps & PWA/TWA)
| الملف | الدور |
|---|---|
| [server.js](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/server.js) و[package.json](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/package.json) | خادم محلي بدون حزم خارجية (`npm start`) + سكريبت فحص الاتصال الحي (`npm run check:live`). |
| [scripts/check-live.js](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/scripts/check-live.js) | فحص جاهزية جداول Supabase الحية. |
| [sw.js](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/sw.js) و[manifest.webmanifest](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/manifest.webmanifest) | إعدادات PWA والتخزين المؤقت (معطّل على `localhost` لتسهيل التطوير). |
| [vercel.json](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/vercel.json) و[.vercelignore](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/.vercelignore) | إعدادات الاستضافة الثابتة على Vercel وحجب ملفات الـ SQL والسكريبتات عن النشر العام (`404`). |
| [.well-known/assetlinks.json](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/.well-known/assetlinks.json) و[mazadna.apk](file:///c:/Users/Z/Downloads/mazadna-handover/mazadna-web/mazadna.apk) | ملفات ربط تطبيق الأندرويد (TWA) بالموقع. |

---

## ٤. تقرير مراجعة فريق العمل (Security, QA & Architecture Sign-Off)

- **فريق الأمن السيبراني (Cybersecurity):**
  - عزل `product_reserves` بـ RLS للسوبر أدمن فقط.
  - تمرير كل المدخلات المعروضة عبر `esc()` لمنع ثغرات XSS.
  - منع تزييف الدفع من المتصفح (Stripe يتحقق سيرفرياً في `verify-stripe-payment`، و`confirm_order_payment` محمية بـ `winner_id = auth.uid()`).
  - حجب ملفات `supabase/` و`scripts/` و`.env` في `.vercelignore`.
  - حظر نطاقات Temp-Mail + فرض رقم موبايل صحيح + منع الحسابات المحظورة من داخل `place_bid`.
- **فريق الجودة والاختبار (QA):**
  - تم التحقق من صياغة جميع ملفات JavaScript (`node --check`)، وفحص استجابة الصفحات الحية على Vercel (`readyState: READY`)، وفحص عزل الجداول الحية على Supabase.
- **ملاحظات ما قبل التشغيل التجاري الكامل (Checklist خارج الكود):**
  1. التأكد من تشغيل أحدث ملفي SQL في Supabase SQL Editor: `catalog-and-account-upgrade.sql` و`notifications-upgrade.sql` (و`security-hardening.sql` / `orders-shipping-upgrade.sql` إن لم تُشغّل).
  2. عند الرغبة في تفعيل **Stripe** و**إيميلات Resend** و**فحص شرائح Twilio**: نشر الـ 3 Edge Functions على Supabase وإضافة مفاتيح `STRIPE_SECRET_KEY` و`RESEND_API_KEY` في Supabase Secrets.
  3. ربط مستودع `Will-Smi52/Mazadnaa` في إعدادات Vercel Git ليصبح `git push -4` كافياً للنشر التلقائي مستقبلاً.
