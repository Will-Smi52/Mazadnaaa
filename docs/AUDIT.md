# التدقيق الهندسي والأمني الشامل — منصة مزادنا (Phase 0 Audit)

**التاريخ:** 5 ديسمبر 2026  
**النطاق:** فحص كامل الحزمة الحالية (`mazadna-web`) قبل الترحيل إلى Next.js (App Router) + TypeScript + Supabase Production Architecture.

---

## ١. جرد الملفات وخريطة الاعتماديات (Function & Dependency Map)

### أ. الصفحات والوحدات (Frontend)
| الصفحة | السكربت الرئيسي | الاعتماديات المشتركة |
|---|---|---|
| `index.html` | `home.js` | `db.js`, `ui.js`, `reports.js`, `i18n.js`, `chrome.js`, `theme.js` |
| `auction.html` | `auction.js` | `db.js`, `ui.js`, `reports.js`, `config.js`, `i18n.js`, `chrome.js` |
| `account.html` | `account.js` | `db.js`, `ui.js`, `reports.js`, `i18n.js`, `chrome.js` |
| `admin.html` | `admin.js` | `db.js`, `ui.js`, `reports.js`, `i18n.js`, `chrome.js` |
| `orders.html` | `orders.js` | `db.js`, `ui.js`, `reports.js`, `i18n.js`, `chrome.js` |
| `users.html` | `users.js` | `db.js`, `ui.js`, `reports.js`, `i18n.js`, `chrome.js` |
| `dashboard.html` | `dashboard.js` | `db.js`, `ui.js`, `reports.js`, `i18n.js`, `chrome.js` |
| `logs.html` | `logs.js` | `db.js`, `ui.js`, `reports.js`, `i18n.js`, `chrome.js` |
| `privacy.html` | — | `chrome.js`, `theme.js`, `i18n.js` |

### ب. نموذج البيانات الفعلي في Supabase (Actual Schema)
1. **`profiles`**: `id (PK -> auth.users)`, `display_name`, `phone (UNIQUE partial)`, `country_code`, `phone_verified`, `carrier_type`, `carrier_name`, `is_blocked`, `is_admin`, `address`, `city`, `email`, `created_at`.
2. **`products`**: `id (PK)`, `product_code (SEQ 10001+)`, `title`, `description`, `image_url`, `images (jsonb)`, `category`, `estimate_min`, `estimate_max`, `created_by -> profiles.id`, `created_at`.
3. **`product_reserves`**: `product_id (PK -> products.id)`, `reserve_price`, `updated_at`.
4. **`auctions`**: `id (PK)`, `product_id -> products.id`, `start_price`, `min_increment`, `current_price`, `bid_count`, `starts_at`, `ends_at`, `status (draft|open|closed|cancelled)`, `winner_id -> profiles.id`, `reserve_met`, `payment_status (none|pending_payment|paid|reserve_not_met)`, `payment_method`, `paid_at`, `shipping_status (pending_payment|preparing|shipped|delivered|cancelled)`, `shipping_carrier`, `tracking_number`, `shipping_notes`, `shipped_at`, `delivered_at`, `created_at`.
5. **`bids`**: `id (identity PK)`, `auction_id -> auctions.id`, `bidder_id -> profiles.id`, `amount`, `created_at`.
6. **`notifications`**: `id (identity PK)`, `user_id -> profiles.id`, `type`, `title`, `body`, `link`, `is_read`, `created_at`.
7. **`activity_log`**: `id (identity PK)`, `user_id -> profiles.id`, `actor`, `action`, `details (jsonb)`, `created_at`.

### ج. الدوال والمشغلات (RPCs & Triggers)
- `handle_new_user()` (Trigger on `auth.users`)
- `is_admin()` (`SECURITY DEFINER`)
- `place_bid(p_auction_id, p_amount)` (`SECURITY DEFINER`, `SELECT ... FOR UPDATE`)
- `close_auction(p_auction_id)` (`SECURITY DEFINER`, admin only)
- `close_expired_auctions()` (غير مجدولة)
- `finalize_expired_auction(p_auction_id)` (`SECURITY DEFINER`, granted to `anon, authenticated`)
- `confirm_order_payment(p_auction_id, p_payment_method, p_city, p_address)` (`SECURITY DEFINER`, granted to `authenticated`)
- `notify_on_bid()` & `notify_on_auction_update()` (Triggers on `bids` and `auctions`)

---

## ٢. نتائج التدقيق الأمني والبرمجي (Findings)

### 🔴 حرج (Critical)
1. **تصعيد صلاحيات عبر RLS في `profiles` (`users-verification-upgrade.sql:51-53`)**:
   سياسة `"profiles update self"` تسمح لأي مستخدم مسجل بتحديث أي عمود في صفه:
   `for update using (auth.uid() = id or public.is_admin()) with check (auth.uid() = id or public.is_admin())`.
   يمكن لأي مستخدم تنفيذ `supabase.from('profiles').update({ is_admin: true, is_blocked: false, phone_verified: true }).eq('id', uid)` من المتصفح ليصبح Super Admin فوراً!
2. **تزوير الدفع عبر استدعاء `confirm_order_payment` مباشرة (`orders-shipping-upgrade.sql:17-71`)**:
   الدالة متاحة لـ `authenticated` وتتحقق فقط من `a.winner_id = auth.uid()`. يمكن للفائز استدعاؤها مباشرة من Console المتصفح بـ `p_payment_method = 'stripe'` دون المرور بـ Stripe أو الدفع الفعلي، فيتحول الطلب إلى `paid` و`preparing`!
