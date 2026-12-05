import { getDB, fmtMoney, auctionState } from "./db.js";
import { bindOwnerAuth, esc, FALLBACK_IMG, isLocalFilePath, normalizeImageUrl, showToast, paginateList, renderPager } from "./ui.js";
import { exportToExcel, exportToPDF, downloadProductsTemplate, parseProductsExcel } from "./reports.js";
import { num, t } from "./i18n.js";

const db = await getDB();
const $ = (s) => document.querySelector(s);

let editingProductId = null;
let editingAuctionId = null;
let cachedProducts = [];
let cachedAuctions = [];
const selectedProductIds = new Set();
const selectedAuctionIds = new Set();
let pPage = 1;
let aPage = 1;

function toLocalInputValue(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function setImagePreview(src) {
  const clean = (src || "").trim();
  const prev = $("#p-img-preview");
  const placeholder = $("#upload-placeholder");
  const clearBtn = $("#clear-img-btn");
  if (!clean) {
    prev.src = "";
    prev.classList.add("hidden");
    placeholder.classList.remove("hidden");
    clearBtn.classList.add("hidden");
    return;
  }
  if (isLocalFilePath(clean)) {
    prev.classList.add("hidden");
    placeholder.classList.remove("hidden");
    clearBtn.classList.remove("hidden");
    say("#product-status", t("المتصفح يمنع مسار ملف محلي من جهازك؛ ارفع الصورة بالضغط على مربع الرفع فوق"));
    return;
  }
  prev.onerror = () => {
    prev.classList.add("hidden");
    placeholder.classList.remove("hidden");
    say("#product-status", t("تعذر تحميل الصورة من الرابط ده؛ تأكد من الرابط أو ارفع الصورة من جهازك"));
  };
  prev.onload = () => {
    prev.classList.remove("hidden");
    placeholder.classList.add("hidden");
    clearBtn.classList.remove("hidden");
    say("#product-status", "", true);
  };
  prev.src = normalizeImageUrl(clean);
}

function resetProductForm() {
  editingProductId = null;
  ["#p-title", "#p-desc", "#p-cat", "#p-img", "#p-est-min", "#p-est-max", "#p-reserve", "#p-img-file"].forEach((s) => {
    const el = $(s);
    if (el) el.value = "";
  });
  $("#product-form-heading").textContent = t("أضف منتج");
  $("#add-product-btn").textContent = t("حفظ المنتج");
  $("#cancel-edit-btn").classList.add("hidden");
  setImagePreview("");
}

function startEditProduct(p) {
  editingProductId = p.id;
  $("#p-title").value = p.title || "";
  $("#p-desc").value = p.description || "";
  $("#p-cat").value = p.category || "";
  $("#p-img").value = p.image_url || "";
  $("#p-est-min").value = p.estimate_min != null ? p.estimate_min : "";
  $("#p-est-max").value = p.estimate_max != null ? p.estimate_max : "";
  $("#p-reserve").value = p.reserve_price != null ? p.reserve_price : "";
  $("#product-form-heading").textContent = t("تعديل منتج");
  $("#add-product-btn").textContent = t("حفظ التعديلات");
  $("#cancel-edit-btn").classList.remove("hidden");
  setImagePreview(p.image_url || "");
  $("#product-form-panel").scrollIntoView({ behavior: "smooth", block: "start" });
}

function openAuctionModal(a) {
  editingAuctionId = a.id;
  $("#edit-a-start").value = a.start_price;
  $("#edit-a-start").disabled = (a.bid_count || 0) > 0;
  $("#edit-a-inc").value = a.min_increment || 50;
  $("#edit-a-ends").value = toLocalInputValue(a.ends_at);
  $("#edit-a-status").value = a.status || "open";
  say("#edit-auction-status", "", true);
  $("#auction-modal").classList.remove("hidden");
}

function closeAuctionModal() {
  editingAuctionId = null;
  $("#auction-modal").classList.add("hidden");
}

async function handleImageFile(file) {
  if (!file) return;
  try {
    say("#product-status", t("جاري تجهيز الصورة..."), true);
    const url = await db.uploadProductImage(file);
    $("#p-img").value = url;
    setImagePreview(url);
    showToast(t("تم تحميل الصورة بنجاح"));
  } catch (e) {
    say("#product-status", t(e.message));
  }
}

async function renderDash() {
  const [s, products, auctions] = await Promise.all([
    db.adminStats(),
    db.listProducts(),
    db.listAuctions(),
  ]);
  cachedProducts = products;
  cachedAuctions = auctions;

  $("#stats").innerHTML =
    '<div class="stat"><div class="num">' + esc(num(s.auctions)) + '</div><div class="lbl">' + esc(t("مزاد")) + "</div></div>" +
    '<div class="stat"><div class="num">' + esc(num(s.live)) + '</div><div class="lbl">' + esc(t("شغال دلوقتي")) + "</div></div>" +
    '<div class="stat"><div class="num">' + esc(num(s.bids)) + '</div><div class="lbl">' + esc(t("مزايدة")) + "</div></div>" +
    '<div class="stat"><div class="num">' + esc(num(s.products ?? products.length)) + '</div><div class="lbl">' + esc(t("المنتجات")) + "</div></div>" +
    '<div class="stat"><div class="num">' + esc(num(s.users)) + '</div><div class="lbl">' + esc(t("مستخدمين")) + "</div></div>";

  // قائمة اختيار المنتج لفتح مزاد
  const sel = $("#a-product");
  const prevValue = sel.value;
  sel.innerHTML = "";
  const seen = new Set();
  products.forEach((p) => {
    if (!p || seen.has(p.id)) return;
    seen.add(p.id);
    const o = document.createElement("option");
    o.value = p.id;
    o.textContent = p.title;
    sel.appendChild(o);
  });
  if (prevValue && seen.has(prevValue)) sel.value = prevValue;

  // تعبئة فلتر التصنيفات
  const catSel = $("#p-filter-cat");
  if (catSel) {
    const prevCat = catSel.value || "all";
    const cats = [...new Set(products.map((p) => (p.category || "").trim()).filter(Boolean))];
    catSel.innerHTML = '<option value="all">' + esc(t("كل التصنيفات")) + "</option>";
    cats.forEach((c) => {
      const o = document.createElement("option");
      o.value = c;
      o.textContent = c;
      catSel.appendChild(o);
    });
    catSel.value = cats.includes(prevCat) ? prevCat : "all";
  }

  renderProductsTable();
  renderAuctionsTable();
}

function getFilteredProducts() {
  const q = ($("#p-search")?.value || "").trim().toLowerCase();
  const cat = $("#p-filter-cat")?.value || "all";
  const sort = $("#p-sort")?.value || "newest";
  let list = cachedProducts.filter((p) => {
    if (cat !== "all" && (p.category || "").trim() !== cat) return false;
    if (!q) return true;
    return `${p.title || ""} ${p.description || ""} ${p.category || ""}`.toLowerCase().includes(q);
  });
  if (sort === "title") list.sort((a, b) => (a.title || "").localeCompare(b.title || ""));
  else if (sort === "est_desc") list.sort((a, b) => Number(b.estimate_max || b.estimate_min || 0) - Number(a.estimate_max || a.estimate_min || 0));
  return list;
}

function syncProductBulkBar(visibleItems) {
  const bar = $("#p-bulk-bar");
  const cnt = $("#p-bulk-count");
  const allChk = $("#p-select-all");
  if (!bar) return;
  bar.classList.toggle("hidden", selectedProductIds.size === 0);
  if (cnt) cnt.textContent = "تم تحديد " + num(selectedProductIds.size) + " منتج";
  if (allChk) {
    allChk.checked = visibleItems.length > 0 && visibleItems.every((p) => selectedProductIds.has(p.id));
  }
}

function renderProductsTable() {
  const filtered = getFilteredProducts();
  const pageSize = $("#p-pagesize")?.value || "25";
  const info = paginateList(filtered, pPage, pageSize);
  pPage = info.page;
  const products = info.items;

  const ptb = $("#products-table");
  ptb.innerHTML = "";
  if (!products.length) {
    ptb.innerHTML = '<tr><td colspan="5" style="color:var(--muted)">' + esc(t("لسه مفيش منتجات مضافة")) + "</td></tr>";
  } else {
    products.forEach((p) => {
      const est = p.estimate_min && p.estimate_max
        ? fmtMoney(p.estimate_min) + " - " + fmtMoney(p.estimate_max)
        : (p.estimate_min ? fmtMoney(p.estimate_min) : "-");
      const resTxt = p.reserve_price ? '<div class="muted-sub">Reserve: ' + esc(fmtMoney(p.reserve_price)) + "</div>" : "";
      const tr = document.createElement("tr");
      tr.innerHTML =
        '<td><input type="checkbox" class="chk p-row-chk"' + (selectedProductIds.has(p.id) ? " checked" : "") + " /></td>" +
        '<td><div class="tbl-item"><img class="mini-thumb" src="' + esc(normalizeImageUrl(p.image_url) || FALLBACK_IMG) + '" alt="" onerror="this.onerror=null;this.src=\'' + FALLBACK_IMG + '\'" /><div>' +
        (p.product_code ? '<span class="code-badge">#' + esc(p.product_code) + "</span>" : "") +
        "<strong>" + esc(p.title) + "</strong>" +
        (p.description ? '<div class="muted-sub">' + esc(p.description.slice(0, 60)) + (p.description.length > 60 ? "..." : "") + "</div>" : "") +
        "</div></div></td>" +
        "<td>" + esc(p.category || "-") + "</td>" +
        "<td>" + esc(est) + resTxt + "</td>" +
        '<td><div class="tbl-actions"></div></td>';
      tr.querySelector(".p-row-chk").addEventListener("change", (e) => {
        if (e.target.checked) selectedProductIds.add(p.id);
        else selectedProductIds.delete(p.id);
        syncProductBulkBar(products);
      });
      const actions = tr.querySelector(".tbl-actions");

      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "btn sm ghost";
      openBtn.textContent = t("افتح مزاد");
      openBtn.onclick = () => {
        $("#a-product").value = p.id;
        $("#open-auction-heading").scrollIntoView({ behavior: "smooth", block: "start" });
        $("#a-start").focus();
      };

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn sm ghost";
      editBtn.textContent = t("تعديل");
      editBtn.onclick = () => startEditProduct(p);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn sm danger";
      delBtn.textContent = t("حذف");
      delBtn.onclick = async () => {
        if (!confirm(t("متأكد إنك عايز تحذف المنتج ده؟ أي مزادات مرتبطة بيه هتتحذف."))) return;
        try {
          await db.deleteProduct(p.id);
          selectedProductIds.delete(p.id);
          if (editingProductId === p.id) resetProductForm();
          showToast(t("تم حذف المنتج"));
          renderDash();
        } catch (e) {
          showToast(t(e.message), false);
        }
      };

      actions.append(openBtn, editBtn, delBtn);
      ptb.appendChild(tr);
    });
  }
  syncProductBulkBar(products);
  renderPager($("#p-pager"), info, (next) => { pPage = next; renderProductsTable(); });
}

function getFilteredAuctions() {
  const q = ($("#a-search")?.value || "").trim().toLowerCase();
  const stFilter = $("#a-filter-status")?.value || "all";
  const sort = $("#a-sort")?.value || "ending";
  let list = cachedAuctions.filter((a) => {
    const st = auctionState(a);
    if (stFilter !== "all" && st !== stFilter) return false;
    if (!q) return true;
    const prod = a.product || {};
    return `${prod.title || ""} ${prod.category || ""} ${st}`.toLowerCase().includes(q);
  });
  const priceOf = (a) => Number(a.current_price != null ? a.current_price : a.start_price);
  if (sort === "price_desc") list.sort((a, b) => priceOf(b) - priceOf(a));
  else if (sort === "bids_desc") list.sort((a, b) => (b.bid_count || 0) - (a.bid_count || 0));
  else list.sort((a, b) => new Date(a.ends_at) - new Date(b.ends_at));
  return list;
}

function syncAuctionBulkBar(visibleItems) {
  const bar = $("#a-bulk-bar");
  const cnt = $("#a-bulk-count");
  const allChk = $("#a-select-all");
  if (!bar) return;
  bar.classList.toggle("hidden", selectedAuctionIds.size === 0);
  if (cnt) cnt.textContent = "تم تحديد " + num(selectedAuctionIds.size) + " مزاد";
  if (allChk) {
    allChk.checked = visibleItems.length > 0 && visibleItems.every((a) => selectedAuctionIds.has(a.id));
  }
}

function renderAuctionsTable() {
  const filtered = getFilteredAuctions();
  const pageSize = $("#a-pagesize")?.value || "25";
  const info = paginateList(filtered, aPage, pageSize);
  aPage = info.page;
  const auctions = info.items;

  const tb = $("#auctions-table");
  tb.innerHTML = "";
  if (!auctions.length) {
    tb.innerHTML = '<tr><td colspan="6" style="color:var(--muted)">' + esc(t("لسه مفيش مزادات")) + "</td></tr>";
  } else {
    auctions.forEach((a) => {
      const st = auctionState(a);
      const stText = t({ live: "شغال", upcoming: "قادم", ended: "انتهى", closed: "مقفول", cancelled: "ملغي", draft: "مسودة" }[st] || st);
      const prod = a.product || { title: "-", image_url: FALLBACK_IMG };
      const tr = document.createElement("tr");
      tr.innerHTML =
        '<td><input type="checkbox" class="chk a-row-chk"' + (selectedAuctionIds.has(a.id) ? " checked" : "") + " /></td>" +
        '<td><div class="tbl-item"><img class="mini-thumb" src="' + esc(prod.image_url || FALLBACK_IMG) + '" alt="" onerror="this.onerror=null;this.src=\'' + FALLBACK_IMG + '\'" /><a href="auction.html?id=' + encodeURIComponent(a.id) + '">' + esc(prod.title) + "</a></div></td>" +
        "<td>" + esc(fmtMoney(a.current_price != null ? a.current_price : a.start_price)) + "</td>" +
        "<td>" + esc(num(a.bid_count || 0)) + "</td>" +
        '<td><span class="pill ' + esc(st) + '">' + esc(stText) + "</span></td>" +
        '<td><div class="tbl-actions"></div></td>';
      tr.querySelector(".a-row-chk").addEventListener("change", (e) => {
        if (e.target.checked) selectedAuctionIds.add(a.id);
        else selectedAuctionIds.delete(a.id);
        syncAuctionBulkBar(auctions);
      });
      const actions = tr.querySelector(".tbl-actions");

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn sm ghost";
      editBtn.textContent = t("تعديل");
      editBtn.onclick = () => openAuctionModal(a);
      actions.appendChild(editBtn);

      if (st === "live" || st === "upcoming") {
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "btn sm ghost";
        closeBtn.textContent = t("اقفل");
        closeBtn.onclick = async () => {
          if (!confirm(t("متأكد إنك عايز تقفل المزاد ده؟"))) return;
          try {
            const res = await db.closeAuction(a.id);
            if (res && res.reserve_met) {
              showToast(`تم البيع للفائز: ${res.winner_name || res.winner_email || "-"} (${fmtMoney(res.winning_amount)})`);
            } else if (res && res.reserve_met === false) {
              showToast("تم قفل المزاد — لم يصل للسعر الاحتياطي (Reserve)", false);
            } else {
              showToast(t("تم قفل المزاد"));
            }
            renderDash();
          } catch (e) { showToast(t(e.message), false); }
        };
        actions.appendChild(closeBtn);
      }

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn sm danger";
      delBtn.textContent = t("حذف");
      delBtn.onclick = async () => {
        if (!confirm(t("متأكد إنك عايز تحذف المزاد ده نهائياً؟"))) return;
        try {
          await db.deleteAuction(a.id);
          selectedAuctionIds.delete(a.id);
          showToast(t("تم حذف المزاد"));
          renderDash();
        } catch (e) {
          showToast(t(e.message), false);
        }
      };
      actions.appendChild(delBtn);

      tb.appendChild(tr);
    });
  }
  syncAuctionBulkBar(auctions);
  renderPager($("#a-pager"), info, (next) => { aPage = next; renderAuctionsTable(); });
}

const { refreshAuth, say } = bindOwnerAuth(db, renderDash);

// رفع الصورة من الجهاز أو السحب والإفلات أو الرابط
$("#p-img-file").addEventListener("change", (e) => {
  handleImageFile(e.target.files && e.target.files[0]);
});
const uploadBox = $("#upload-box");
uploadBox.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadBox.classList.add("drag");
});
uploadBox.addEventListener("dragleave", () => uploadBox.classList.remove("drag"));
uploadBox.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadBox.classList.remove("drag");
  const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  handleImageFile(file);
});
$("#p-img").addEventListener("input", (e) => setImagePreview(e.target.value));
document.querySelectorAll("[data-sample]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const src = btn.getAttribute("data-sample");
    $("#p-img").value = src;
    setImagePreview(src);
  });
});
$("#clear-img-btn").addEventListener("click", () => {
  $("#p-img").value = "";
  $("#p-img-file").value = "";
  setImagePreview("");
});

