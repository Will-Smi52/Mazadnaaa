// عدادات تنازلية حية وأدوات مساعدة مشتركة
import { getLang, t, dateStr } from "./i18n.js";

const timers = new Set();

export function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export const FALLBACK_IMG = "assets/img/logo.jpg";

/** تحويل روابط Google Drive العادية إلى روابط صور مباشرة قابلة للعرض */
export function normalizeImageUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  // https://drive.google.com/file/d/FILE_ID/view...
  const m1 = s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (m1) return `https://drive.google.com/thumbnail?id=${m1[1]}&sz=w1200`;
  // https://drive.google.com/open?id=FILE_ID or uc?id=FILE_ID
  const m2 = s.match(/drive\.google\.com\/(?:open|uc|thumbnail)\?[^#]*\bid=([a-zA-Z0-9_-]+)/);
  if (m2) return `https://drive.google.com/thumbnail?id=${m2[1]}&sz=w1200`;
  return s;
}

export function getProductImages(prod) {
  if (!prod) return [FALLBACK_IMG];
  const arr = [];
  if (prod.image_url) arr.push(normalizeImageUrl(prod.image_url));
  if (Array.isArray(prod.images)) {
    prod.images.forEach((u) => {
      const n = normalizeImageUrl(u);
      if (n && !arr.includes(n)) arr.push(n);
    });
  }
  return arr.length ? arr.slice(0, 6) : [FALLBACK_IMG];
}

export function isLocalFilePath(val) {
  const s = String(val || "").trim();
  return /^[a-zA-Z]:[\\/]/.test(s) || /^file:\/\//i.test(s) || /^\\\\/.test(s);
}

/** ضغط وتحجيم الصورة قبل حفظها أو رفعها */
export function compressImage(file, maxDim = 900, quality = 0.82) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type || !file.type.startsWith("image/")) {
      reject(new Error("اختار ملف صورة صحيح (JPG, PNG, WebP)"));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("تعذر قراءة ملف الصورة"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("الملف ليس صورة صالحة"));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        canvas.toBlob(
          (blob) => resolve({ dataUrl, blob: blob || file }),
          "image/jpeg",
          quality
        );
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

let toastTimer = null;
export function showToast(msg, ok = true) {
  let el = document.getElementById("mazadna-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "mazadna-toast";
    el.className = "toast";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.className = "toast show " + (ok ? "ok" : "err");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.classList.remove("show"); }, 3200);
}

/** تقسيم أي قائمة لصفحات (25 / 50 / 100 / all) */
export function paginateList(list, page, pageSize) {
  const total = list.length;
  if (pageSize === "all" || !Number(pageSize)) {
    return { items: list, page: 1, totalPages: 1, total, start: total ? 1 : 0, end: total };
  }
  const size = Math.max(1, Number(pageSize));
  const totalPages = Math.max(1, Math.ceil(total / size));
  const safePage = Math.min(Math.max(1, Number(page) || 1), totalPages);
  const startIdx = (safePage - 1) * size;
  const items = list.slice(startIdx, startIdx + size);
  return {
    items,
    page: safePage,
    totalPages,
    total,
    start: total ? startIdx + 1 : 0,
    end: startIdx + items.length,
  };
}

/** رسم شريط التنقل بين الصفحات */
export function renderPager(el, info, onChange) {
  if (!el) return;
  if (info.total === 0) {
    el.innerHTML = "";
    return;
  }
  el.innerHTML =
    '<div class="pager-info">عرض ' + info.start + "–" + info.end + " من " + info.total + "</div>" +
    '<div class="pager-btns">' +
    '<button type="button" class="btn sm ghost" data-p="prev"' + (info.page <= 1 ? " disabled" : "") + ">السابق</button>" +
    '<span class="pager-page">صفحة ' + info.page + " / " + info.totalPages + "</span>" +
    '<button type="button" class="btn sm ghost" data-p="next"' + (info.page >= info.totalPages ? " disabled" : "") + ">التالي</button>" +
    "</div>";
  el.querySelector('[data-p="prev"]')?.addEventListener("click", () => onChange(info.page - 1));
  el.querySelector('[data-p="next"]')?.addEventListener("click", () => onChange(info.page + 1));
}

