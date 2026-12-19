function health(rate, recent, prior, missing) {
  const change = prior > 0 && recent !== null ? (recent / prior - 1) * 100 : null;
  if (rate !== null && rate > 5) return { label: "Act now", reason: "Error rate above 5%" };
  if (change !== null && change > 50) return { label: "Watch", reason: "Weekly error rate up over 50%" };
  if (missing || rate === null) return { label: "Watch", reason: "Incomplete data" };
  return { label: "OK", reason: "Within thresholds" };
}

function summarize(rows, comparisonRows = rows, range = {}) {
  const dates = [...new Set(rows.map(r => r.date))].sort();
  const end = range.end || dates.at(-1);
  const start = range.start || dates[0];
  function offset(days) {
    const date = new Date(end + "T00:00:00Z");
    date.setUTCDate(date.getUTCDate() - days);
    return date.toISOString().slice(0, 10);
  }
  const recentStart = offset(6);
  const priorStart = offset(13);
  const recent = comparisonRows.filter(r => r.date >= recentStart && r.date <= end);
  const prior = comparisonRows.filter(r => r.date >= priorStart && r.date < recentStart);
  const sumRequests = list => list.reduce((n, r) => n + (r.requests ?? 0), 0);
  const rate = list => {
    const known = list.filter(r => r.requests !== null && r.errors !== null);
    const requests = sumRequests(known);
    const errors = known.reduce((n, r) => n + r.errors, 0);
    return requests ? errors / requests * 100 : null;
  };
  const latency = list => {
    const values = list.map(r => r.p95_ms).filter(v => v !== null);
    return values.length ? Math.max(...values) : null;
  };
  const services = [...new Set(rows.map(r => r.service))].map(name => {
    const all = rows.filter(r => r.service === name);
    const recentRate = rate(recent.filter(r => r.service === name));
    const priorRate = rate(prior.filter(r => r.service === name));
    const missing = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1 -
      new Set(all.map(r => r.date)).size;
    const costKnown = all.every(r => r.cost_usd !== null && r.requests !== null);
    const requests = sumRequests(all);
    const costPerThousand = costKnown && requests > 0
      ? all.reduce((sum, r) => sum + r.cost_usd, 0) / requests * 1000 : null;
    return {
      name, requests, costPerThousand, missing,
      rate: rate(all), latency: latency(all),
      recentRate, priorRate,
      health: health(rate(all), recentRate, priorRate, missing),
      recentLatency: latency(recent.filter(r => r.service === name)),
      priorLatency: latency(prior.filter(r => r.service === name))
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
  const worst = services.filter(s => s.rate !== null).sort((a, b) => b.rate - a.rate)[0];
  const slow = services.filter(s => s.latency !== null).sort((a, b) => b.latency - a.latency)[0];
  const increases = services.filter(s => s.priorRate > 0 && s.recentRate !== null)
    .map(s => ({ name: s.name, change: (s.recentRate / s.priorRate - 1) * 100 }))
    .filter(s => s.change > 0).sort((a, b) => b.change - a.change);
  const insights = increases.map(s => ({
    type: "trend", text: s.name + " error rate up " + s.change.toFixed(1) + "% vs prior 7 days."
  }));
  for (const name of new Set(comparisonRows.map(r => r.service))) {
    const present = new Set(rows.filter(r => r.service === name).map(r => r.date));
    const missingDates = [];
    for (let day = Date.parse(start); day <= Date.parse(end); day += 86400000) {
      const date = new Date(day).toISOString().slice(0, 10);
      if (!present.has(date)) missingDates.push(date);
    }
    if (missingDates.length) insights.push({
      type: "gap", text: name + " missing " + missingDates.map(date =>
        new Date(date + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
      ).join(", ") + "."
    });
  }
  if (slow) insights.push({ type: "latency", text: slow.name + " has the worst daily p95 at " + slow.latency + " ms." });
  return {
    start, end, recentStart, priorStart,
    requests: sumRequests(rows),
    rate: rate(rows), recentRate: rate(recent), priorRate: rate(prior),
    worst: worst || null, slow: slow || null, services,
    insights: [...insights.filter(i => i.type === "gap"),
      ...insights.filter(i => i.type === "trend").slice(0, 1),
      ...insights.filter(i => i.type === "latency"),
      ...insights.filter(i => i.type === "trend").slice(1)].slice(0, 3),
    daily: Array.from({ length: Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1 }, (_, i) => {
      const date = new Date(Date.parse(start) + i * 86400000).toISOString().slice(0, 10);
      const day = rows.filter(r => r.date === date);
      return { date, rate: rate(day), requests: sumRequests(day) };
    })
  };
}

module.exports = { summarize, health };
