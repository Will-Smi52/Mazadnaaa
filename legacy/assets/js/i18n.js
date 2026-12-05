// مزادنا - الترجمة واللغة
// المصدر العربي هو الأصل؛ الإنجليزية من القاموس تحت.
// t(ar) بترجع الإنجليزي لو اللغة en، وإلا النص العربي زي ما هو.

const DICT = {
  // هيكل عام
  "مزادنا": "Mazadna",
  "شعار مزادنا": "Mazadna logo",
  "مزادات حقيقية، لحظة بلحظة": "Real auctions, moment by moment",
  "المزادات": "Auctions",
  "لوحة التحكم": "Admin",
  "لوحة تحكم المالك": "Owner admin",
  "دخول": "Sign in",
  "خروج": "Sign out",
  "سياسة الخصوصية": "Privacy policy",
  "ج.م": "EGP",
  "عام": "General",

  // الرئيسية
  "زايد. اكسب. استلم.": "Bid. Win. Collect.",
  "منصة مزادات مباشرة: كل مزايدة توصل لكل الناس في نفس الثانية، والسعر يتحدث قدام عينك.":
    "A live auction platform: every bid reaches everyone in the same second, and the price updates before your eyes.",
  "مزادات شغالة دلوقتي": "Live auctions now",
  "قادمة قريباً": "Coming soon",
  "مزادات خلصت": "Ended auctions",
  "وضع العرض التجريبي - البيانات على جهازك فقط": "Demo mode - data stays on your device only",
  "السعر الحالي": "Current price",
  "سعر الافتتاح": "Starting price",
  "مزايدات": "Bids",
  "التفاصيل": "Details",
  "ادخل المزاد": "Enter auction",
  "يبدأ بعد": "Starts in",
  "مفيش مزادات شغالة دلوقتي": "No live auctions right now",
  "مفيش مزادات مجدولة": "No scheduled auctions",
  "لسه مفيش مزادات خلصت": "No ended auctions yet",
  "مزادنا — الصور المعروضة توضيحية لأغراض العرض. جميع المزادات تخضع لشروط المنصة.":
    "Mazadna - shown images are illustrative. All auctions are subject to platform terms.",

  // صفحة المزاد
  "المزاد ده مش موجود.": "This auction does not exist.",
  "ارجع للمزادات": "Back to auctions",
  "سجل المزايدات": "Bid history",
  "زايد": "Bid",
  "زايد بـ": "Bid",
  "سجل دخولك بالإيميل عشان تزايد:": "Sign in with your email to bid:",
  "ابعتلي كود الدخول": "Send me the sign-in code",
  "الكود (٦ أرقام)": "Code (6 digits)",
  "تأكيد الدخول": "Confirm sign-in",
  "لسه مفيش مزايدات - كون أول واحد": "No bids yet - be the first",
  "التقدير": "Estimate",
  "أقل مزايدة جاية": "Next minimum bid",
  "باقي": "Left",
  "المزاد خلص": "Auction ended",
  "مزايدة": "bids",
  "اختار قيمة الزيادة الأول": "Choose an increment first",
  "مزايدتك اتسجلت": "Your bid was recorded",
  "اكتب إيميل صحيح": "Enter a valid email",
  "تمام، سجلت دخولك": "Done, you are signed in",
  "مزادنا — أي مزايدة في آخر دقيقة بتمدد وقت المزاد تلقائياً.":
    "Mazadna - any bid in the last minute extends the auction automatically.",

  // لوحة التحكم
  "دخول المالك": "Owner sign-in",
  "الإيميل": "Email",
  "الكود": "Code",
  "٦ أرقام": "6 digits",
  "الحساب ده مش حساب مالك.": "This account is not an owner account.",
  "أضف منتج": "Add product",
  "اسم المنتج": "Product name",
  "الوصف": "Description",
  "التصنيف": "Category",
  "رابط الصورة": "Image URL",
  "تقدير من": "Estimate from",
  "تقدير إلى": "Estimate to",
  "حفظ المنتج": "Save product",
  "افتح مزاد": "Open an auction",
  "المنتج": "Product",
  "أقل زيادة": "Min increment",
  "مدة المزاد (ساعات)": "Duration (hours)",
  "افتح المزاد": "Open auction",
  "المزادات الحالية": "Current auctions",
  "السعر": "Price",
  "الحالة": "Status",
  "مزاد": "Auctions",
  "شغال دلوقتي": "Live now",
  "مستخدمين": "Users",
  "مستخدم": "User",
  "شغال": "Live",
  "قادم": "Upcoming",
  "انتهى": "Ended",
  "مقفول": "Closed",
  "ملغي": "Cancelled",
  "مسودة": "Draft",
  "اقفل": "Close",
  "متأكد إنك عايز تقفل المزاد ده؟": "Sure you want to close this auction?",
  "المنتج اتحفظ": "Product saved",
  "الاسم والصورة مطلوبين": "Name and image are required",
  "المزاد اتفتح": "Auction opened",
  "اختار المنتج واكتب سعر الافتتاح": "Choose a product and set the starting price",
  "مزادنا — لوحة التحكم للمالك فقط.": "Mazadna - admin area for the owner only.",
  "ساعات / سيارات / موبايلات...": "Watches / cars / phones...",
  "المؤشرات": "Dashboard",
  "السجل": "Logs",

  // قاعدة البيانات / رسائل
  "سجل دخولك الأول عشان تزايد": "Sign in first to bid",
  "المزاد مش موجود": "Auction not found",
  "المزاد لسه ما بدأش": "Auction has not started yet",
  "المزاد مش مفتوح": "Auction is not open",
  "المزايدة أقل من الحد الأدنى المطلوب": "Bid is below the required minimum",
  "بعتنا كود الدخول على إيميلك": "We sent a sign-in code to your email",
  "الكود غلط أو انتهت صلاحيته": "Wrong or expired code",
  "وضع العرض: اكتب أي ٦ أرقام كود": "Demo mode: enter any 6 digits",

  // لوحة المؤشرات
  "لوحة المؤشرات": "Metrics dashboard",
  "متابعة المبيعات ومؤشرات الموقع": "Sales tracking and site metrics",
  "إجمالي المستخدمين": "Total users",
  "إجمالي المزادات": "Total auctions",
  "إجمالي المزايدات": "Total bids",
  "قيمة المبيعات (مزادات مقفولة)": "Sales value (closed auctions)",
  "متوسط المزايدات لكل مزاد": "Avg bids per auction",
  "مزايدات آخر ١٤ يوم": "Bids in the last 14 days",
  "أكثر المزادات مزايدة": "Most bid-on auctions",
  "المزايدات الأخيرة": "Recent bids",
  "المزايد": "Bidder",
  "المبلغ": "Amount",
  "الوقت": "Time",
  "مفيش بيانات كفاية لسه": "Not enough data yet",

  // سجل النشاط
  "سجل النشاط": "Activity log",
  "كل حركة على المنصة بالترتيب": "Every action on the platform, in order",
  "الفاعل": "Actor",
  "الحدث": "Event",
  "مفيش نشاط مسجل لسه": "No activity recorded yet",
  "فشل تحميل السجل": "Failed to load activity log",
  "تسجيل دخول": "sign-in",
  "مزايدة جديدة": "new bid",
  "إضافة منتج": "product added",
  "تعديل منتج": "Edit product",
  "حذف منتج": "product deleted",
  "فتح مزاد": "auction opened",
  "تعديل مزاد": "auction updated",
  "حذف مزاد": "auction deleted",
  "قفل مزاد": "auction closed",

  // ميزات الإدارة والواجهة الجديدة
  "الكل": "All",
  "مباشر": "Live",
  "ابحث عن منتج أو تصنيف...": "Search products or categories...",
  "حسابك في مزادنا": "Your Mazadna account",
  "اسم العرض في المزايدات": "Display name in bids",
  "اسمك الظاهر للناس": "Your public name",
  "حفظ الاسم": "Save name",
  "إغلاق": "Close",
  "تم تحديث الاسم": "Display name updated",
  "تم تسجيل الخروج": "Signed out",
  "مشاركة المزاد": "Share auction",
  "تم نسخ رابط المزاد": "Auction link copied",
  "مبلغ مخصص": "Custom amount",
  "هتزايد باسم:": "Bidding as:",
  "تغيير اسمك الظاهر": "Change display name",
  "اكتب اسمك اللي هيظهر في المزايدات:": "Enter your public bidder name:",
  "أعلى مزايد حالياً:": "Current highest bidder:",
  "الفائز / أعلى مزايدة:": "Winner / top bid:",
  "إدارة المنتجات": "Manage products",
  "صورة المنتج (رفع من جهازك أو رابط)": "Product image (upload or URL)",
  "اضغط لاختيار صورة من جهازك": "Click to choose an image from your device",
  "أو اسحب الصورة هنا (JPG / PNG / WebP)": "Or drag image here (JPG / PNG / WebP)",
  "أو الصق رابط الصورة": "Or paste image URL",
  "صور جاهزة:": "Sample images:",
  "ساعة": "Watch",
  "سيارة": "Car",
  "موبايل": "Phone",
  "مسح الصورة": "Clear image",
  "حفظ التعديلات": "Save changes",
  "إلغاء التعديل": "Cancel edit",
  "إلغاء": "Cancel",
  "تعديل": "Edit",
  "حذف": "Delete",
  "إجراءات": "Actions",
  "المنتجات": "Products",
  "لسه مفيش منتجات مضافة": "No products added yet",
  "لسه مفيش مزادات": "No auctions yet",
  "تاريخ البدء (اختياري - فارغ = الآن)": "Starts at (optional - blank = now)",
  "تعديل المزاد": "Edit auction",
  "وقت الانتهاء": "Ends at",
  "مفتوح": "Open",
  "حفظ التعديل": "Save change",
  "جاري تجهيز الصورة...": "Preparing image...",
  "تم تحميل الصورة بنجاح": "Image loaded successfully",
  "المنتج اتحفظ — تقدر تفتحله مزاد دلوقتي من تحت": "Product saved — you can open an auction for it below",
  "تم تحديث بيانات المنتج": "Product updated",
  "تم حذف المنتج": "Product deleted",
  "تم تحديث بيانات المزاد": "Auction updated",
  "تم حذف المزاد": "Auction deleted",
  "تم قفل المزاد": "Auction closed",
  "متأكد إنك عايز تحذف المنتج ده؟ أي مزادات مرتبطة بيه هتتحذف.": "Delete this product? Any linked auctions will also be deleted.",
  "متأكد إنك عايز تحذف المزاد ده نهائياً؟": "Permanently delete this auction?",
  "المتصفح يمنع مسار ملف محلي من جهازك؛ ارفع الصورة بالضغط على مربع الرفع فوق": "Browsers block local file paths; upload the image using the box above",
  "تعذر تحميل الصورة من الرابط ده؛ تأكد من الرابط أو ارفع الصورة من جهازك": "Could not load image from this URL; check the URL or upload from your device",
  "تاريخ البدء غير صحيح": "Invalid start date",
  "تأكد من صحة القيم المدخلة": "Check the entered values",
  "كلمة السر": "Password",
  "دخول بكلمة السر": "Sign in with password",
  "أول مرة؟ اكتب كلمة سر جديدة وهيتعمل حسابك تلقائياً": "First time? Enter a new password and your account is created automatically",
  "أو": "or",
  "كلمة السر غلط": "Wrong password",
  "كلمة السر لازم ٦ حروف على الأقل": "Password must be at least 6 characters",

  // أزرار التحكم
  "المظهر: تلقائي": "Theme: auto",
  "المظهر: فاتح": "Theme: light",
  "المظهر: غامق": "Theme: dark",
};

