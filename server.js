// Minimaler Server: liefert die Karteikarten aus und speichert den Lernfortschritt.
// Keine Abhängigkeiten – nur Node.js. Pro Karte gewinnt der neueste Zeitstempel.
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || "/data";
const PUBLIC = path.join(__dirname, "public");
fs.mkdirSync(DATA_DIR, { recursive: true });

// Cloudflare Access setzt die E-Mail des eingeloggten Nutzers; sonst gibt es genau einen Speicher.
function fileFor(req) {
  const mail = String(req.headers["cf-access-authenticated-user-email"] || "default").toLowerCase();
  return path.join(DATA_DIR, "progress-" + mail.replace(/[^a-z0-9@._-]/g, "_") + ".json");
}
function load(f) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return {}; } }
function store(f, obj) { const tmp = f + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(obj)); fs.renameSync(tmp, f); }

function merge(server, client) {
  for (const [id, v] of Object.entries(client || {})) {
    if (!v || typeof v.t !== "number" || !(v.g === null || ["k", "a", "b"].includes(v.g))) continue;
    if (!/^\d{1,5}$/.test(id)) continue;
    if (!server[id] || server[id].t < v.t) server[id] = { g: v.g, t: v.t };
  }
  return server;
}

const server = http.createServer((req, res) => {
  const url = req.url.split("?")[0];
  if (url === "/healthz") { res.end("ok"); return; }

  if (url === "/api/sync" && req.method === "POST") {
    let body = "";
    req.on("data", c => { body += c; if (body.length > 1e6) req.destroy(); });
    req.on("end", () => {
      try {
        const f = fileFor(req);
        const merged = merge(load(f), JSON.parse(body || "{}").cards);
        store(f, merged);
        res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
        res.end(JSON.stringify({ cards: merged }));
      } catch { res.writeHead(400); res.end("bad request"); }
    });
    return;
  }

  if (req.method === "GET" && (url === "/" || url === "/index.html")) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
    fs.createReadStream(path.join(PUBLIC, "index.html")).pipe(res);
    return;
  }
  res.writeHead(404); res.end("not found");
});
server.listen(PORT, () => console.log("Karteikarten laufen auf Port " + PORT));
