const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath)) {
  const envText = fs.readFileSync(envPath, "utf8");
  envText.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const idx = trimmed.indexOf("=");
    if (idx === -1) return;
    const key = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  });
}

const PORT = Number(process.env.PORT || 5174);
const OBSERVABILITY_BASE_URL = process.env.OBSERVABILITY_BASE_URL || "http://127.0.0.1:3001";
const DEFAULT_TENANT_ID = process.env.TENANT_ID || "tenantA";
const DEFAULT_USER_ID = process.env.USER_ID || "analyst-1";

const mimeByExt = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

function send(res, status, body, contentType = "text/plain; charset=utf-8") {
  res.writeHead(status, { "Content-Type": contentType });
  res.end(body);
}

function serveStatic(req, res) {
  const parsed = new URL(req.url, `http://localhost:${PORT}`);
  const safePath = parsed.pathname === "/" ? "/index.html" : parsed.pathname;
  const filePath = path.join(__dirname, "public", safePath);

  if (!filePath.startsWith(path.join(__dirname, "public"))) {
    return send(res, 403, "Forbidden");
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    return send(res, 404, "Not found");
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = mimeByExt[ext] || "application/octet-stream";
  const data = fs.readFileSync(filePath);
  return send(res, 200, data, contentType);
}

async function proxyApi(req, res) {
  const incoming = new URL(req.url, `http://localhost:${PORT}`);
  const pathSuffix = incoming.pathname.replace(/^\/api/, "");
  const targetUrl = new URL(pathSuffix + incoming.search, OBSERVABILITY_BASE_URL);

  let bodyBuffer = Buffer.alloc(0);
  if (req.method !== "GET" && req.method !== "HEAD") {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(chunk);
    }
    bodyBuffer = Buffer.concat(chunks);
  }

  const tenant = req.headers["x-tenant-id"] || DEFAULT_TENANT_ID;
  const user = req.headers["x-user-id"] || DEFAULT_USER_ID;

  const headers = {
    "x-tenant-id": String(tenant),
    "x-user-id": String(user),
  };

  if (req.headers["content-type"]) {
    headers["content-type"] = req.headers["content-type"];
  }
  if (req.headers["x-admin-token"]) {
    headers["x-admin-token"] = String(req.headers["x-admin-token"]);
  }
  if (req.headers["authorization"]) {
    headers.authorization = String(req.headers.authorization);
  }

  try {
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: bodyBuffer.length ? bodyBuffer : undefined,
    });
    const responseBody = await upstream.text();

    res.writeHead(upstream.status, {
      "Content-Type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(responseBody);
  } catch (err) {
    send(
      res,
      502,
      JSON.stringify({
        error: "Failed to reach observability API",
        details: err.message,
        target: targetUrl.toString(),
      }),
      "application/json; charset=utf-8"
    );
  }
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/api/")) {
    proxyApi(req, res);
    return;
  }
  serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log(`[dashboard] Running on http://127.0.0.1:${PORT}`);
  console.log(`[dashboard] Proxying observability API to ${OBSERVABILITY_BASE_URL}`);
  console.log(`[dashboard] Default tenant/user: ${DEFAULT_TENANT_ID}/${DEFAULT_USER_ID}`);
});