$("#cancel-edit-btn").addEventListener("click", () => {
  resetProductForm();
  say("#product-status", "", true);
});

$("#add-product-btn").addEventListener("click", async () => {
  const imageUrl = $("#p-img").value.trim();
  const p = {
    title: $("#p-title").value.trim(),
    description: $("#p-desc").value.trim(),
    category: $("#p-cat").value.trim() || "عام",
    image_url: imageUrl,
    estimate_min: Number($("#p-est-min").value) || null,
    estimate_max: Number($("#p-est-max").value) || null,
    reserve_price: Number($("#p-reserve").value) || null,
  };
  if (!p.title || !p.image_url) { say("#product-status", t("الاسم والصورة مطلوبين")); return; }
  if (isLocalFilePath(p.image_url)) {
    say("#product-status", t("المتصفح يمنع مسار ملف محلي من جهازك؛ ارفع الصورة بالضغط على مربع الرفع فوق"));
    return;
  }
  try {
    if (editingProductId) {
      await db.updateProduct(editingProductId, p);
      say("#product-status", t("تم تحديث بيانات المنتج"), true);
      showToast(t("تم تحديث بيانات المنتج"));
    } else {
      const newId = await db.addProduct(p);
      say("#product-status", t("المنتج اتحفظ — تقدر تفتحله مزاد دلوقتي من تحت"), true);
      showToast(t("المنتج اتحفظ"));
      resetProductForm();
      await renderDash();
      $("#a-product").value = newId;
      return;
    }
    resetProductForm();
    await renderDash();
  } catch (e) { say("#product-status", t(e.message)); }
});

