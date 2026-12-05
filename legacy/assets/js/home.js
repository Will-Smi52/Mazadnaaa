import { getDB, fmtMoney, auctionState } from "./db.js";
import { registerTimer, countdownText, esc, FALLBACK_IMG, normalizeImageUrl, showToast, paginateList, renderPager } from "./ui.js";
import { COUNTRY_RULES, validateCarrierPhone, validateRealEmail } from "./reports.js";
import { t, num } from "./i18n.js";

const db = await getDB();
const $ = (s) => document.querySelector(s);

let cardCleanups = [];
let selectedCategory = "all";
let searchQuery = "";
let sortMode = "ending";
let livePage = 1;

const countrySel = $("#home-country-code");
if (countrySel) {
  COUNTRY_RULES.forEach((c) => {
    const o = document.createElement("option");
    o.value = c.code;
    o.textContent = c.name;
    countrySel.appendChild(o);
  });
}

function updateModeBadge() {
  const badge = document.getElementById("mode-badge");
  if (!badge) return;
  if (db.mode() === "demo") {
    badge.textContent = t("وضع العرض التجريبي - البيانات على جهازك فقط");
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}

async function refreshAuthUI() {
  const user = await db.currentUser();
  const link = $("#auth-link");
  if (link) {
    link.textContent = user ? (user.name || user.email) : t("دخول");
  }
  const guestBox = $("#auth-guest-box");
  const userBox = $("#auth-user-box");
  if (guestBox && userBox) {
    guestBox.classList.toggle("hidden", !!user);
    userBox.classList.toggle("hidden", !user);
    if (user) $("#home-name-input").value = user.name || "";
  }
}

function renderCategories(auctions) {
  const box = $("#category-chips");
  if (!box) return;
  const cats = new Set();
  auctions.forEach((a) => {
    const c = (a.product && a.product.category ? a.product.category : "").trim();
    if (c) cats.add(c);
  });
  if (selectedCategory !== "all" && !cats.has(selectedCategory)) {
    selectedCategory = "all";
  }
  box.innerHTML = "";
  const makeChip = (val, label) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip-btn" + (selectedCategory === val ? " active" : "");
    b.textContent = label;
    b.onclick = () => {
      selectedCategory = val;
      render();
    };
    box.appendChild(b);
  };
  makeChip("all", t("الكل"));
  cats.forEach((c) => makeChip(c, c));
}

function card(a) {
  const state = auctionState(a);
  const prod = a.product || { title: "-", category: "", image_url: FALLBACK_IMG };
  const price = a.current_price != null ? a.current_price : a.start_price;
  const priceLabel = a.bid_count > 0 ? t("السعر الحالي") : t("سعر الافتتاح");
  const timerClass = state === "upcoming" ? "timer upcoming" : "timer";
  const el = document.createElement("article");
  el.className = "card";
  el.innerHTML =
    '<div class="thumb-wrap">' +
    '<img class="thumb" src="' + esc(normalizeImageUrl(prod.image_url) || FALLBACK_IMG) + '" alt="' + esc(prod.title) + '" decoding="async" onerror="this.onerror=null;this.src=\'' + FALLBACK_IMG + '\'" />' +
    (state === "live" ? '<span class="live-pill">' + esc(t("مباشر")) + "</span>" : "") +
    "</div>" +
    '<div class="body">' +
    '<span class="cat">' + (prod.product_code ? '<span class="code-badge">#' + esc(prod.product_code) + "</span>" : "") + esc(prod.category || "") + "</span>" +
    "<h3>" + esc(prod.title) + "</h3>" +
    '<div class="price-row"><div class="price">' + esc(fmtMoney(price)) + "<small>" + esc(priceLabel) + "</small></div>" +
    '<span class="' + timerClass + '" data-timer></span></div>' +
    '<div class="meta"><span>' + esc(t("مزايدات")) + ": " + esc(num(a.bid_count || 0)) + "</span>" +
    '<a class="btn ghost" href="auction.html?id=' + encodeURIComponent(a.id) + '">' +
    esc(state === "upcoming" ? t("التفاصيل") : t("ادخل المزاد")) + "</a></div>" +
    "</div>";
  const timerEl = el.querySelector("[data-timer]");
  cardCleanups.push(registerTimer(() => {
    const st = auctionState(a);
    if (st === "upcoming") timerEl.textContent = t("يبدأ بعد") + " " + countdownText(a.starts_at);
    else if (st === "live") {
      const diff = new Date(a.ends_at).getTime() - Date.now();
      timerEl.textContent = countdownText(a.ends_at);
      timerEl.classList.toggle("urgent", diff < 60e3);
    } else timerEl.textContent = t("انتهى");
  }));
  return el;
}

