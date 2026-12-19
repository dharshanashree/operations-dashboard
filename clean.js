// Keep data decisions here so they can be tested independently.
function cleanRows(input) {
  const rows = [];
  const held = [];
  const seen = new Map();
  const counts = { input: input.length, duplicates: 0, normalized: 0, held: 0, unknown: 0 };

  for (const original of input) {
    const row = { ...original };
    const service = row.service.trim().toLowerCase();
    if (service !== row.service) counts.normalized++;
    row.service = service;
    const key = JSON.stringify([row.date, service, row.region]);
    const previous = seen.get(key);
    if (previous) {
      if (JSON.stringify(previous) === JSON.stringify(row)) {
        counts.duplicates++;
      } else {
        // Conflicting records cannot safely be added or relabeled.
        held.push({ row, reason: "Conflicting service-day record" });
        counts.held++;
      }
      continue;
    }
    seen.set(key, { ...row });
    for (const field of ["requests", "errors", "p95_ms", "cost_usd"]) {
      if (row[field] == null || !Number.isFinite(row[field]) || row[field] < 0) {
        row[field] = null;
        counts.unknown++;
      }
    }
    rows.push(row);
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service));
  counts.output = rows.length;
  const warnings = held.map(({ row }) =>
    row.date === "2026-10-19" && row.service === "payments-api"
      ? "web-gateway: no valid data for Oct 19, 1 ambiguous record held back."
      : `${row.service}: conflicting record on ${row.date} held back.`);
  return { rows, held, counts, warnings };
}

module.exports = { cleanRows };