3. **غياب المصادقة والتوقيع في Edge Functions الثلاث (`supabase/functions/*`)**:
   - `create-stripe-checkout`: لا تتحقق من هوية المستخدم، وتقبل `amount` و`currency` من جسم الطلب القادم من العميل (يمكن تزييف المبلغ إلى `1` جنيه).
   - `verify-stripe-payment`: لا تتحقق من JWT ولا تستخدم Stripe Webhook Signature (`stripe-signature`)، بل تعتمد على رجوع المستخدم للمتصفح (`?stripe_session=...`).
   - `notify-auction-winner`: مفتوحة بدون أي تحقق من الهوية (`Access-Control-Allow-Origin: *`) مما يسمح بإرسال إيميلات مزيفة أو Spam، مع وجود حقن HTML مباشر لأسماء المنتجات والعملاء.

### 🟠 عالي (High)
4. **إغلاق المزادات معتمد على زيارة المتصفح**:
   دالة `finalize_expired_auction` ممنوحة لـ `anon` وتُستدعى فقط عند فتح الصفحة في المتصفح. إذا لم يزر أحد الصفحة، يبقى المزاد `open` ولا يُنشأ طلب ولا تُرسل إشعارات. المطلوب جدولة سيرفرية عبر `pg_cron` كل دقيقة.
5. **تضمين إيميل المالك في الكود (`config.js`, `setup-complete.sql`, `notify-auction-winner`)**:
   `ADMIN_EMAILS: ["mazadnaa.eg@gmail.com"]` مكشوف في المتصفح ويُستخدم في `LiveDB.isAdmin()` قبل فحص قاعدة البيانات. يجب حسم الصلاحيات حصرياً في جدول أدوار (`user_roles`) بالخادم.
6. **تلف برمجي في `assets/js/db.js` (دوال مكررة ومتداخلة)**:
   تم لصق دوال `LiveDB` (تستخدم `this.sb`) مرتين داخل `DemoDB` (السطور 265-398 و554-639)، مما يؤدي إلى انهيار وضع العرض عند إدارة المستخدمين أو الطلبات أو الإشعارات. كما تم لصق دوال `DemoDB` داخل `LiveDB` (السطور 877-953 و1189-1242). وفي `DemoDB.closeAuction` تم تثبيت `winner_id = "demo-user"`.
7. **ثغرات منطق المزايدة و`SECURITY DEFINER`**:
   - جميع دوال `SECURITY DEFINER` تستخدم `set search_path = public` بدل `set search_path = ''`.
   - `bids read all` تكشف `bidder_id` للجميع.
   - لا يوجد منع لمزايدة المزايد الأعلى على نفسه، ولا حد أقصى لتمديدات Anti-Sniping، ولا جدول شرائح زيادة (Bid Increments)، ولا Proxy Bidding، ولا Rate Limiting.

### 🟡 متوسط (Medium)
8. **عدم فصل جدول الطلبات والمدفوعات عن `auctions`**:
   حالة الدفع والشحن والتتبع محشورة داخل جدول `auctions`، ما يمنع تعدد محاولات الدفع، الإلغاء وإعادة الطرح (Second Chance Offer)، الاسترداد (Refund)، أو التوسع لـ Marketplace.
9. **دالة `addUser` في لوحة العملاء (`db.js:955`)**:
   تحاول الإدراج مباشرة في `profiles` بدون إنشاء مستخدم في `auth.users`، ما يفشل بسبب قيد المفتاح الأجنبي `id references auth.users(id)`.
10. **إعادة التوجيه المفتوحة المحتملة وغياب CSP**:
    لا توجد ترويسات أمان (`CSP`, `HSTS`, `X-Content-Type-Options`) في `vercel.json`. كما أن `sw.js` يخزن ملفات ثابتة باستراتيجية Cache-first قد تسبب تقديم نسخ قديمة عند التحديث.

### 🟢 منخفض (Low) ونتائج فحص الأسرار والتخزين
11. **فحص الأسرار وتاريخ Git**:
    - لم يُعثر على مفاتيح سرية مسربة (`sk_live_`, `sk_test_`, `service_role`, `whsec_`, `re_`) في الكود الحالي أو تاريخ `.git`.
    - المفاتيح المكشوفة في `config.js` و`.vercel/project.json` و`.netlify/netlify.toml` هي: `SUPABASE_URL`، `SUPABASE_ANON_KEY` (`sb_publishable_...`)، `ADMIN_EMAILS`، ومعرفات مشاريع Vercel/Netlify وبصمة `assetlinks.json`.
    - **توصية التدوير:** لا حاجة لتدوير `ANON_KEY` لأنه مخصص للمتصفح، ولكن يجب التأكد من تدوير أي مفاتيح تم استخدامها محلياً إن وُجدت، وحذف `.netlify/`, `.vercel/`, `mazadna.apk` من المستودع العام واستخدام `.env` على الخادم فقط.
12. **تنظيف المستودع**:
    ملف `mazadna.apk` (ثنائي داخل Git) ومجلدات `.netlify/` (يحتوي مساراً محلياً `/downloads/mazadna-platform`) و`.vercel/` و`server.js` يجب استبعادها/نقلها إلى `legacy/` حتى المرحلة 9.