async function render() {
  cardCleanups.forEach((fn) => fn());
  cardCleanups = [];
  updateModeBadge();
  await refreshAuthUI();

  const allAuctions = await db.listAuctions();
  renderCategories(allAuctions);

  const q = searchQuery.trim().toLowerCase();
  const auctions = allAuctions.filter((a) => {
    const prod = a.product || {};
    if (selectedCategory !== "all" && (prod.category || "").trim() !== selectedCategory) return false;
    if (!q) return true;
    const hay = `${prod.product_code || ""} ${prod.title || ""} ${prod.description || ""} ${prod.category || ""}`.toLowerCase();
    return hay.includes(q);
  });

  const priceOf = (a) => Number(a.current_price != null ? a.current_price : a.start_price);
  if (sortMode === "price_desc") auctions.sort((a, b) => priceOf(b) - priceOf(a));
  else if (sortMode === "price_asc") auctions.sort((a, b) => priceOf(a) - priceOf(b));
  else if (sortMode === "bids_desc") auctions.sort((a, b) => (b.bid_count || 0) - (a.bid_count || 0));
  else auctions.sort((a, b) => new Date(a.ends_at) - new Date(b.ends_at));

  const buckets = { live: [], upcoming: [], ended: [] };
  auctions.forEach((a) => {
    const st = auctionState(a);
    buckets[st === "live" ? "live" : st === "upcoming" ? "upcoming" : "ended"].push(a);
  });
  const fill = (id, list, emptyMsg) => {
    const box = document.getElementById(id);
    box.innerHTML = "";
    if (!list.length) {
      box.innerHTML = '<p style="color:var(--muted)">' + esc(emptyMsg) + "</p>";
      return;
    }
    list.forEach((a) => box.appendChild(card(a)));
  };
  const liveInfo = paginateList(buckets.live, livePage, $("#home-pagesize")?.value || "25");
  livePage = liveInfo.page;
  fill("live-grid", liveInfo.items, t("مفيش مزادات شغالة دلوقتي"));
  renderPager($("#live-pager"), liveInfo, (n) => { livePage = n; render(); });
  fill("upcoming-grid", buckets.upcoming, t("مفيش مزادات مجدولة"));
  fill("ended-grid", buckets.ended, t("لسه مفيش مزادات خلصت"));
}

const searchEl = $("#search-input");
if (searchEl) {
  // منع المتصفح من تعبئة الإيميل المحفوظ تلقائياً في خانة البحث وإخفاء المنتجات
  searchEl.value = "";
  searchEl.addEventListener("input", (e) => {
    if (document.activeElement !== searchEl) {
      searchEl.value = "";
      searchQuery = "";
      return;
    }
    searchQuery = e.target.value || "";
    render();
  });
}
$("#home-sort")?.addEventListener("change", (e) => {
  sortMode = e.target.value || "ending";
  livePage = 1;
  render();
});
$("#home-pagesize")?.addEventListener("change", () => {
  livePage = 1;
  render();
});

const sayAuth = (msg, ok) => {
  const el = $("#home-auth-status");
  if (!el) return;
  el.textContent = msg || "";
  el.className = "status-line " + (ok ? "ok" : "err");
};

$("#auth-link")?.addEventListener("click", async (e) => {
  e.preventDefault();
  await refreshAuthUI();
  sayAuth("", true);
  $("#auth-modal").classList.remove("hidden");
});
$("#home-close-modal-btn")?.addEventListener("click", () => $("#auth-modal").classList.add("hidden"));
$("#auth-modal")?.addEventListener("click", (e) => {
  if (e.target === $("#auth-modal")) $("#auth-modal").classList.add("hidden");
});
function setAuthTab(mode) {
  const isReg = mode === "register";
  $("#tab-login")?.classList.toggle("active", !isReg);
  $("#tab-register")?.classList.toggle("active", isReg);
  $("#login-fields")?.classList.toggle("hidden", isReg);
  $("#register-fields")?.classList.toggle("hidden", !isReg);
  sayAuth("", true);
}
$("#tab-login")?.addEventListener("click", () => setAuthTab("login"));
$("#tab-register")?.addEventListener("click", () => setAuthTab("register"));

$("#home-login-btn")?.addEventListener("click", async () => {
  const email = $("#home-email-input").value.trim();
  const pw = $("#home-password-input").value;
  if (!email || !email.includes("@")) { sayAuth("يرجى إدخال بريد إلكتروني صحيح"); return; }
  if (!pw || pw.length < 6) { sayAuth("يرجى إدخال كلمة المرور"); return; }
  try {
    await db.login(email, pw);
    $("#auth-modal").classList.add("hidden");
    showToast(t("تمام، سجلت دخولك"));
    await refreshAuthUI();
  } catch (e) { sayAuth(t(e.message)); }
});

$("#home-register-btn")?.addEventListener("click", async () => {
  const displayName = $("#home-reg-name").value.trim();
  const pw = $("#home-reg-password").value;
  if (!displayName) { sayAuth("يرجى إدخال الاسم الكامل"); return; }
  let email, phoneInfo;
  try {
    email = validateRealEmail($("#home-reg-email").value);
    if (!pw || pw.length < 6) throw new Error("كلمة المرور لازم تكون ٦ أحرف على الأقل");
    phoneInfo = validateCarrierPhone($("#home-country-code").value, $("#home-phone-input").value);
  } catch (e) {
    sayAuth(e.message);
    return;
  }
  try {
    const res = await db.register({ email, password: pw, display_name: displayName, ...phoneInfo });
    if (res.needsEmailConfirm) {
      sayAuth("تم إنشاء الحساب بنجاح — يرجى تفعيل حسابك من الرابط المرسل إلى بريدك الإلكتروني", true);
    } else {
      $("#auth-modal").classList.add("hidden");
      showToast("تم إنشاء الحساب وتسجيل الدخول بنجاح");
      await refreshAuthUI();
    }
  } catch (e) { sayAuth(t(e.message)); }
});
$("#home-save-name-btn")?.addEventListener("click", async () => {
  try {
    await db.updateProfileName($("#home-name-input").value);
    $("#auth-modal").classList.add("hidden");
    showToast(t("تم تحديث الاسم"));
    await refreshAuthUI();
  } catch (e) { sayAuth(t(e.message)); }
});
$("#home-signout-btn")?.addEventListener("click", async () => {
  await db.signOut();
  $("#auth-modal").classList.add("hidden");
  showToast(t("تم تسجيل الخروج"));
  await refreshAuthUI();
});

let renderTimer = null;
function scheduleRender() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(render, 350);
}

render();
db.onAuctionUpdate("*", scheduleRender);
window.addEventListener("langchange", render);
