// مزادنا - الترويسة الموحدة: أيقونات اللغة والمظهر عكس اللوجو + القائمة الجانبية حسب الصلاحية (سوبر أدمن / مستخدم عادي / زائر)
import { initI18n, getLang, setLang, t } from "./i18n.js";
import { getThemeChoice, cycleTheme } from "./theme.js";
import { getDB } from "./db.js";
import { esc, showToast, timeAgo } from "./ui.js";

function themeIcon() {
  const c = getThemeChoice();
  return c === "light" ? "☀️" : c === "dark" ? "🌙" : "◐";
}

function themeTitle() {
  const c = getThemeChoice();
  return t(c === "system" ? "المظهر: تلقائي" : c === "light" ? "المظهر: فاتح" : "المظهر: غامق");
}

async function buildDrawerContent(drawerBody, closeDrawer) {
  const db = await getDB();
  const user = await db.currentUser();
  const isAdmin = user ? await db.isAdmin() : false;

  // إخفاء رابط لوحة التحكم من الترويسة العلوية للزوار والمستخدمين العاديين
  const adminLink = document.querySelector('.site-header nav a[href="admin.html"]');
  if (adminLink && !location.pathname.includes("admin") && !location.pathname.includes("users") && !location.pathname.includes("dashboard") && !location.pathname.includes("logs")) {
    adminLink.classList.toggle("hidden", !isAdmin);
  }

  let html = "";
  if (user) {
    const safeName = esc(user.name || (user.email ? user.email.split("@")[0] : "U"));
    const safeEmail = esc(user.email || "");
    html += `<div class="drawer-user">
      <div class="drawer-avatar">${safeName.slice(0, 1).toUpperCase()}</div>
      <div>
        <strong>${safeName}</strong>
        <div class="muted-sub" dir="ltr">${safeEmail}</div>
        ${isAdmin ? '<span class="pill live" style="margin-top:4px">Super Admin</span>' : '<span class="pill" style="margin-top:4px">حساب مستخدم</span>'}
      </div>
    </div>`;
  } else {
    html += `<div class="drawer-guest">
      <p>أهلاً بك في مزادنا</p>
      <button type="button" class="btn block sm" id="drawer-login-btn">تسجيل الدخول / إنشاء حساب</button>
    </div>`;
  }

  html += `<div class="drawer-sec-title">التسوق والمزادات</div>
    <a class="drawer-link" href="index.html">🏛️ المزادات المباشرة</a>`;

  if (isAdmin) {
    html += `<div class="drawer-sec-title">إدارة المنصة (Super Admin)</div>
      <a class="drawer-link" href="admin.html">⚙️ لوحة التحكم (المنتجات والمزادات)</a>
      <a class="drawer-link" href="orders.html">🚚 إدارة الطلبات والشحن</a>
      <a class="drawer-link" href="users.html">🛡️ إدارة العملاء والتوثيق</a>
      <a class="drawer-link" href="dashboard.html">📊 لوحة المؤشرات والتقارير</a>
      <a class="drawer-link" href="logs.html">📋 سجل النشاط</a>`;
  } else if (user) {
    html += `<div class="drawer-sec-title">حسابي وطلباتي</div>
      <a class="drawer-link" href="account.html#profile">👤 بيانات الحساب والعنوان</a>
      <a class="drawer-link" href="account.html#bids">🔨 مزايداتي ومنتجاتي</a>
      <a class="drawer-link" href="account.html#orders">📦 الطلبات والتوصيل</a>
      <a class="drawer-link" href="account.html#payments">💳 المدفوعات</a>`;
  }

  html += `<div class="drawer-sec-title">عام</div>
    <a class="drawer-link" href="privacy.html">🔒 سياسة الخصوصية</a>`;

  if (user) {
    html += `<button type="button" class="btn danger block sm" id="drawer-logout-btn" style="margin-top:16px">تسجيل الخروج</button>`;
  }

  drawerBody.innerHTML = html;

  drawerBody.querySelector("#drawer-login-btn")?.addEventListener("click", () => {
    closeDrawer();
    const authLink = document.getElementById("auth-link");
    if (authLink) authLink.click();
    else location.href = "index.html";
  });

  drawerBody.querySelector("#drawer-logout-btn")?.addEventListener("click", async () => {
    await db.signOut();
    closeDrawer();
    // عند تسجيل الخروج تبقى المنتجات المنشورة ظاهرة كما هي في المتجر
    if (location.pathname.includes("admin") || location.pathname.includes("users") || location.pathname.includes("dashboard") || location.pathname.includes("logs") || location.pathname.includes("account")) {
      location.href = "index.html";
    } else {
      location.reload();
    }
  });
}

