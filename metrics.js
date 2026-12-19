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
    return {
      name, requests: sumRequests(all),
      rate: rate(all), latency: latency(all),
      recentRate: rate(recent.filter(r => r.service === name)),
      priorRate: rate(prior.filter(r => r.service === name)),
      recentLatency: latency(recent.filter(r => r.service === name)),
      priorLatency: latency(prior.filter(r => r.service === name))
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
  const worst = services.filter(s => s.rate !== null).sort((a, b) => b.rate - a.rate)[0];
  const slow = services.filter(s => s.latency !== null).sort((a, b) => b.latency - a.latency)[0];
  const insight = services.filter(s => s.priorRate > 0 && s.recentRate !== null)
    .map(s => ({ name: s.name, change: (s.recentRate / s.priorRate - 1) * 100 }))
    .filter(s => s.change > 0).sort((a, b) => b.change - a.change)[0] || null;
  return {
    start, end, recentStart, priorStart,
    requests: sumRequests(rows),
    rate: rate(rows), recentRate: rate(recent), priorRate: rate(prior),
    worst: worst || null, slow: slow || null, services, insight,
    daily: Array.from({ length: Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1 }, (_, i) => {
      const date = new Date(Date.parse(start) + i * 86400000).toISOString().slice(0, 10);
      const day = rows.filter(r => r.date === date);
      return { date, rate: rate(day), requests: sumRequests(day) };
    })
  };
}

module.exports = { summarize };