$("#open-auction-btn").addEventListener("click", async () => {
  const rawStart = $("#a-start").value.trim();
  const startPrice = Number(rawStart);
  const hours = Number($("#a-hours").value) || 24;
  const startsVal = $("#a-starts-at").value;
  const startMs = startsVal ? new Date(startsVal).getTime() : Date.now();
  if (Number.isNaN(startMs)) { say("#auction-status", t("تاريخ البدء غير صحيح")); return; }
  const a = {
    product_id: $("#a-product").value,
    start_price: startPrice,
    min_increment: Number($("#a-inc").value) || 50,
    starts_at: new Date(startMs).toISOString(),
    ends_at: new Date(startMs + hours * 3600e3).toISOString(),
    status: "open",
  };
  if (!a.product_id || rawStart === "" || Number.isNaN(startPrice) || startPrice < 0) {
    say("#auction-status", t("اختار المنتج واكتب سعر الافتتاح"));
    return;
  }
  try {
    await db.createAuction(a);
    say("#auction-status", t("المزاد اتفتح"), true);
    showToast(t("المزاد اتفتح"));
    $("#a-start").value = "";
    $("#a-starts-at").value = "";
    renderDash();
  } catch (e) { say("#auction-status", t(e.message)); }
});

$("#close-auction-modal-btn").addEventListener("click", closeAuctionModal);
$("#auction-modal").addEventListener("click", (e) => {
  if (e.target === $("#auction-modal")) closeAuctionModal();
});
$("#save-auction-edit-btn").addEventListener("click", async () => {
  if (!editingAuctionId) return;
  const endsVal = $("#edit-a-ends").value;
  const endsMs = endsVal ? new Date(endsVal).getTime() : NaN;
  const inc = Number($("#edit-a-inc").value);
  const startPrice = Number($("#edit-a-start").value);
  if (Number.isNaN(endsMs) || !(inc > 0) || Number.isNaN(startPrice) || startPrice < 0) {
    say("#edit-auction-status", t("تأكد من صحة القيم المدخلة"));
    return;
  }
  const patch = {
    min_increment: inc,
    ends_at: new Date(endsMs).toISOString(),
    status: $("#edit-a-status").value,
  };
  if (!$("#edit-a-start").disabled) patch.start_price = startPrice;
  try {
    await db.updateAuction(editingAuctionId, patch);
    closeAuctionModal();
    showToast(t("تم تحديث بيانات المزاد"));
    renderDash();
  } catch (e) {
    say("#edit-auction-status", t(e.message));
  }
});

