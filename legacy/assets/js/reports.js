// مزادنا - أدوات التقارير (Excel / PDF) واستيراد المنتجات والتحقق من شرائح شبكات الموبايل
const XLSX_CDN = "https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs";

let xlsxPromise = null;
async function loadXLSX() {
  if (!xlsxPromise) xlsxPromise = import(XLSX_CDN);
  return xlsxPromise;
}

/** قواعد التحقق من أرقام شرائح الموبايل الحقيقية حسب الدولة (منع الأرضي والوهمي) */
export const COUNTRY_RULES = [
  {
    code: "+20",
    name: "مصر (+20)",
    regex: /^(?:0)?(10|11|12|15)\d{8}$/,
    hint: "010 / 011 / 012 / 015 (11 رقم)",
    detectCarrier(local) {
      const p = local.replace(/^0/, "").slice(0, 2);
      return { "10": "Vodafone EG", "11": "e& (Etisalat) EG", "12": "Orange EG", "15": "WE Egypt" }[p] || "Mobile SIM (EG)";
    },
  },
  { code: "+966", name: "السعودية (+966)", regex: /^(?:0)?5\d{8}$/, hint: "05XXXXXXXX (9 أرقام بعد +966)", detectCarrier: () => "Mobile SIM (SA)" },
  { code: "+971", name: "الإمارات (+971)", regex: /^(?:0)?5\d{8}$/, hint: "05XXXXXXXX (9 أرقام بعد +971)", detectCarrier: () => "Mobile SIM (AE)" },
  { code: "+965", name: "الكويت (+965)", regex: /^[569]\d{7}$/, hint: "5 / 6 / 9 (8 أرقام)", detectCarrier: () => "Mobile SIM (KW)" },
  { code: "+974", name: "قطر (+974)", regex: /^[3567]\d{7}$/, hint: "3 / 5 / 6 / 7 (8 أرقام)", detectCarrier: () => "Mobile SIM (QA)" },
  { code: "+962", name: "الأردن (+962)", regex: /^(?:0)?7[789]\d{7}$/, hint: "077 / 078 / 079", detectCarrier: () => "Mobile SIM (JO)" },
  { code: "+973", name: "البحرين (+973)", regex: /^3\d{7}$/, hint: "3XXXXXXX (8 أرقام)", detectCarrier: () => "Mobile SIM (BH)" },
  { code: "+968", name: "عُمان (+968)", regex: /^[79]\d{7}$/, hint: "7 / 9 (8 أرقام)", detectCarrier: () => "Mobile SIM (OM)" },
];

/** حظر نطاقات البريد المؤقت (Temp Mail) والتحقق من صيغة البريد */
const DISPOSABLE_DOMAINS = new Set([
  "tempmail.com", "temp-mail.org", "temp-mail.io", "10minutemail.com", "10minutemail.net",
  "guerrillamail.com", "guerrillamail.info", "guerrillamail.net", "sharklasers.com",
  "mailinator.com", "yopmail.com", "yopmail.fr", "yopmail.net", "throwawaymail.com",
  "trashmail.com", "dispostable.com", "getnada.com", "nada.email", "mohmal.com",
  "maildrop.cc", "fakemail.net", "emailondeck.com", "mintemail.com", "burnermail.io",
  "mailnesia.com", "mytemp.email", "tempr.email", "dropmail.me", "moakt.com",
  "incognitomail.org", "spamgourmet.com", "mailcatch.com", "tempinbox.com",
  "fakemailgenerator.com", "crazymailing.com", "tmail.ws", "tmpmail.org", "tmpmail.net",
]);

export function validateRealEmail(rawEmail) {
  const email = String(rawEmail || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new Error("يرجى إدخال بريد إلكتروني صحيح");
  }
  const domain = email.split("@")[1];
  if (DISPOSABLE_DOMAINS.has(domain) || /(^|\.)(tempmail|temp-mail|10minutemail|guerrillamail|mailinator|yopmail|mohmal|trashmail)/i.test(domain)) {
    throw new Error("يرجى استخدام بريد إلكتروني شخصي صحيح");
  }
  return email;
}

