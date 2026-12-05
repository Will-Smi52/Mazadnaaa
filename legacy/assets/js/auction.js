import { getDB, fmtMoney, auctionState, floorBid } from "./db.js";
import { registerTimer, countdownText, timeAgo, esc, FALLBACK_IMG, getProductImages, showToast } from "./ui.js";
import { COUNTRY_RULES, validateCarrierPhone, validateRealEmail } from "./reports.js";
import { CONFIG } from "./config.js";
import { t, num } from "./i18n.js";

const db = await getDB();
const id = new URLSearchParams(location.search).get("id");

const $ = (s) => document.querySelector(s);
const statusEl = $("#status");

function say(msg, ok) {
  statusEl.textContent = msg || "";
  statusEl.className = "status-line " + (ok ? "ok" : "err");
}

let auction = null;
let chosenIncrement = null;
let user = null;
let stopTimer = null;

function getIncrements(a) {
  const min = Math.max(1, Number(a.min_increment) || 50);
  const valid = CONFIG.BID_INCREMENTS.filter((x) => x >= min);
  if (valid.length >= 3) return valid.slice(0, 3);
  const set = new Set([min, min * 2, min * 5, ...valid]);
  return [...set].sort((x, y) => x - y).slice(0, 3);
}

async function refreshAuthUI() {
  user = await db.currentUser();
  const state = auction ? auctionState(auction) : null;
  const canBid = state === "live";
  let profileComplete = true;
  if (user && canBid) {
    const isAdmin = await db.isAdmin();
    if (!isAdmin) {
      const prof = await db.myProfile();
      profileComplete = !!(prof && prof.display_name && prof.phone && !prof.is_blocked);
    }
  }
  $("#profile-gate")?.classList.toggle("hidden", !user || !canBid || profileComplete);
  $("#bid-box").classList.toggle("hidden", !user || !canBid || !profileComplete);
  $("#login-box").classList.toggle("hidden", !!user || !canBid);
  if (user) {
    $("#user-display-label").textContent = t("هتزايد باسم:") + " " + (user.name || user.email);
  }
}

function renderWinnerBanner(state) {
  const banner = $("#winner-banner");
  const topBid = (auction.bids || [])[0];
  if (!topBid) {
    banner.classList.add("hidden");
    return;
  }
  banner.classList.remove("hidden");
  if (state === "live") {
    banner.className = "winner-banner live";
    banner.innerHTML = esc(t("أعلى مزايد حالياً:")) + " <strong>" + esc(topBid.bidder_name) + "</strong>";
  } else if (state === "closed" && auction.reserve_met === false) {
    banner.className = "winner-banner live";
    banner.innerHTML = esc("انتهى المزاد — لم يصل للحد الأدنى المطلوب للموافقة على البيع");
  } else if (state === "ended" || state === "closed") {
    banner.className = "winner-banner won";
    const isWinner = user && auction.winner_id && user.id === auction.winner_id;
    let html = esc(t("الفائز / أعلى مزايدة:")) + " <strong>" + esc(topBid.bidder_name) + "</strong> — " + esc(fmtMoney(topBid.amount));
    if (isWinner && auction.status === "closed") {
      const paid = auction.payment_status === "paid";
      const sSt = auction.shipping_status || (paid ? "preparing" : "pending_payment");
      const stepIdx = sSt === "delivered" ? 4 : sSt === "shipped" ? 3 : paid ? 2 : 1;
      html += `<div class="order-steps">
        <span class="order-step done">١. الفوز</span>
        <span class="order-step ${stepIdx >= 2 ? "done" : "active"}">٢. الدفع</span>
        <span class="order-step ${stepIdx >= 3 ? "done" : stepIdx === 2 ? "active" : ""}">٣. الشحن</span>
        <span class="order-step ${stepIdx >= 4 ? "done" : stepIdx === 3 ? "active" : ""}">٤. التسليم</span>
      </div>`;
      if (paid) {
        const shipMap = { preparing: "تم الدفع — جاري التجهيز للشحن", shipped: "تم الشحن", delivered: "تم التسليم" };
        const stTxt = shipMap[sSt] || "تم الدفع — جاري التجهيز للشحن";
        html += `<div style="margin-top:8px"><span class="pill live">${esc(stTxt)}</span></div>`;
        if (auction.tracking_number) {
          html += `<div class="muted-sub" style="margin-top:4px">رقم التتبع: <strong dir="ltr">${esc(auction.tracking_number)}</strong> (${esc(auction.shipping_carrier || "")})</div>`;
        }
      } else {
        html += `<div style="margin-top:10px"><button type="button" class="btn sm" id="open-checkout-btn">إتمام الدفع الآن (${esc(fmtMoney(topBid.amount))})</button></div>`;
      }
    }
    banner.innerHTML = html;
    $("#open-checkout-btn")?.addEventListener("click", openCheckoutModal);
  } else {
    banner.classList.add("hidden");
  }
}