// البحث والفلترة والترتيب والصفحات والتحديد المتعدد
$("#p-search")?.addEventListener("input", () => { pPage = 1; renderProductsTable(); });
$("#p-filter-cat")?.addEventListener("change", () => { pPage = 1; renderProductsTable(); });
$("#p-sort")?.addEventListener("change", () => { pPage = 1; renderProductsTable(); });
$("#p-pagesize")?.addEventListener("change", () => { pPage = 1; renderProductsTable(); });

$("#a-search")?.addEventListener("input", () => { aPage = 1; renderAuctionsTable(); });
$("#a-filter-status")?.addEventListener("change", () => { aPage = 1; renderAuctionsTable(); });
$("#a-sort")?.addEventListener("change", () => { aPage = 1; renderAuctionsTable(); });
$("#a-pagesize")?.addEventListener("change", () => { aPage = 1; renderAuctionsTable(); });

$("#p-select-all")?.addEventListener("change", (e) => {
  const info = paginateList(getFilteredProducts(), pPage, $("#p-pagesize")?.value || "25");
  info.items.forEach((p) => { if (e.target.checked) selectedProductIds.add(p.id); else selectedProductIds.delete(p.id); });
  renderProductsTable();
});
$("#a-select-all")?.addEventListener("change", (e) => {
  const info = paginateList(getFilteredAuctions(), aPage, $("#a-pagesize")?.value || "25");
  info.items.forEach((a) => { if (e.target.checked) selectedAuctionIds.add(a.id); else selectedAuctionIds.delete(a.id); });
  renderAuctionsTable();
});

