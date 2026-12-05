# ADR-002: نظام الأدوار والصلاحيات في قاعدة البيانات (RBAC)

- **الحالة:** معتمد
- **السياق:** اعتمد النظام القديم على `ADMIN_EMAILS` في `config.js` وفي دالة `is_admin()` بالـ SQL. أي تسريب أو تعديل في المتصفح قد يسبب التباساً، كما لا يدعم تعدد الأدوار (`super_admin`, `admin`, `support`, `seller`, `buyer`).
- **القرار:** إنشاء جدول `public.user_roles` مرتبط بـ `auth.users` ومقيد بـ RLS صارم، مع دالة `public.has_role(uuid, app_role)` و`public.is_admin()` بصيغة `SECURITY DEFINER` مع `set search_path = ''`. لا يُسمح لأي مستخدم بتعديل دوره عبر العميل مطلقاً.
- **النتائج:** حسم الصلاحيات 100% داخل Postgres وServer Components، وإزالة `ADMIN_EMAILS` من كود المتصفح.