/** ربط لوحة دخول المالك المشتركة بين admin / dashboard / logs */
export function bindOwnerAuth(db, onAuthorized) {
  const $ = (s) => document.querySelector(s);
  const say = (el, msg, ok) => {
    const node = $(el);
    if (!node) return;
    node.textContent = msg || "";
    node.className = "status-line " + (ok ? "ok" : "err");
  };

  async function refreshAuth() {
    const user = await db.currentUser();
    $("#auth-link").textContent = user ? t("خروج") : t("دخول");
    if (!user) {
      $("#login-panel").classList.remove("hidden");
      $("#dash").classList.add("hidden");
      $("#denied").classList.add("hidden");
      return;
    }
    if (!(await db.isAdmin())) {
      $("#login-panel").classList.add("hidden");
      $("#dash").classList.add("hidden");
      $("#denied").classList.remove("hidden");
      return;
    }
    $("#login-panel").classList.add("hidden");
    $("#denied").classList.add("hidden");
    $("#dash").classList.remove("hidden");
    await onAuthorized();
  }

  // توحيد لوحة دخول المالك: البريد الإلكتروني + كلمة المرور فقط (بدون لخبطة أكواد)
  const panel = $("#login-panel");
  if (panel) {
    panel.innerHTML =
      '<h2>' + esc(t("دخول المالك")) + "</h2>" +
      '<div class="field"><label>' + esc(t("البريد الإلكتروني")) + '</label><input type="email" id="email-input" dir="ltr" autocomplete="email" placeholder="name@email.com" /></div>' +
      '<div class="field"><label>' + esc(t("كلمة المرور")) + '</label><input type="password" id="password-input" dir="ltr" autocomplete="current-password" placeholder="••••••" /></div>' +
      '<button class="btn block" id="password-login-btn" type="button">' + esc(t("تسجيل الدخول")) + "</button>" +
      '<div class="status-line" id="login-status"></div>';

    const doLogin = async () => {
      const email = $("#email-input").value.trim();
      const pw = $("#password-input").value;
      if (!email || !email.includes("@")) { say("#login-status", "يرجى إدخال بريد إلكتروني صحيح"); return; }
      if (!pw || pw.length < 6) { say("#login-status", "يرجى إدخال كلمة المرور"); return; }
      try {
        await db.login(email, pw);
        await refreshAuth();
      } catch (e) { say("#login-status", t(e.message)); }
    };
    $("#password-login-btn").addEventListener("click", doLogin);
    $("#password-input").addEventListener("keydown", (e) => { if (e.key === "Enter") doLogin(); });
  }

  $("#auth-link").addEventListener("click", async (e) => {
    e.preventDefault();
    if (await db.currentUser()) { await db.signOut(); await refreshAuth(); }
  });

  return { refreshAuth, say };
}

export function startClock() {
  if (startClock.started) return;
  startClock.started = true;
  setInterval(() => timers.forEach((t) => t()), 1000);
}

export function registerTimer(fn) {
  timers.add(fn);
  fn();
  startClock();
  return () => timers.delete(fn);
}

// يحسب الفرق ويعرضه: HH:MM:SS أو أيام
export function countdownText(targetIso) {
  const diff = new Date(targetIso).getTime() - Date.now();
  const en = getLang() === "en";
  if (diff <= 0) return t("انتهى");
  const s = Math.floor(diff / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (en) {
    const pad = (n) => String(n).padStart(2, "0");
    const core = pad(h) + ":" + pad(m) + ":" + pad(sec);
    return d > 0 ? d + "d + " + core : core;
  }
  const pad = (n) => n.toLocaleString("ar-EG").padStart(2, "٠");
  const core = pad(h) + ":" + pad(m) + ":" + pad(sec);
  return d > 0 ? d.toLocaleString("ar-EG") + " يوم + " + core : core;
}

export function timeAgo(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const en = getLang() === "en";
  const m = Math.floor(diff / 60000);
  if (m < 1) return en ? "now" : "دلوقتي";
  if (m < 60) return en ? m + "m ago" : "من " + m.toLocaleString("ar-EG") + " دقيقة";
  const h = Math.floor(m / 60);
  if (h < 24) return en ? h + "h ago" : "من " + h.toLocaleString("ar-EG") + " ساعة";
  return dateStr(iso);
}
