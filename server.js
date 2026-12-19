const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { cleanRows } = require("./clean");
const { summarize } = require("./metrics");

const raw = JSON.parse(fs.readFileSync(path.join(__dirname, "data/service-usage.json"), "utf8"));
const cleaned = cleanRows(raw);
const bounds = { start: cleaned.rows[0].date, end: cleaned.rows.at(-1).date };
const files = {
  "/": ["index.html", "text/html"],
  "/main.js": ["main.js", "text/javascript"],
  "/styles.css": ["styles.css", "text/css"],
  "/assets/logo.webp": ["assets/logo.webp", "image/webp"],
  "/fonts/GeistPixel-Circle.woff2": ["fonts/GeistPixel-Circle.woff2", "font/woff2"]
};

http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (req.method !== "GET") {
    res.writeHead(405).end();
    return;
  }
  if (url.pathname === "/api/usage") {
    const service = url.searchParams.get("service");
    const start = url.searchParams.get("start") || bounds.start;
    const end = url.searchParams.get("end") || bounds.end;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) ||
        !Number.isFinite(Date.parse(start)) || !Number.isFinite(Date.parse(end)) ||
        start < bounds.start || end > bounds.end || start > end) {
      res.writeHead(400, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "Choose a valid date range within the dataset." }));
      return;
    }
    const comparison = service ? cleaned.rows.filter(r => r.service === service) : cleaned.rows;
    const rows = comparison.filter(r => r.date >= start && r.date <= end);
    const body = {
      rows, summary: rows.length ? summarize(rows, comparison, { start, end }) : null,
      bounds,
      services: [...new Set(cleaned.rows.map(r => r.service))].sort(),
      cleaning: cleaned.counts, warnings: cleaned.warnings, held: cleaned.held
    };
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(body));
    return;
  }
  const file = files[url.pathname];
  if (!file) {
    res.writeHead(404).end("Not found");
    return;
  }
  res.writeHead(200, { "Content-Type": file[1] + "; charset=utf-8" });
  fs.createReadStream(path.join(__dirname, "public", file[0])).pipe(res);
}).listen(process.env.PORT || 3000, () => {
  console.log("Open http://localhost:" + (process.env.PORT || 3000));
});