function renderBids() {
  const list = $("#bids-list");
  list.innerHTML = "";
  (auction.bids || []).forEach((b) => {
    const li = document.createElement("li");
    li.innerHTML =
      "<span>" + esc(b.bidder_name) + '</span><span class="when">' + esc(timeAgo(b.created_at)) + "</span><b>" + esc(fmtMoney(b.amount)) + "</b>";
    list.appendChild(li);
  });
  if (!(auction.bids || []).length) {
    list.innerHTML = '<li style="color:var(--muted)">' + esc(t("لسه مفيش مزايدات - كون أول واحد")) + "</li>";
  }
}

function syncBidButtonText() {
  if (!auction) return;
  const state = auctionState(auction);
  const btn = $("#bid-btn");
  btn.disabled = state !== "live";
  const custom = Number($("#custom-bid-input").value);
  if (state === "live" && custom > 0) {
    btn.textContent = t("زايد بـ") + " " + fmtMoney(custom);
  } else {
    btn.textContent = t("زايد");
  }
}

async function render() {
  const state = auctionState(auction);
  const prod = auction.product || { title: "-", description: "", category: "عام", image_url: FALLBACK_IMG };
  $("#a-cat").textContent = prod.category || t("عام");
  const imgs = getProductImages(prod);
  const mainImg = $("#a-img");
  mainImg.onerror = () => { mainImg.onerror = null; mainImg.src = FALLBACK_IMG; };
  mainImg.src = imgs[0];
  mainImg.alt = prod.title;

  const gal = $("#a-gallery");
  if (gal) {
    gal.innerHTML = "";
    if (imgs.length > 1) {
      imgs.forEach((src, idx) => {
        const im = document.createElement("img");
        im.className = "gallery-thumb" + (idx === 0 ? " active" : "");
        im.src = src;
        im.alt = prod.title;
        im.onerror = () => { im.onerror = null; im.src = FALLBACK_IMG; };
        im.onclick = () => {
          mainImg.src = src;
          gal.querySelectorAll(".gallery-thumb").forEach((x) => x.classList.remove("active"));
          im.classList.add("active");
        };
        gal.appendChild(im);
      });
    }
  }

  $("#a-title").innerHTML = (prod.product_code ? '<span class="code-badge">#' + esc(prod.product_code) + "</span>" : "") + esc(prod.title);
  $("#a-desc").textContent = prod.description || "";
  const est = prod.estimate_min && prod.estimate_max
    ? t("التقدير") + ": " + fmtMoney(prod.estimate_min) + " - " + fmtMoney(prod.estimate_max)
    : "";
  $("#a-estimate").textContent = est;
  const price = auction.current_price != null ? auction.current_price : auction.start_price;
  $("#a-price").textContent = fmtMoney(price);
  $("#a-bidcount").textContent = num(auction.bid_count || 0) + " " + t("مزايدة");
  $("#a-floor").textContent = state === "live" ? t("أقل مزايدة جاية") + ": " + fmtMoney(floorBid(auction)) : "";

  let finalizing = false;
  const stateEl = $("#a-state");
  if (stopTimer) stopTimer();
  stopTimer = registerTimer(() => {
    const st = auctionState(auction);
    if (st === "upcoming") {
      stateEl.textContent = t("يبدأ بعد") + " " + countdownText(auction.starts_at);
      stateEl.className = "timer upcoming";
    } else if (st === "live") {
      const diff = new Date(auction.ends_at).getTime() - Date.now();
      stateEl.textContent = t("باقي") + " " + countdownText(auction.ends_at);
      stateEl.className = "timer" + (diff < 60e3 ? " urgent" : "");
    } else {
      stateEl.textContent = st === "closed" ? t("مقفول") : t("المزاد خلص");
      stateEl.className = "timer upcoming";
      if (st === "ended" && auction.status === "open" && !finalizing) {
        finalizing = true;
        db.finalizeExpiredAuction(id).then(async () => {
          try { auction = await db.getAuction(id); await render(); } catch (_) {}
        });
      }
    }
  });

  renderWinnerBanner(state);
  renderBids();
  await refreshAuthUI();
  syncBidButtonText();
}