const KEY = "mazadna_lang";
let originalTitle = null;

export function getLang() {
  try { return localStorage.getItem(KEY) === "en" ? "en" : "ar"; } catch (_) { return "ar"; }
}

export function t(ar) {
  if (getLang() !== "en") return ar;
  return DICT[ar] || ar;
}

// أرقام حسب اللغة
export function num(n) {
  return Number(n).toLocaleString(getLang() === "en" ? "en-US" : "ar-EG");
}

export function dateStr(iso) {
  return new Date(iso).toLocaleDateString(getLang() === "en" ? "en-GB" : "ar-EG");
}

const REV = {};
for (const [a, e] of Object.entries(DICT)) {
  if (!(e in REV)) REV[e] = a;
}

function translateNode(node, toEn) {
  const raw = node.nodeValue;
  const trimmed = raw.trim();
  if (!trimmed) return;
  const map = toEn ? DICT : REV;
  const hit = map[trimmed];
  if (hit && hit !== trimmed) {
    node.nodeValue = raw.replace(trimmed, hit);
  }
}

function translatePlaceholders(toEn) {
  const map = toEn ? DICT : REV;
  document.querySelectorAll("[placeholder]").forEach((el) => {
    const v = el.getAttribute("placeholder");
    if (v && map[v.trim()]) el.setAttribute("placeholder", map[v.trim()]);
  });
}

