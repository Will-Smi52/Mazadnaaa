import { getDB } from "./db.js";
import { bindOwnerAuth, esc, showToast, paginateList, renderPager } from "./ui.js";
import { exportToExcel, exportToPDF, COUNTRY_RULES, validateCarrierPhone, validateRealEmail } from "./reports.js";
import { t, num, dateStr } from "./i18n.js";

const db = await getDB();
const $ = (s) => document.querySelector(s);

let allUsers = [];
const selectedUserIds = new Set();
let uPage = 1;

function getFilteredUsers() {
  const q = ($("#u-search").value || "").trim().toLowerCase();
  const filter = $("#u-filter").value;
  const sort = $("#u-sort").value;

  let list = allUsers.filter((u) => {
    if (filter === "verified" && !u.phone_verified) return false;
    if (filter === "unverified" && u.phone_verified) return false;
    if (filter === "blocked" && !u.is_blocked) return false;
    if (filter === "no_phone" && u.phone) return false;
    if (!q) return true;
    const hay = `${u.display_name || ""} ${u.email || ""} ${u.phone || ""} ${u.carrier_name || ""}`.toLowerCase();
    return hay.includes(q);
  });

  if (sort === "oldest") list.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  else if (sort === "name") list.sort((a, b) => (a.display_name || "").localeCompare(b.display_name || ""));
  else list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return list;
}

function syncUserBulkBar(visible) {
  const bar = $("#u-bulk-bar");
  if (!bar) return;
  bar.classList.toggle("hidden", selectedUserIds.size === 0);
  $("#u-bulk-count").textContent = "تم تحديد " + num(selectedUserIds.size) + " مستخدم";
  const allChk = $("#u-select-all");
  if (allChk) allChk.checked = visible.length > 0 && visible.every((u) => selectedUserIds.has(u.id));
}

function renderTable() {
  const filtered = getFilteredUsers();
  const info = paginateList(filtered, uPage, $("#u-pagesize")?.value || "25");
  uPage = info.page;
  const list = info.items;

  const tb = $("#users-table");
  tb.innerHTML = "";
  if (!list.length) {
    tb.innerHTML = '<tr><td colspan="7" style="color:var(--muted)">' + esc(t("لا توجد حسابات مطابقة")) + "</td></tr>";
    syncUserBulkBar([]);
    renderPager($("#u-pager"), info, (n) => { uPage = n; renderTable(); });
    return;
  }

  list.forEach((u) => {
    const tr = document.createElement("tr");
    const verBadge = u.phone_verified
      ? '<span class="pill live">' + esc(t("موثّق")) + "</span>"
      : '<span class="pill">' + esc(t("غير موثّق")) + "</span>";
    const statusBadge = u.is_blocked
      ? '<span class="pill closed">' + esc(t("محظور")) + "</span>"
      : (u.is_admin ? '<span class="pill live">Super Admin</span>' : '<span class="pill">' + esc(t("نشط")) + "</span>");

    tr.innerHTML =
      '<td><input type="checkbox" class="chk u-row-chk"' + (selectedUserIds.has(u.id) ? " checked" : "") + " /></td>" +
      "<td><strong>" + esc(u.display_name || "-") + '</strong><div class="muted-sub" dir="ltr">' + esc(u.email || "-") + "</div></td>" +
      '<td><div dir="ltr">' + esc(u.phone || "-") + '</div><div class="muted-sub">' + esc(u.carrier_name || (u.carrier_type || "-")) + "</div></td>" +
      "<td>" + verBadge + "</td>" +
      "<td>" + statusBadge + "</td>" +
      "<td>" + esc(u.created_at ? dateStr(u.created_at) : "-") + "</td>" +
      '<td><div class="tbl-actions"></div></td>';

    tr.querySelector(".u-row-chk").addEventListener("change", (e) => {
      if (e.target.checked) selectedUserIds.add(u.id);
      else selectedUserIds.delete(u.id);
      syncUserBulkBar(list);
    });

    const actions = tr.querySelector(".tbl-actions");

    const verBtn = document.createElement("button");
    verBtn.type = "button";
    verBtn.className = "btn sm ghost";
    verBtn.textContent = u.phone_verified ? t("إلغاء التوثيق") : t("توثيق");
    verBtn.onclick = async () => {
      try {
        await db.updateUserFlags(u.id, { phone_verified: !u.phone_verified });
        showToast(t("تم تحديث حالة المستخدم"));
        loadUsers();
      } catch (e) { showToast(t(e.message), false); }
    };
    actions.appendChild(verBtn);

    if (!u.is_admin) {
      const blkBtn = document.createElement("button");
      blkBtn.type = "button";
      blkBtn.className = "btn sm " + (u.is_blocked ? "ghost" : "danger");
      blkBtn.textContent = u.is_blocked ? t("فك الحظر") : t("حظر");
      blkBtn.onclick = async () => {
        if (!u.is_blocked && !confirm(t("متأكد إنك عايز تحظر الحساب ده من المزايدة؟"))) return;
        try {
          await db.updateUserFlags(u.id, { is_blocked: !u.is_blocked });
          showToast(t("تم تحديث حالة المستخدم"));
          loadUsers();
        } catch (e) { showToast(t(e.message), false); }
      };
      actions.appendChild(blkBtn);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn sm danger";
      delBtn.textContent = t("حذف");
      delBtn.onclick = async () => {
        if (!confirm("متأكد إنك عايز تحذف حساب العميل ده نهائياً؟")) return;
        try {
          await db.deleteUser(u.id);
          selectedUserIds.delete(u.id);
          showToast("تم حذف العميل");
          loadUsers();
        } catch (e) { showToast(e.message, false); }
      };
      actions.appendChild(delBtn);
    }

    tb.appendChild(tr);
  });
  syncUserBulkBar(list);
  renderPager($("#u-pager"), info, (n) => { uPage = n; renderTable(); });
}

