import { getDB, fmtMoney } from "./db.js";
import { bindOwnerAuth, esc, showToast, paginateList, renderPager, FALLBACK_IMG, normalizeImageUrl } from "./ui.js";
import { exportToExcel, exportToPDF } from "./reports.js";
import { num } from "./i18n.js";

const db = await getDB();
const $ = (s) => document.querySelector(s);

let allOrders = [];
let oPage = 1;
let editingOrderId = null;

const SHIP_LABELS = {
  pending_payment: "بانتظار الدفع",
  preparing: "جاري التجهيز",
  shipped: "تم الشحن",
  delivered: "تم التسليم",
  cancelled: "ملغي",
};

function getFiltered() {
  const q = ($("#o-search")?.value || "").trim().toLowerCase();
  const st = $("#o-filter-ship")?.value || "all";
  return allOrders.filter((o) => {
    const sStatus = o.shipping_status || (o.payment_status === "paid" ? "preparing" : "pending_payment");
    if (st !== "all" && sStatus !== st) return false;
    if (!q) return true;
    const p = o.product || {};
    const w = o.winner || {};
    return `${p.product_code || ""} ${p.title || ""} ${w.display_name || ""} ${w.email || ""} ${w.phone || ""} ${o.tracking_number || ""}`.toLowerCase().includes(q);
  });
}

function renderOrders() {
  const filtered = getFiltered();
  const info = paginateList(filtered, oPage, $("#o-pagesize")?.value || "25");
  oPage = info.page;

  const tb = $("#orders-table");
  tb.innerHTML = "";
  if (!info.items.length) {
    tb.innerHTML = '<tr><td colspan="6" style="color:var(--muted)">لا توجد طلبات مطابقة</td></tr>';
    renderPager($("#o-pager"), info, (n) => { oPage = n; renderOrders(); });
    return;
  }

  info.items.forEach((o) => {
    const p = o.product || { title: "-", image_url: FALLBACK_IMG };
    const w = o.winner || {};
    const amount = o.current_price ?? o.start_price;
    const paid = o.payment_status === "paid";
    const sStatus = o.shipping_status || (paid ? "preparing" : "pending_payment");
    const addr = [w.city, w.address].filter(Boolean).join(" — ") || "-";

    const tr = document.createElement("tr");
    tr.innerHTML =
      '<td><div class="tbl-item"><img class="mini-thumb" src="' + esc(normalizeImageUrl(p.image_url) || FALLBACK_IMG) + '" onerror="this.onerror=null;this.src=\'' + FALLBACK_IMG + '\'" /><div>' +
      (p.product_code ? '<span class="code-badge">#' + esc(p.product_code) + "</span>" : "") +
      "<strong>" + esc(p.title) + "</strong></div></div></td>" +
      "<td><strong>" + esc(w.display_name || "-") + '</strong><div class="muted-sub" dir="ltr">' + esc(w.phone || w.email || "-") + '</div><div class="muted-sub">' + esc(addr) + "</div></td>" +
      "<td><strong>" + esc(fmtMoney(amount)) + '</strong><div><span class="pill ' + (paid ? "live" : "") + '">' + (paid ? "مدفوع" : "بانتظار الدفع") + "</span></div></td>" +
      '<td><span class="pill ' + (sStatus === "delivered" || sStatus === "shipped" ? "live" : "") + '">' + esc(SHIP_LABELS[sStatus] || sStatus) + "</span></td>" +
      '<td><div dir="ltr">' + esc(o.tracking_number || "-") + '</div><div class="muted-sub">' + esc(o.shipping_carrier || "") + "</div></td>" +
      '<td><div class="tbl-actions"></div></td>';
    const actions = tr.querySelector(".tbl-actions");
    const openModal = () => {
      editingOrderId = o.id;
      $("#m-pay-status").value = o.payment_status === "paid" ? "paid" : "pending_payment";
      $("#m-ship-status").value = sStatus;
      $("#m-carrier").value = o.shipping_carrier || "";
      $("#m-tracking").value = o.tracking_number || "";
      $("#m-notes").value = o.shipping_notes || "";
      $("#ship-modal").classList.remove("hidden");
    };

    if (!paid) {
      const payBtn = document.createElement("button");
      payBtn.type = "button";
      payBtn.className = "btn sm";
      payBtn.textContent = "تأكيد الدفع";
      payBtn.onclick = async () => {
        await db.updateOrderShipping(o.id, { payment_status: "paid", shipping_status: "preparing", paid_at: new Date().toISOString() });
        showToast("تم تأكيد الدفع وتحويل الطلب للتجهيز");
        loadOrders();
      };
      actions.appendChild(payBtn);
    } else if (sStatus === "preparing") {
      const shipBtn = document.createElement("button");
      shipBtn.type = "button";
      shipBtn.className = "btn sm";
      shipBtn.textContent = "شحن الطلب";
      shipBtn.onclick = () => { openModal(); $("#m-ship-status").value = "shipped"; };
      actions.appendChild(shipBtn);
    } else if (sStatus === "shipped") {
      const delivBtn = document.createElement("button");
      delivBtn.type = "button";
      delivBtn.className = "btn sm";
      delivBtn.textContent = "تم التسليم";
      delivBtn.onclick = async () => {
        await db.updateOrderShipping(o.id, { shipping_status: "delivered" });
        showToast("تم تسجيل التسليم بنجاح");
        loadOrders();
      };
      actions.appendChild(delivBtn);
    }

    if (w.phone) {
      const wa = document.createElement("a");
      wa.className = "btn sm ghost";
      wa.href = "https://wa.me/" + encodeURIComponent(w.phone.replace(/\D/g, ""));
      wa.target = "_blank";
      wa.rel = "noopener";
      wa.textContent = "واتساب";
      actions.appendChild(wa);
    }

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn sm ghost";
    editBtn.textContent = "تعديل";
    editBtn.onclick = openModal;
    actions.appendChild(editBtn);

    tb.appendChild(tr);
  });

  renderPager($("#o-pager"), info, (n) => { oPage = n; renderOrders(); });
}