const exportProductsListXlsx = async (list) => {
  const rows = list.map((p) => ({
    "اسم المنتج": p.title, "التصنيف": p.category || "", "الوصف": p.description || "",
    "تقدير من": p.estimate_min || "", "تقدير إلى": p.estimate_max || "", "رابط الصورة": p.image_url || "",
  }));
  await exportToExcel("mazadna-products.xlsx", "Products", rows);
  showToast(t("تم تصدير ملف Excel"));
};
const exportProductsListPdf = (list) => {
  const rows = list.map((p) => [
    p.title, p.category || "-",
    p.estimate_min && p.estimate_max ? `${fmtMoney(p.estimate_min)} - ${fmtMoney(p.estimate_max)}` : "-",
    (p.description || "").slice(0, 60),
  ]);
  exportToPDF("تقرير المنتجات", ["المنتج", "التصنيف", "التقدير", "الوصف"], rows);
};
const exportAuctionsListXlsx = async (list) => {
  const rows = list.map((a) => ({
    "المنتج": (a.product && a.product.title) || "-",
    "السعر الحالي": a.current_price != null ? a.current_price : a.start_price,
    "عدد المزايدات": a.bid_count || 0, "الحالة": auctionState(a),
    "بداية المزاد": a.starts_at, "نهاية المزاد": a.ends_at,
  }));
  await exportToExcel("mazadna-auctions.xlsx", "Auctions", rows);
  showToast(t("تم تصدير ملف Excel"));
};
const exportAuctionsListPdf = (list) => {
  const rows = list.map((a) => [
    (a.product && a.product.title) || "-",
    fmtMoney(a.current_price != null ? a.current_price : a.start_price),
    num(a.bid_count || 0), auctionState(a),
  ]);
  exportToPDF("تقرير المزادات", ["المنتج", "السعر", "المزايدات", "الحالة"], rows);
};