async function loadUsers() {
  try {
    allUsers = await db.listUsers();
  } catch (e) {
    $("#users-table").innerHTML = '<tr><td colspan="6" style="color:var(--danger)">' + esc(e.message) + "</td></tr>";
    return;
  }
  const verified = allUsers.filter((u) => u.phone_verified).length;
  const blocked = allUsers.filter((u) => u.is_blocked).length;
  const withPhone = allUsers.filter((u) => !!u.phone).length;
  $("#u-stats").innerHTML =
    '<div class="stat"><div class="num">' + esc(num(allUsers.length)) + '</div><div class="lbl">' + esc(t("إجمالي المستخدمين")) + "</div></div>" +
    '<div class="stat"><div class="num">' + esc(num(withPhone)) + '</div><div class="lbl">' + esc(t("مسجلين بموبايل")) + "</div></div>" +
    '<div class="stat"><div class="num">' + esc(num(verified)) + '</div><div class="lbl">' + esc(t("موثّق")) + "</div></div>" +
    '<div class="stat"><div class="num">' + esc(num(blocked)) + '</div><div class="lbl">' + esc(t("محظور")) + "</div></div>";

  renderTable();
}

$("#u-search").addEventListener("input", () => { uPage = 1; renderTable(); });
$("#u-filter").addEventListener("change", () => { uPage = 1; renderTable(); });
$("#u-sort").addEventListener("change", () => { uPage = 1; renderTable(); });
$("#u-pagesize")?.addEventListener("change", () => { uPage = 1; renderTable(); });

$("#u-select-all")?.addEventListener("change", (e) => {
  const info = paginateList(getFilteredUsers(), uPage, $("#u-pagesize")?.value || "25");
  info.items.forEach((u) => { if (e.target.checked) selectedUserIds.add(u.id); else selectedUserIds.delete(u.id); });
  renderTable();
});

const exportUsersXlsx = async (list) => {
  const rows = list.map((u) => ({
    "الاسم": u.display_name || "", "الإيميل": u.email || "", "الموبايل": u.phone || "",
    "الشبكة": u.carrier_name || "", "توثيق الموبايل": u.phone_verified ? "موثّق" : "غير موثّق",
    "الحالة": u.is_blocked ? "محظور" : "نشط", "تاريخ التسجيل": u.created_at ? dateStr(u.created_at) : "",
  }));
  await exportToExcel("mazadna-users.xlsx", "Users", rows);
  showToast(t("تم تصدير ملف Excel"));
};
const exportUsersPdf = (list) => {
  const rows = list.map((u) => [
    u.display_name || "-", u.email || "-", u.phone || "-", u.carrier_name || "-",
    u.phone_verified ? "موثّق" : "غير موثّق", u.is_blocked ? "محظور" : "نشط",
  ]);
  exportToPDF("تقرير المستخدمين وتوثيق الموبايل", ["الاسم", "الإيميل", "الموبايل", "الشبكة", "التوثيق", "الحالة"], rows);
};