async function loadOrders() {
  try {
    allOrders = await db.listOrders();
  } catch (e) {
    $("#orders-table").innerHTML = '<tr><td colspan="6" style="color:var(--danger)">' + esc(e.message) + "</td></tr>";
    return;
  }
  const paid = allOrders.filter((o) => o.payment_status === "paid").length;
  const shipped = allOrders.filter((o) => o.shipping_status === "shipped").length;
  const delivered = allOrders.filter((o) => o.shipping_status === "delivered").length;
  $("#o-stats").innerHTML =
    '<div class="stat"><div class="num">' + esc(num(allOrders.length)) + '</div><div class="lbl">إجمالي الطلبات</div></div>' +
    '<div class="stat"><div class="num">' + esc(num(paid)) + '</div><div class="lbl">مدفوع</div></div>' +
    '<div class="stat"><div class="num">' + esc(num(shipped)) + '</div><div class="lbl">تم الشحن</div></div>' +
    '<div class="stat"><div class="num">' + esc(num(delivered)) + '</div><div class="lbl">تم التسليم</div></div>';
  renderOrders();
}

$("#o-search")?.addEventListener("input", () => { oPage = 1; renderOrders(); });
$("#o-filter-ship")?.addEventListener("change", () => { oPage = 1; renderOrders(); });
$("#o-pagesize")?.addEventListener("change", () => { oPage = 1; renderOrders(); });

$("#m-close-btn")?.addEventListener("click", () => $("#ship-modal").classList.add("hidden"));
$("#m-save-btn")?.addEventListener("click", async () => {
  if (!editingOrderId) return;
  try {
    await db.updateOrderShipping(editingOrderId, {
      payment_status: $("#m-pay-status").value,
      shipping_status: $("#m-ship-status").value,
      shipping_carrier: $("#m-carrier").value.trim() || null,
      tracking_number: $("#m-tracking").value.trim() || null,
      shipping_notes: $("#m-notes").value.trim() || null,
    });
    $("#ship-modal").classList.add("hidden");
    showToast("تم تحديث حالة الطلب والشحن");
    loadOrders();
  } catch (e) { showToast(e.message, false); }
});

$("#o-export-xlsx")?.addEventListener("click", async () => {
  try {
    const rows = getFiltered().map((o) => ({
      "كود المنتج": o.product?.product_code || "",
      "المنتج": o.product?.title || "-",
      "الفائز": o.winner?.display_name || "-",
      "الموبايل": o.winner?.phone || "-",
      "العنوان": [o.winner?.city, o.winner?.address].filter(Boolean).join(" — "),
      "المبلغ": o.current_price ?? o.start_price,
      "الدفع": o.payment_status === "paid" ? "مدفوع" : "بانتظار الدفع",
      "الشحن": SHIP_LABELS[o.shipping_status] || o.shipping_status,
      "شركة الشحن": o.shipping_carrier || "",
      "رقم التتبع": o.tracking_number || "",
    }));
    await exportToExcel("mazadna-orders.xlsx", "Orders", rows);
    showToast("تم تصدير ملف Excel");
  } catch (e) { showToast(e.message, false); }
});

$("#o-export-pdf")?.addEventListener("click", () => {
  try {
    const rows = getFiltered().map((o) => [
      o.product?.title || "-",
      o.winner?.display_name || "-",
      o.winner?.phone || "-",
      fmtMoney(o.current_price ?? o.start_price),
      o.payment_status === "paid" ? "مدفوع" : "بانتظار الدفع",
      SHIP_LABELS[o.shipping_status] || o.shipping_status,
    ]);
    exportToPDF("تقرير الطلبات والشحن", ["المنتج", "الفائز", "الموبايل", "المبلغ", "الدفع", "الشحن"], rows);
  } catch (e) { showToast(e.message, false); }
});

const { refreshAuth } = bindOwnerAuth(db, loadOrders);
refreshAuth();
