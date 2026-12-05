import { getDB, fmtMoney } from "./db.js";
import { timeAgo, bindOwnerAuth, esc, showToast } from "./ui.js";
import { exportToExcel, exportToPDF } from "./reports.js";
import { t, num } from "./i18n.js";

const db = await getDB();
const $ = (s) => document.querySelector(s);
let lastDashData = null;

async function renderDash() {
  const d = await db.dashboardData();
  lastDashData = d;

  $("#stats").innerHTML =
    stat(num(d.users), t("إجمالي المستخدمين")) +
    stat(num(d.auctions), t("إجمالي المزادات")) +
    stat(num(d.live), t("شغال دلوقتي")) +
    stat(num(d.bids), t("إجمالي المزايدات")) +
    stat(fmtMoney(d.salesTotal), t("قيمة المبيعات (مزادات مقفولة)")) +
    stat(num(Math.round(d.avgBids * 10) / 10), t("متوسط المزايدات لكل مزاد"));

  const max = Math.max(1, ...d.bidsPerDay.map((x) => x.count));
  $("#chart").innerHTML = d.bidsPerDay
    .map((x) => '<div class="bar" style="height:' + Math.max(2, Math.round((x.count / max) * 100)) + '%" title="' + esc(x.day + ": " + num(x.count)) + '"></div>')
    .join("");
  $("#chart-labels").innerHTML = d.bidsPerDay
    .map((x, i) => "<span>" + (i % 2 === 0 ? esc(x.day.slice(5)) : "") + "</span>")
    .join("");

  const topTb = $("#top-table");
  topTb.innerHTML = "";
  if (!d.top.length) topTb.innerHTML = '<tr><td colspan="3" style="color:var(--muted)">' + esc(t("مفيش بيانات كفاية لسه")) + "</td></tr>";
  d.top.forEach((a) => {
    const tr = document.createElement("tr");
    tr.innerHTML = "<td>" + esc(a.title) + "</td><td>" + esc(num(a.bids)) + "</td><td>" + esc(fmtMoney(a.price)) + "</td>";
    topTb.appendChild(tr);
  });

  const recTb = $("#recent-table");
  recTb.innerHTML = "";
  if (!d.recentBids.length) recTb.innerHTML = '<tr><td colspan="3" style="color:var(--muted)">' + esc(t("مفيش بيانات كفاية لسه")) + "</td></tr>";
  d.recentBids.forEach((b) => {
    const tr = document.createElement("tr");
    tr.innerHTML = "<td>" + esc(b.bidder_name) + "</td><td>" + esc(fmtMoney(b.amount)) + "</td><td>" + esc(timeAgo(b.created_at)) + "</td>";
    recTb.appendChild(tr);
  });
}

function stat(n, lbl) {
  return '<div class="stat"><div class="num">' + esc(n) + '</div><div class="lbl">' + esc(lbl) + "</div></div>";
}

$("#d-export-xlsx")?.addEventListener("click", async () => {
  if (!lastDashData) return;
  try {
    const d = lastDashData;
    const rows = [
      { "المؤشر": "إجمالي المستخدمين", "القيمة": d.users },
      { "المؤشر": "إجمالي المزادات", "القيمة": d.auctions },
      { "المؤشر": "مزادات شغالة دلوقتي", "القيمة": d.live },
      { "المؤشر": "إجمالي المزايدات", "القيمة": d.bids },
      { "المؤشر": "قيمة المبيعات (مزادات مقفولة)", "القيمة": d.salesTotal },
      { "المؤشر": "متوسط المزايدات لكل مزاد", "القيمة": Math.round(d.avgBids * 10) / 10 },
      ...d.top.map((a) => ({ "المؤشر": "أكثر مزاد: " + a.title, "القيمة": `${a.bids} مزايدة — ${a.price}` })),
    ];
    await exportToExcel("mazadna-dashboard-report.xlsx", "Dashboard", rows);
    showToast(t("تم تصدير ملف Excel"));
  } catch (e) { showToast(e.message, false); }
});

$("#d-export-pdf")?.addEventListener("click", () => {
  if (!lastDashData) return;
  try {
    const d = lastDashData;
    const sub = `المستخدمين: ${num(d.users)} | المزادات: ${num(d.auctions)} | الشغالة: ${num(d.live)} | المزايدات: ${num(d.bids)} | المبيعات: ${fmtMoney(d.salesTotal)}`;
    const rows = d.top.map((a) => [a.title, num(a.bids), fmtMoney(a.price)]);
    exportToPDF("تقرير لوحة المؤشرات والمبيعات", ["المنتج", "عدد المزايدات", "السعر"], rows, sub);
  } catch (e) { showToast(e.message, false); }
});

const { refreshAuth } = bindOwnerAuth(db, renderDash);

window.addEventListener("langchange", () => {
  if (!$("#dash").classList.contains("hidden")) renderDash();
});

refreshAuth();
