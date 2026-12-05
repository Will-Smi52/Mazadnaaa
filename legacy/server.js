// خادم محلي بسيط لتشغيل مزادنا على localhost بدون أي حزم خارجية
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = __dirname;
const BASE_PORT = Number(process.env.PORT) || 3000;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".apk": "application/vnd.android.package-archive",
};

function detectMode() {
  try {
    const cfg = fs.readFileSync(path.join(ROOT, "assets", "js", "config.js"), "utf8");
    const isPlaceholder = cfg.includes("PUT_YOUR_") || /SUPABASE_ANON_KEY:\s*["']\s*["']/.test(cfg);
    return isPlaceholder ? "Demo Mode (localStorage)" : "Live Mode (Supabase)";
  } catch (_) {
    return "Unknown";
  }
}

function resolveSafePath(urlPath) {
  const clean = decodeURIComponent(urlPath.split("?")[0]);
  const rel = clean === "/" ? "index.html" : clean.replace(/^\/+/, "");
  const full = path.resolve(ROOT, rel);
  if (full !== ROOT && !full.startsWith(ROOT + path.sep)) return null;
  return full;
}

const server = http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method Not Allowed");
    return;
  }

  let filePath = resolveSafePath(req.url || "/");
  if (!filePath) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, "index.html");
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(err.code === "ENOENT" ? 404 : 500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(err.code === "ENOENT" ? "Not Found" : "Internal Server Error");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": "no-store",
    };
    if (ext === ".apk") {
      headers["Content-Disposition"] = 'attachment; filename="mazadna.apk"';
    }
    res.writeHead(200, headers);
    res.end(req.method === "HEAD" ? undefined : data);
  });
});

function listen(port, retries = 10) {
  server.once("error", (err) => {
    if (err.code === "EADDRINUSE" && retries > 0) {
      listen(port + 1, retries - 1);
    } else {
      console.error("Failed to start server:", err.message);
      process.exit(1);
    }
  });
  server.listen(port, "127.0.0.1", () => {
    const base = `http://localhost:${port}`;
    console.log(`\nMazadna local server running (${detectMode()})`);
    console.log(`- Home:      ${base}/`);
    console.log(`- Admin:     ${base}/admin.html`);
    console.log(`- Dashboard: ${base}/dashboard.html`);
    console.log(`- Logs:      ${base}/logs.html`);
    console.log(`- Privacy:   ${base}/privacy.html\n`);
  });
}

listen(BASE_PORT);