export function validateCarrierPhone(countryCode, rawPhone) {
  const rule = COUNTRY_RULES.find((r) => r.code === countryCode);
  if (!rule) throw new Error("يرجى اختيار الدولة");
  const digits = String(rawPhone || "").replace(/[\s\-()]/g, "");
  if (!/^\d+$/.test(digits) || !rule.regex.test(digits)) {
    throw new Error("يرجى إدخال رقم موبايل صحيح");
  }
  const normalizedLocal = digits.replace(/^0/, "");
  const e164 = rule.code + normalizedLocal;
  return {
    country_code: rule.code,
    phone: e164,
    carrier_type: "mobile",
    carrier_name: rule.detectCarrier(normalizedLocal),
  };
}

/** تصدير مصفوفة كائنات إلى ملف Excel حقيقي (.xlsx) */
export async function exportToExcel(filename, sheetName, rows) {
  const XLSX = await loadXLSX();
  const safeRows = rows && rows.length ? rows : [{ "ملاحظة": "لا توجد بيانات" }];
  const ws = XLSX.utils.json_to_sheet(safeRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, (sheetName || "Report").slice(0, 31));
  const outName = filename.endsWith(".xlsx") ? filename : filename + ".xlsx";
  XLSX.writeFile(wb, outName);
}