function renderIncrements() {
  const row = $("#increments");
  row.innerHTML = "";
  const incs = getIncrements(auction);
  if (chosenIncrement == null || !incs.includes(chosenIncrement)) {
    chosenIncrement = incs[0];
  }
  const base = () => Number(auction.current_price != null ? auction.current_price : auction.start_price);
  $("#custom-bid-input").min = floorBid(auction);
  $("#custom-bid-input").value = base() + chosenIncrement;

  incs.forEach((inc) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "choice" + (chosenIncrement === inc ? " active" : "");
    b.textContent = "+" + num(inc);
    b.onclick = () => {
      chosenIncrement = inc;
      row.querySelectorAll(".choice").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      $("#custom-bid-input").value = base() + inc;
      syncBidButtonText();
    };
    row.appendChild(b);
  });
}

$("#custom-bid-input").addEventListener("input", () => {
  $("#increments").querySelectorAll(".choice").forEach((x) => x.classList.remove("active"));
  syncBidButtonText();
});

$("#bid-btn").addEventListener("click", async () => {
  const amount = Number($("#custom-bid-input").value);
  if (!amount || Number.isNaN(amount)) { say(t("اختار قيمة الزيادة الأول")); return; }
  $("#bid-btn").disabled = true;
  try {
    await db.placeBid(auction.id, amount);
    if (db.mode() === "live") {
      auction = await db.getAuction(id);
      renderIncrements();
      await render();
    }
    say(t("مزايدتك اتسجلت") + ": " + fmtMoney(amount), true);
    showToast(t("مزايدتك اتسجلت") + ": " + fmtMoney(amount));
  } catch (e) {
    say(t(e.message));
  } finally {
    $("#bid-btn").disabled = false;
  }
});

$("#change-name-btn")?.addEventListener("click", async () => {
  const current = user ? (user.name || "") : "";
  const next = prompt(t("اكتب اسمك اللي هيظهر في المزايدات:"), current);
  if (next === null) return;
  try {
    await db.updateProfileName(next);
    await refreshAuthUI();
    showToast(t("تم تحديث الاسم"));
  } catch (e) {
    say(t(e.message));
  }
});

$("#share-btn")?.addEventListener("click", async () => {
  const url = location.href;
  const title = auction && auction.product ? auction.product.title : "مزادنا";
  try {
    if (navigator.share) {
      await navigator.share({ title, url });
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      showToast(t("تم نسخ رابط المزاد"));
    }
  } catch (_) {}
});

const aCountrySel = $("#a-country-code");
if (aCountrySel) {
  COUNTRY_RULES.forEach((c) => {
    const o = document.createElement("option");
    o.value = c.code;
    o.textContent = c.name;
    aCountrySel.appendChild(o);
  });
}

function setAuctionAuthTab(mode) {
  const isReg = mode === "register";
  $("#a-tab-login")?.classList.toggle("active", !isReg);
  $("#a-tab-register")?.classList.toggle("active", isReg);
  $("#a-login-fields")?.classList.toggle("hidden", isReg);
  $("#a-register-fields")?.classList.toggle("hidden", !isReg);
  say("", true);
}
$("#a-tab-login")?.addEventListener("click", () => setAuctionAuthTab("login"));
$("#a-tab-register")?.addEventListener("click", () => setAuctionAuthTab("register"));

$("#a-login-btn")?.addEventListener("click", async () => {
  const email = $("#email-input").value.trim();
  const pw = $("#a-password-input").value;
  if (!email || !email.includes("@")) { say("يرجى إدخال بريد إلكتروني صحيح"); return; }
  if (!pw || pw.length < 6) { say("يرجى إدخال كلمة المرور"); return; }
  try {
    await db.login(email, pw);
    say("تم تسجيل الدخول بنجاح", true);
    await refreshAuthUI();
  } catch (e) { say(t(e.message)); }
});

$("#a-register-btn")?.addEventListener("click", async () => {
  const displayName = $("#a-reg-name").value.trim();
  const pw = $("#a-reg-password").value;
  if (!displayName) { say("يرجى إدخال الاسم الكامل"); return; }
  let email, phoneInfo;
  try {
    email = validateRealEmail($("#a-reg-email").value);
    if (!pw || pw.length < 6) throw new Error("كلمة المرور لازم تكون ٦ أحرف على الأقل");
    phoneInfo = validateCarrierPhone($("#a-country-code").value, $("#a-phone-input").value);
  } catch (e) {
    say(e.message);
    return;
  }
  try {
    const res = await db.register({ email, password: pw, display_name: displayName, ...phoneInfo });
    if (res.needsEmailConfirm) {
      say("تم إنشاء الحساب — يرجى تفعيل حسابك من الرابط المرسل إلى بريدك الإلكتروني", true);
    } else {
      say("تم إنشاء الحساب وتسجيل الدخول بنجاح", true);
      await refreshAuthUI();
    }
  } catch (e) { say(t(e.message)); }
});

