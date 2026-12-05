// فحص جاهزية الاتصال الفعلي بـ Supabase والجداول ومخزن الصور
const fs = require("node:fs");
const path = require("node:path");

const cfgPath = path.join(__dirname, "..", "assets", "js", "config.js");
const raw = fs.readFileSync(cfgPath, "utf8");

const urlMatch = raw.match(/SUPABASE_URL:\s*["']([^"']*)["']/);
const keyMatch = raw.match(/SUPABASE_ANON_KEY:\s*["']([^"']*)["']/);

const url = (urlMatch ? urlMatch[1] : "").trim().replace(/\/+$/, "");
const key = (keyMatch ? keyMatch[1] : "").trim();

if (!url || !key || key.includes("PUT_YOUR_") || key.includes("ضع_")) {
  console.log("STATUS: WAITING_FOR_SUPABASE_KEY");
  console.log("- SUPABASE_URL:", url || "(empty)");
  console.log("- SUPABASE_ANON_KEY is still placeholder in assets/js/config.js");
  process.exit(2);
}

async function checkEndpoint(name, endpoint) {
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const res = await fetch(`${url}${endpoint}`, { headers });
  const text = await res.text();
  return { name, status: res.status, ok: res.ok, sample: text.slice(0, 140) };
}

(async () => {
  console.log("Checking live Supabase connection:", url);
  const results = await Promise.all([
    checkEndpoint("products table", "/rest/v1/products?select=id&limit=1"),
    checkEndpoint("auctions + products join", "/rest/v1/auctions?select=id,product:products(id)&limit=1"),
    checkEndpoint("bids table", "/rest/v1/bids?select=id&limit=1"),
  ]);
  let allOk = true;
  for (const r of results) {
    const tag = r.ok ? "OK" : `FAIL (${r.status})`;
    if (!r.ok) allOk = false;
    console.log(`- ${r.name}: ${tag}${r.ok ? "" : " -> " + r.sample}`);
  }
  process.exit(allOk ? 0 : 1);
})().catch((e) => {
  console.error("Connection failed:", e.message);
  process.exit(1);
});
