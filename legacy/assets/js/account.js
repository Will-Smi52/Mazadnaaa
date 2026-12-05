import { getDB, fmtMoney, auctionState } from "./db.js";
import { esc, FALLBACK_IMG, normalizeImageUrl, showToast } from "./ui.js";
import { COUNTRY_RULES, validateCarrierPhone } from "./reports.js";
import { CONFIG } from "./config.js";

const db = await getDB();
const $ = (s) => document.querySelector(s);

const accCountry = $("#acc-country-code");
if (accCountry) {
  COUNTRY_RULES.forEach((c) => {
    const o = document.createElement("option");
    o.value = c.code;
    o.textContent = c.name;
    accCountry.appendChild(o);
  });
}

function openTab(name) {
  ["profile", "bids", "orders", "payments"].forEach((t) => {
    document.querySelector(`[data-acc-tab="${t}"]`)?.classList.toggle("active", t === name);
    $(`#sec-${t}`)?.classList.toggle("hidden", t !== name);
  });
}

document.querySelectorAll("[data-acc-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.getAttribute("data-acc-tab");
    location.hash = tab;
    openTab(tab);
  });
});

window.addEventListener("hashchange", () => {
  const h = (location.hash || "#profile").replace("#", "");
  if (["profile", "bids", "orders", "payments"].includes(h)) openTab(h);
});

async function boot() {
  const user = await db.currentUser();
  if (!user) {
    $("#acc-guest").classList.remove("hidden");
    return;
  }
  $("#acc-root").classList.remove("hidden");
  const h = (location.hash || "#profile").replace("#", "");
  if (["profile", "bids", "orders", "payments"].includes(h)) openTab(h);

  const [prof, data] = await Promise.all([db.myProfile(), db.myBidsAndOrders()]);
  if (prof) {
    $("#acc-name").value = prof.display_name || "";
    $("#acc-email").value = prof.email || user.email || "";
    if (prof.country_code && $("#acc-country-code")) $("#acc-country-code").value = prof.country_code;
    $("#acc-phone").value = prof.phone ? prof.phone.replace(prof.country_code || "", "") : "";
    if (prof.phone_verified) $("#acc-phone").disabled = true;
    $("#acc-city").value = prof.city || "";
    $("#acc-address").value = prof.address || "";
  }

  // مزايداتي
  const bt = $("#acc-bids-table");
  bt.innerHTML = "";
  if (!data.bids.length) {
    bt.innerHTML = '<tr><td colspan="5" style="color:var(--muted)">لم تشارك في أي مزاد بعد</td></tr>';
  } else {
    const seen = new Set();
    data.bids.forEach((b) => {
      if (!b.auction || seen.has(b.auction.id)) return;
      seen.add(b.auction.id);
      const a = b.auction;
      const p = a.product || { title: "-", image_url: FALLBACK_IMG };
      const st = auctionState(a);
      const tr = document.createElement("tr");
      tr.innerHTML =
        '<td><div class="tbl-item"><img class="mini-thumb" src="' + esc(normalizeImageUrl(p.image_url) || FALLBACK_IMG) + '" onerror="this.onerror=null;this.src=\'' + FALLBACK_IMG + '\'" /><div>' +
        (p.product_code ? '<span class="code-badge">#' + esc(p.product_code) + "</span>" : "") +
        "<strong>" + esc(p.title) + "</strong></div></div></td>" +
        "<td>" + esc(fmtMoney(b.amount)) + "</td>" +
        "<td>" + esc(fmtMoney(a.current_price ?? a.start_price)) + "</td>" +
        '<td><span class="pill ' + esc(st) + '">' + esc(st === "live" ? "شغال" : st === "closed" ? "مقفول" : "انتهى") + "</span></td>" +
        '<td><a class="btn sm ghost" href="auction.html?id=' + encodeURIComponent(a.id) + '">عرض المزاد</a></td>';
      bt.appendChild(tr);
    });
  }

  // الطلبات والتوصيل + المدفوعات
  const ot = $("#acc-orders-table");
  const pt = $("#acc-payments-table");
  ot.innerHTML = "";
  pt.innerHTML = "";
  if (!data.orders.length) {
    ot.innerHTML = '<tr><td colspan="4" style="color:var(--muted)">لا توجد طلبات حالياً</td></tr>';
    pt.innerHTML = '<tr><td colspan="4" style="color:var(--muted)">لا توجد مدفوعات مستحقة</td></tr>';
  } else {
    const addr = [prof?.city, prof?.address].filter(Boolean).join(" — ") || "يرجى إضافة عنوان التوصيل في بيانات الحساب";
    data.orders.forEach((o) => {
      const p = o.product || { title: "-" };
      const amount = o.current_price ?? o.start_price;
      const paid = o.payment_status === "paid";
      const shipLabels = { pending_payment: "بانتظار الدفع", preparing: "تم الدفع — جاري التجهيز", shipped: "تم الشحن", delivered: "تم التسليم" };
      const sStatus = o.shipping_status || (paid ? "preparing" : "pending_payment");
      const payHref = `auction.html?id=${encodeURIComponent(o.id)}&pay=1`;

      const tr1 = document.createElement("tr");
      tr1.innerHTML =
        "<td>" + (p.product_code ? '<span class="code-badge">#' + esc(p.product_code) + "</span>" : "") + esc(p.title) + "</td>" +
        "<td>" + esc(fmtMoney(amount)) + "</td>" +
        '<td><span class="pill ' + (paid ? "live" : "") + '">' + esc(shipLabels[sStatus] || sStatus) + "</span>" +
        (o.tracking_number ? '<div class="muted-sub" dir="ltr">' + esc(o.tracking_number) + " (" + esc(o.shipping_carrier || "") + ")</div>" : "") + "</td>" +
        '<td class="muted-sub">' + esc(addr) + "</td>";
      ot.appendChild(tr1);

      const tr2 = document.createElement("tr");
      tr2.innerHTML =
        "<td>" + esc(p.title) + "</td>" +
        "<td><strong>" + esc(fmtMoney(amount)) + "</strong></td>" +
        '<td><span class="pill ' + (paid ? "live" : "") + '">' + (paid ? "مدفوع" : "مستحق الدفع") + "</span></td>" +
        '<td>' + (paid ? "✓" : '<a class="btn sm" href="' + esc(payHref) + '">إتمام الدفع</a>') + "</td>";
      pt.appendChild(tr2);
    });
  }
}

$("#acc-save-btn")?.addEventListener("click", async () => {
  try {
    const name = $("#acc-name").value.trim();
    if (!name) throw new Error("يرجى إدخال الاسم الكامل");
    const patch = {
      display_name: name,
      city: $("#acc-city").value.trim(),
      address: $("#acc-address").value.trim(),
    };
    const rawPhone = $("#acc-phone").value.trim();
    if (!$("#acc-phone").disabled && rawPhone) {
      const phoneInfo = validateCarrierPhone($("#acc-country-code").value, rawPhone);
      Object.assign(patch, phoneInfo);
    }
    await db.updateMyProfile(patch);
    $("#acc-status").textContent = "تم حفظ بيانات الحساب بنجاح";
    $("#acc-status").className = "status-line ok";
    showToast("تم حفظ البيانات");
  } catch (e) {
    $("#acc-status").textContent = e.message;
    $("#acc-status").className = "status-line err";
  }
});

boot();