$("#p-bulk-xlsx")?.addEventListener("click", () => exportProductsListXlsx(cachedProducts.filter((p) => selectedProductIds.has(p.id))).catch((e) => showToast(e.message, false)));
$("#p-bulk-pdf")?.addEventListener("click", () => { try { exportProductsListPdf(cachedProducts.filter((p) => selectedProductIds.has(p.id))); } catch (e) { showToast(e.message, false); } });
$("#p-bulk-clear")?.addEventListener("click", () => { selectedProductIds.clear(); renderProductsTable(); });
$("#p-bulk-del")?.addEventListener("click", async () => {
  const ids = [...selectedProductIds];
  if (!ids.length || !confirm(`متأكد إنك عايز تحذف ${ids.length} منتج محدد؟`)) return;
  try {
    for (const id of ids) { await db.deleteProduct(id); selectedProductIds.delete(id); }
    showToast(`تم حذف ${ids.length} منتج`);
    renderDash();
  } catch (e) { showToast(t(e.message), false); }
});

$("#a-bulk-xlsx")?.addEventListener("click", () => exportAuctionsListXlsx(cachedAuctions.filter((a) => selectedAuctionIds.has(a.id))).catch((e) => showToast(e.message, false)));
$("#a-bulk-pdf")?.addEventListener("click", () => { try { exportAuctionsListPdf(cachedAuctions.filter((a) => selectedAuctionIds.has(a.id))); } catch (e) { showToast(e.message, false); } });
$("#a-bulk-clear")?.addEventListener("click", () => { selectedAuctionIds.clear(); renderAuctionsTable(); });
$("#a-bulk-del")?.addEventListener("click", async () => {
  const ids = [...selectedAuctionIds];
  if (!ids.length || !confirm(`متأكد إنك عايز تحذف ${ids.length} مزاد محدد نهائياً؟`)) return;
  try {
    for (const id of ids) { await db.deleteAuction(id); selectedAuctionIds.delete(id); }
    showToast(`تم حذف ${ids.length} مزاد`);
    renderDash();
  } catch (e) { showToast(t(e.message), false); }
});

