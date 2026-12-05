import { getDB, fmtMoney } from "./db.js";
import { timeAgo, bindOwnerAuth, esc, showToast, paginateList, renderPager } from "./ui.js";
import { exportToExcel, exportToPDF } from "./reports.js";
import { t } from "./i18n.js";

const db = await getDB();
const $ = (s) => document.querySelector(s);
let allLogs = [];
let lPage = 1;

const ACTION_LABELS = {
  sign_in: "تسجيل دخول",
  bid: "مزايدة جديدة",
  product_added: "إضافة منتج",
  product_updated: "تعديل منتج",
  product_deleted: "حذف منتج",
  auction_created: "فتح مزاد",
  auction_updated: "تعديل مزاد",
  auction_deleted: "حذف مزاد",
  auction_closed: "قفل مزاد",
  user_updated: "تحديث مستخدم",
};

function detailsText(row) {
  const d = row.details || {};
  if (row.action === "bid" && d.amount != null) return fmtMoney(d.amount);
  if (d.title) return d.title;
  if (d.email) return d.email;
  if (d.auction_id) return String(d.auction_id).slice(0, 8);
  if (d.user_id) return String(d.user_id).slice(0, 8);
  return "";
}

function getFilteredLogs() {
  const q = ($("#l-search")?.value || "").trim().toLowerCase();
  const act = $("#l-filter-action")?.value || "all";
  const sort = $("#l-sort")?.value || "newest";
  let rows = allLogs.filter((r) => {
    if (act !== "all" && r.action !== act) return false;
    if (!q) return true;
    return `${r.actor || ""} ${r.action || ""} ${detailsText(r)}`.toLowerCase().includes(q);
  });
  if (sort === "oldest") rows = [...rows].reverse();
  return rows;
}

function paintLogs() {
  const filtered = getFilteredLogs();
  const info = paginateList(filtered, lPage, $("#l-pagesize")?.value || "25");
  lPage = info.page;
  const rows = info.items;
  const tb = $("#log-table");
  tb.innerHTML = "";
  if (!rows.length) {
    tb.innerHTML = '<tr><td colspan="4" style="color:var(--muted)">' + esc(t("مفيش نشاط مسجل لسه")) + "</td></tr>";
    renderPager($("#l-pager"), info, (n) => { lPage = n; paintLogs(); });
    return;
  }
  rows.forEach((row) => {
    const tr = document.createElement("tr");
    tr.innerHTML =
      "<td>" + esc(timeAgo(row.created_at)) + "</td>" +
      "<td>" + esc(row.actor || "-") + "</td>" +
      "<td>" + esc(t(ACTION_LABELS[row.action] || row.action)) + "</td>" +
      '<td class="log-details">' + esc(detailsText(row)) + "</td>";
    tb.appendChild(tr);
  });
  renderPager($("#l-pager"), info, (n) => { lPage = n; paintLogs(); });
}

async function renderLogs() {
  const tb = $("#log-table");
  try {
    allLogs = await db.listActivity(500);
  } catch (e) {
    tb.innerHTML = '<tr><td colspan="4" style="color:var(--danger)">' + esc(e.message || t("فشل تحميل السجل")) + "</td></tr>";
    return;
  }
  paintLogs();
}

$("#l-search")?.addEventListener("input", () => { lPage = 1; paintLogs(); });
$("#l-filter-action")?.addEventListener("change", () => { lPage = 1; paintLogs(); });
$("#l-sort")?.addEventListener("change", () => { lPage = 1; paintLogs(); });
$("#l-pagesize")?.addEventListener("change", () => { lPage = 1; paintLogs(); });

$("#l-export-xlsx")?.addEventListener("click", async () => {
  try {
    const rows = getFilteredLogs().map((r) => ({
      "الوقت": r.created_at,
      "الفاعل": r.actor || "-",
      "الحدث": ACTION_LABELS[r.action] || r.action,
      "التفاصيل": detailsText(r),
    }));
    await exportToExcel("mazadna-activity-log.xlsx", "ActivityLog", rows);
    showToast(t("تم تصدير ملف Excel"));
  } catch (e) { showToast(e.message, false); }
});

$("#l-export-pdf")?.addEventListener("click", () => {
  try {
    const rows = getFilteredLogs().map((r) => [
      timeAgo(r.created_at),
      r.actor || "-",
      ACTION_LABELS[r.action] || r.action,
      detailsText(r),
    ]);
    exportToPDF("تقرير سجل النشاط", ["الوقت", "الفاعل", "الحدث", "التفاصيل"], rows);
  } catch (e) { showToast(e.message, false); }
});

const { refreshAuth } = bindOwnerAuth(db, renderLogs);

window.addEventListener("langchange", () => {
  if (!$("#dash").classList.contains("hidden")) renderLogs();
});

refreshAuth();