$("#auth-link").addEventListener("click", async (e) => {
  e.preventDefault();
  if (await db.currentUser()) { await db.signOut(); await refreshAuthUI(); }
  else $("#login-box").classList.remove("hidden");
});

async function boot() {
  if (!id) { $("#not-found").classList.remove("hidden"); return; }
  try {
    auction = await db.getAuction(id);
  } catch (_) { auction = null; }
  if (!auction) { $("#not-found").classList.remove("hidden"); return; }
  if (auction.status === "open" && auctionState(auction) === "ended") {
    await db.finalizeExpiredAuction(id);
    try { auction = await db.getAuction(id); } catch (_) {}
  }
  $("#auction-root").classList.remove("hidden");
  renderIncrements();
  await render();
  const params = new URLSearchParams(location.search);
  const stripeSession = params.get("stripe_session");
  if (stripeSession && db.verifyStripeSession) {
    const res = await db.verifyStripeSession(stripeSession);
    if (res && res.paid) {
      await db.confirmOrderPayment(id, { payment_method: "stripe" });
      showToast("تم تأكيد الدفع عبر Stripe بنجاح وتحويل الطلب للشحن");
      auction = await db.getAuction(id);
      await render();
    }
  } else if (params.get("pay") === "1" && auction.status === "closed" && auction.payment_status !== "paid" && user && auction.winner_id === user.id) {
    openCheckoutModal();
  }
  let updateTimer = null;
  db.onAuctionUpdate(id, () => {
    clearTimeout(updateTimer);
    updateTimer = setTimeout(async () => {
      try {
        auction = await db.getAuction(id);
        renderIncrements();
        await render();
      } catch (_) {}
    }, 250);
  });
  window.addEventListener("langchange", () => {
    if (auction) {
      renderIncrements();
      render();
    }
  });
}

async function openCheckoutModal() {
  if (!auction) return;
  const amount = auction.current_price ?? auction.start_price;
  $("#co-summary").innerHTML = esc(auction.product?.title || "-") + " — <strong>" + esc(fmtMoney(amount)) + "</strong>";
  try {
    const prof = await db.myProfile();
    if (prof) {
      $("#co-city").value = prof.city || "";
      $("#co-address").value = prof.address || "";
    }
  } catch (_) {}
  $("#co-status").textContent = "";
  $("#checkout-modal").classList.remove("hidden");
}

$("#co-close-btn")?.addEventListener("click", () => $("#checkout-modal").classList.add("hidden"));
$("#co-confirm-btn")?.addEventListener("click", async () => {
  const city = $("#co-city").value.trim();
  const address = $("#co-address").value.trim();
  const payment_method = $("#co-method").value;
  if (!city || !address) {
    $("#co-status").textContent = "يرجى إدخال المدينة وعنوان التوصيل";
    $("#co-status").className = "status-line err";
    return;
  }
  try {
    if (payment_method === "cod") {
      await db.updateMyProfile({ city, address });
      await db.confirmOrderPayment(auction.id, { payment_method: "cod", city, address });
      $("#checkout-modal").classList.add("hidden");
      showToast("تم تأكيد الطلب (الدفع عند الاستلام) وتحويله للشحن");
      auction = await db.getAuction(id);
      await render();
      return;
    }
    if (CONFIG.PAYMENT_CHECKOUT_URL) {
      await db.updateMyProfile({ city, address });
      location.href = `${CONFIG.PAYMENT_CHECKOUT_URL}?auction_id=${encodeURIComponent(auction.id)}&amount=${encodeURIComponent(auction.current_price ?? auction.start_price)}`;
      return;
    }
    $("#co-status").textContent = "جاري التحويل لبوابة الدفع Stripe...";
    $("#co-status").className = "status-line ok";
    await db.updateMyProfile({ city, address });
    const stripeUrl = await db.startStripeCheckout(auction);
    location.href = stripeUrl;
  } catch (e) {
    $("#co-status").textContent = e.message;
    $("#co-status").className = "status-line err";
  }
});

boot();