$("#p-template-xlsx")?.addEventListener("click", async () => {
  try { await downloadProductsTemplate(); showToast(t("تم تحميل قالب Excel")); }
  catch (e) { showToast(e.message, false); }
});

$("#p-import-xlsx")?.addEventListener("change", async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    showToast(t("جاري قراءة شيت Excel..."));
    const items = await parseProductsExcel(file);
    let ok = 0;
    for (const item of items) {
      await db.addProduct(item);
      ok++;
    }
    showToast(t("تم استيراد المنتجات بنجاح") + " (" + ok + ")");
    await renderDash();
  } catch (err) {
    showToast(err.message, false);
  } finally {
    e.target.value = "";
  }
});

$("#p-export-xlsx")?.addEventListener("click", async () => {
  try {
    const rows = getFilteredProducts().map((p) => ({
      "اسم المنتج": p.title,
      "التصنيف": p.category || "",
      "الوصف": p.description || "",
      "تقدير من": p.estimate_min || "",
      "تقدير إلى": p.estimate_max || "",
      "رابط الصورة": p.image_url || "",
    }));
    await exportToExcel("mazadna-products.xlsx", "Products", rows);
    showToast(t("تم تصدير ملف Excel"));
  } catch (e) { showToast(e.message, false); }
});

$("#p-export-pdf")?.addEventListener("click", () => {
  try {
    const rows = getFilteredProducts().map((p) => [
      p.title,
      p.category || "-",
      p.estimate_min && p.estimate_max ? `${fmtMoney(p.estimate_min)} - ${fmtMoney(p.estimate_max)}` : "-",
      (p.description || "").slice(0, 60),
    ]);
    exportToPDF("تقرير المنتجات", ["المنتج", "التصنيف", "التقدير", "الوصف"], rows);
  } catch (e) { showToast(e.message, false); }
});

$("#a-export-xlsx")?.addEventListener("click", async () => {
  try {
    const rows = getFilteredAuctions().map((a) => ({
      "المنتج": (a.product && a.product.title) || "-",
      "السعر الحالي": a.current_price != null ? a.current_price : a.start_price,
      "عدد المزايدات": a.bid_count || 0,
      "الحالة": auctionState(a),
      "بداية المزاد": a.starts_at,
      "نهاية المزاد": a.ends_at,
    }));
    await exportToExcel("mazadna-auctions.xlsx", "Auctions", rows);
    showToast(t("تم تصدير ملف Excel"));
  } catch (e) { showToast(e.message, false); }
});

$("#a-export-pdf")?.addEventListener("click", () => {
  try {
    const rows = getFilteredAuctions().map((a) => [
      (a.product && a.product.title) || "-",
      fmtMoney(a.current_price != null ? a.current_price : a.start_price),
      num(a.bid_count || 0),
      auctionState(a),
    ]);
    exportToPDF("تقرير المزادات", ["المنتج", "السعر", "المزايدات", "الحالة"], rows);
  } catch (e) { showToast(e.message, false); }
});

window.addEventListener("langchange", () => {
  if (!$("#dash").classList.contains("hidden")) renderDash();
});

refreshAuth();