$("#u-export-xlsx").addEventListener("click", () => exportUsersXlsx(getFilteredUsers()).catch((e) => showToast(e.message, false)));
$("#u-export-pdf").addEventListener("click", () => { try { exportUsersPdf(getFilteredUsers()); } catch (e) { showToast(e.message, false); } });
$("#u-bulk-xlsx")?.addEventListener("click", () => exportUsersXlsx(allUsers.filter((u) => selectedUserIds.has(u.id))).catch((e) => showToast(e.message, false)));
$("#u-bulk-pdf")?.addEventListener("click", () => { try { exportUsersPdf(allUsers.filter((u) => selectedUserIds.has(u.id))); } catch (e) { showToast(e.message, false); } });
$("#u-bulk-clear")?.addEventListener("click", () => { selectedUserIds.clear(); renderTable(); });
$("#u-bulk-verify")?.addEventListener("click", async () => {
  const ids = [...selectedUserIds];
  if (!ids.length) return;
  try {
    for (const id of ids) await db.updateUserFlags(id, { phone_verified: true });
    showToast(`تم توثيق ${ids.length} حساب`);
    loadUsers();
  } catch (e) { showToast(t(e.message), false); }
});
$("#u-bulk-block")?.addEventListener("click", async () => {
  const targets = allUsers.filter((u) => selectedUserIds.has(u.id) && !u.is_admin);
  if (!targets.length || !confirm(`متأكد إنك عايز تحظر ${targets.length} حساب محدد؟`)) return;
  try {
    for (const u of targets) await db.updateUserFlags(u.id, { is_blocked: true });
    showToast(`تم حظر ${targets.length} حساب`);
    loadUsers();
  } catch (e) { showToast(t(e.message), false); }
});

const nuCountry = $("#nu-country");
if (nuCountry) {
  COUNTRY_RULES.forEach((c) => {
    const o = document.createElement("option");
    o.value = c.code;
    o.textContent = c.name;
    nuCountry.appendChild(o);
  });
}

$("#u-add-btn")?.addEventListener("click", () => {
  $("#nu-status").textContent = "";
  $("#user-modal").classList.remove("hidden");
});
$("#nu-close-btn")?.addEventListener("click", () => $("#user-modal").classList.add("hidden"));
$("#nu-save-btn")?.addEventListener("click", async () => {
  try {
    const display_name = $("#nu-name").value.trim();
    if (!display_name) throw new Error("يرجى إدخال الاسم الكامل");
    const email = validateRealEmail($("#nu-email").value);
    const rawPhone = $("#nu-phone").value.trim();
    const phoneInfo = rawPhone ? validateCarrierPhone($("#nu-country").value, rawPhone) : {};
    await db.addUser({
      display_name,
      email,
      ...phoneInfo,
      city: $("#nu-city").value.trim(),
      address: $("#nu-address").value.trim(),
      phone_verified: !!rawPhone,
    });
    $("#user-modal").classList.add("hidden");
    ["#nu-name", "#nu-email", "#nu-phone", "#nu-city", "#nu-address"].forEach((s) => ($(s).value = ""));
    showToast("تم إضافة العميل بنجاح");
    loadUsers();
  } catch (e) {
    $("#nu-status").textContent = e.message;
    $("#nu-status").className = "status-line err";
  }
});

$("#u-bulk-del")?.addEventListener("click", async () => {
  const targets = allUsers.filter((u) => selectedUserIds.has(u.id) && !u.is_admin);
  if (!targets.length || !confirm(`متأكد إنك عايز تحذف ${targets.length} عميل محدد نهائياً؟`)) return;
  try {
    for (const u of targets) { await db.deleteUser(u.id); selectedUserIds.delete(u.id); }
    showToast(`تم حذف ${targets.length} عميل`);
    loadUsers();
  } catch (e) { showToast(e.message, false); }
});

const { refreshAuth } = bindOwnerAuth(db, loadUsers);
window.addEventListener("langchange", () => { if (!$("#dash").classList.contains("hidden")) loadUsers(); });
refreshAuth();