function mount() {
  initI18n();
  const header = document.querySelector(".site-header");
  const nav = document.querySelector(".site-header nav");
  if (!header || !nav) return;

  // زر فتح التاب الجانبي (القائمة) بجوار اللوجو
  const menuBtn = document.createElement("button");
  menuBtn.type = "button";
  menuBtn.className = "icon-btn";
  menuBtn.innerHTML = "☰";
  menuBtn.title = "القائمة والحساب";
  menuBtn.setAttribute("aria-label", "Menu");
  header.insertBefore(menuBtn, header.firstChild);

  // أيقونات اللغة والمظهر عكس اتجاه اللوجو
  const langBtn = document.createElement("button");
  langBtn.type = "button";
  langBtn.className = "icon-btn lang-icon";
  langBtn.textContent = getLang() === "en" ? "ع" : "EN";
  langBtn.title = "Language / اللغة";
  langBtn.setAttribute("aria-label", "Language / اللغة");
  langBtn.onclick = () => {
    setLang(getLang() === "en" ? "ar" : "en");
    langBtn.textContent = getLang() === "en" ? "ع" : "EN";
    themeBtn.title = themeTitle();
  };

  const themeBtn = document.createElement("button");
  themeBtn.type = "button";
  themeBtn.className = "icon-btn";
  themeBtn.textContent = themeIcon();
  themeBtn.title = themeTitle();
  themeBtn.setAttribute("aria-label", "Theme / المظهر");
  themeBtn.onclick = () => {
    cycleTheme();
    themeBtn.textContent = themeIcon();
    themeBtn.title = themeTitle();
  };

  nav.appendChild(langBtn);
  nav.appendChild(themeBtn);

  // جرس الإشعارات اللحظية (🔔)
  const bellWrap = document.createElement("div");
  bellWrap.className = "notif-wrap hidden";
  bellWrap.innerHTML = `
    <button type="button" class="icon-btn" id="notif-btn" title="الإشعارات" aria-label="Notifications">🔔<span class="notif-badge hidden" id="notif-badge">0</span></button>
    <div class="notif-panel panel hidden" id="notif-panel">
      <div class="notif-head"><strong>الإشعارات</strong><button type="button" class="link-btn" id="notif-read-btn">تحديد الكل كمقروء</button></div>
      <div id="notif-list" class="notif-list"></div>
    </div>`;
  nav.insertBefore(bellWrap, langBtn);

  const loadNotifs = async () => {
    try {
      const db = await getDB();
      const u = await db.currentUser();
      bellWrap.classList.toggle("hidden", !u);
      if (!u) return;
      const items = await db.listNotifications();
      const unread = items.filter((n) => !n.is_read).length;
      const badge = bellWrap.querySelector("#notif-badge");
      badge.textContent = unread > 9 ? "9+" : String(unread);
      badge.classList.toggle("hidden", unread === 0);
      const listEl = bellWrap.querySelector("#notif-list");
      listEl.innerHTML = items.length
        ? items.map((n) => `<a class="notif-item ${n.is_read ? "" : "unread"}" href="${esc(n.link || "index.html")}"><strong>${esc(n.title)}</strong><div>${esc(n.body)}</div><small>${esc(timeAgo(n.created_at))}</small></a>`).join("")
        : '<div class="muted-sub" style="padding:14px;text-align:center">لا توجد إشعارات حالياً</div>';
    } catch (_) {}
  };

  bellWrap.querySelector("#notif-btn").addEventListener("click", (e) => {
    e.stopPropagation();
    bellWrap.querySelector("#notif-panel").classList.toggle("hidden");
  });
  document.addEventListener("click", (e) => {
    if (!bellWrap.contains(e.target)) bellWrap.querySelector("#notif-panel").classList.add("hidden");
  });
  bellWrap.querySelector("#notif-read-btn").addEventListener("click", async () => {
    const db = await getDB();
    await db.markNotificationsRead();
    loadNotifs();
  });

  getDB().then(async (db) => {
    await loadNotifs();
    if (await db.currentUser()) {
      db.subscribeNotifications(() => {
        loadNotifs();
        showToast("لديك إشعار جديد 🔔");
      });
    }
  }).catch(() => {});

  window.addEventListener("themechange", () => {
    themeBtn.textContent = themeIcon();
    themeBtn.title = themeTitle();
  });

  // إنشاء القائمة الجانبية (Side Drawer)
  const backdrop = document.createElement("div");
  backdrop.className = "drawer-backdrop hidden";
  const drawer = document.createElement("aside");
  drawer.className = "side-drawer";
  drawer.innerHTML = `
    <div class="drawer-head">
      <strong>مزادنا</strong>
      <button type="button" class="icon-btn" id="drawer-close-btn" aria-label="Close">✕</button>
    </div>
    <div class="drawer-body" id="drawer-body"></div>`;
  document.body.append(backdrop, drawer);

  const drawerBody = drawer.querySelector("#drawer-body");
  const openDrawer = () => {
    buildDrawerContent(drawerBody, closeDrawer);
    backdrop.classList.remove("hidden");
    drawer.classList.add("open");
  };
  const closeDrawer = () => {
    drawer.classList.remove("open");
    backdrop.classList.add("hidden");
  };

  menuBtn.addEventListener("click", openDrawer);
  backdrop.addEventListener("click", closeDrawer);
  drawer.querySelector("#drawer-close-btn").addEventListener("click", closeDrawer);

  // تحديث ظهور رابط الأدمن أول ما الصفحة تحمل
  buildDrawerContent(drawerBody, closeDrawer).catch(() => {});
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
else mount();