/** تصدير تقرير PDF احترافي (يدعم العربية وRTL بالكامل عبر طباعة المتصفح إلى PDF) */
export function exportToPDF(title, headers, rows, subtitle = "") {
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const now = new Date().toLocaleString("ar-EG");
  const headHtml = headers.map((h) => `<th>${esc(h)}</th>`).join("");
  const bodyHtml = rows.length
    ? rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")
    : `<tr><td colspan="${headers.length}" style="text-align:center;color:#666">لا توجد بيانات</td></tr>`;

  const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8" />
  <title>${esc(title)} - مزادنا</title>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&display=swap" rel="stylesheet" />
  <style>
    body { font-family: "IBM Plex Sans Arabic", system-ui, sans-serif; color: #111; margin: 28px; direction: rtl; }
    .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #128a6f; padding-bottom: 12px; margin-bottom: 18px; }
    .brand { font-size: 22px; font-weight: 700; color: #128a6f; }
    .meta { font-size: 12px; color: #555; text-align: left; }
    h1 { font-size: 18px; margin: 0 0 6px; }
    .sub { font-size: 13px; color: #444; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid #d5d5d5; padding: 8px 10px; text-align: right; }
    th { background: #eef7f4; color: #0e5a49; font-weight: 700; }
    tr:nth-child(even) td { background: #fafafa; }
    @media print { body { margin: 12mm; } }
  </style></head><body>
  <div class="top">
    <div><div class="brand">مزادنا</div><h1>${esc(title)}</h1></div>
    <div class="meta">تاريخ التقرير: ${esc(now)}<br/>عدد السجلات: ${rows.length}</div>
  </div>
  ${subtitle ? `<div class="sub">${esc(subtitle)}</div>` : ""}
  <table><thead><tr>${headHtml}</tr></thead><tbody>${bodyHtml}</tbody></table>
  <script>window.onload = () => { setTimeout(() => window.print(), 350); };</script>
  </body></html>`;

  const w = window.open("", "_blank");
  if (!w) throw new Error("المتصفح منع فتح نافذة التقرير (اسمح بالـ Popups)");
  w.document.open();
  w.document.write(html);
  w.document.close();
}

/** تحميل قالب Excel جاهز لرفع المنتجات دفعة واحدة (كود يبدأ من 10001 + Reserve + 6 صور من Google Drive) */
export async function downloadProductsTemplate() {
  const sample = [
    {
      product_code: 10001,
      title: "ساعة يد كلاسيك فضي",
      category: "ساعات",
      description: "ساعة أصلية بحالة ممتازة مع العلبة",
      estimate_min: 2000,
      estimate_max: 4000,
      reserve_price: 2500,
      image_1: "https://drive.google.com/file/d/PUT_FILE_ID_1/view?usp=sharing",
      image_2: "https://drive.google.com/file/d/PUT_FILE_ID_2/view?usp=sharing",
      image_3: "",
      image_4: "",
      image_5: "",
      image_6: "",
    },
    {
      product_code: 10002,
      title: "موبايل فلاجشيب 256GB",
      category: "موبايلات",
      description: "جديد بالكرتونة بضمان الوكيل",
      estimate_min: 25000,
      estimate_max: 35000,
      reserve_price: 28000,
      image_1: "assets/img/product-phone.jpg",
      image_2: "",
      image_3: "",
      image_4: "",
      image_5: "",
      image_6: "",
    },
  ];
  await exportToExcel("mazadna-products-template.xlsx", "Products", sample);
}

/** قراءة ملف Excel أو CSV وتحويله لقائمة منتجات جاهزة للحفظ (يدعم كود 10001+ و6 صور Google Drive وReserve) */
export async function parseProductsExcel(file) {
  if (!file) throw new Error("اختار ملف Excel أو CSV");
  const XLSX = await loadXLSX();
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const raw = XLSX.utils.sheet_to_json(sheet, { defval: "" });
  if (!raw.length) throw new Error("الشيت فاضي — مفيش صفوف للاستيراد");

  const pick = (row, keys) => {
    for (const k of keys) {
      if (row[k] !== undefined && String(row[k]).trim() !== "") return String(row[k]).trim();
    }
    return "";
  };

  const toDriveDirect = (u) => {
    const s = String(u || "").trim();
    if (!s) return "";
    const m1 = s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (m1) return `https://drive.google.com/thumbnail?id=${m1[1]}&sz=w1200`;
    const m2 = s.match(/drive\.google\.com\/(?:open|uc|thumbnail)\?[^#]*\bid=([a-zA-Z0-9_-]+)/);
    if (m2) return `https://drive.google.com/thumbnail?id=${m2[1]}&sz=w1200`;
    return s;
  };

  const products = [];
  let autoCode = 10001;
  for (const row of raw) {
    const title = pick(row, ["title", "اسم المنتج", "المنتج", "Title", "Name"]);
    if (!title) continue;
    const codeRaw = pick(row, ["product_code", "كود المنتج", "الكود", "Code", "SKU"]);
    const product_code = codeRaw ? Number(codeRaw) || autoCode++ : autoCode++;
    if (product_code >= autoCode) autoCode = product_code + 1;

    const category = pick(row, ["category", "التصنيف", "Category"]) || "عام";
    const description = pick(row, ["description", "الوصف", "Description"]) || "";

    const imgs = [
      pick(row, ["image_1", "image_url", "صورة 1", "رابط الصورة", "الصورة", "Image 1", "Image"]),
      pick(row, ["image_2", "صورة 2", "Image 2"]),
      pick(row, ["image_3", "صورة 3", "Image 3"]),
      pick(row, ["image_4", "صورة 4", "Image 4"]),
      pick(row, ["image_5", "صورة 5", "Image 5"]),
      pick(row, ["image_6", "صورة 6", "Image 6"]),
    ].map(toDriveDirect).filter(Boolean);

    const image_url = imgs[0] || "assets/img/logo.jpg";
    const estMinRaw = pick(row, ["estimate_min", "تقدير من", "الحد الأدنى", "Estimate Min"]);
    const estMaxRaw = pick(row, ["estimate_max", "تقدير إلى", "الحد الأقصى", "Estimate Max"]);
    const resRaw = pick(row, ["reserve_price", "السعر الاحتياطي", "الريسيرف", "Reserve", "Reserve Price"]);

    products.push({
      product_code,
      title,
      category,
      description,
      image_url,
      images: imgs,
      estimate_min: estMinRaw ? Number(estMinRaw) || null : null,
      estimate_max: estMaxRaw ? Number(estMaxRaw) || null : null,
      reserve_price: resRaw ? Number(resRaw) || null : null,
    });
  }
  if (!products.length) throw new Error("لم يتم العثور على عمود (title أو اسم المنتج) في الشيت");
  return products;
}