function walkAndTranslate(toEn, root = document.body) {
  if (!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach((n) => translateNode(n, toEn));
  translatePlaceholders(toEn);
}

let observer = null;

function startObserver() {
  if (observer) return;
  observer = new MutationObserver((mutations) => {
    if (getLang() !== "en") return;
    for (const m of mutations) {
      if (m.type === "characterData") {
        translateNode(m.target, true);
      } else {
        m.addedNodes.forEach((node) => {
          if (node.nodeType === Node.TEXT_NODE) translateNode(node, true);
          else if (node.nodeType === Node.ELEMENT_NODE) walkAndTranslate(true, node);
        });
      }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
}

export function setLang(lang) {
  const current = getLang();
  if (lang !== "en" && lang !== "ar") lang = "ar";
  try { localStorage.setItem(KEY, lang); } catch (_) {}
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "en" ? "ltr" : "rtl";
  if (originalTitle == null) originalTitle = document.title;
  if (lang !== current) {
    walkAndTranslate(lang === "en");
    document.title = lang === "en" ? (DICT[originalTitle] || originalTitle) : originalTitle;
    window.dispatchEvent(new CustomEvent("langchange", { detail: { lang } }));
  }
}

export function initI18n() {
  if (originalTitle == null) originalTitle = document.title;
  const lang = getLang();
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "en" ? "ltr" : "rtl";
  if (lang === "en") {
    walkAndTranslate(true);
    document.title = DICT[originalTitle] || originalTitle;
  }
  startObserver();
}

// عناوين الصفحات
DICT["مزادنا - مزادات حقيقية، لحظة بلحظة"] = "Mazadna - real auctions, moment by moment";
DICT["المزاد المباشر - مزادنا"] = "Live auction - Mazadna";
DICT["لوحة التحكم - مزادنا"] = "Admin - Mazadna";
DICT["سياسة الخصوصية - مزادنا"] = "Privacy policy - Mazadna";
DICT["لوحة المؤشرات - مزادنا"] = "Dashboard - Mazadna";
DICT["سجل النشاط - مزادنا"] = "Activity log - Mazadna";
