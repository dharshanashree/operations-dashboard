const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { cleanRows } = require("../clean");
const { summarize, health } = require("../metrics");

const row = {
  date: "2026-10-01", service: "auth-api", region: "ap-south-1",
  requests: 100, errors: 5, p95_ms: 20, cost_usd: 2
};

test("removes exact duplicates after normalizing names", () => {
  const result = cleanRows([row, { ...row, service: " AUTH-API " }]);
  assert.equal(result.rows.length, 1);
  assert.equal(result.counts.duplicates, 1);
  assert.equal(result.counts.normalized, 1);
});

test("keeps nulls and marks negative values unknown", () => {
  const result = cleanRows([{ ...row, p95_ms: null, cost_usd: -2 }]);
  assert.equal(result.rows[0].p95_ms, null);
  assert.equal(result.rows[0].cost_usd, null);
  assert.equal(result.counts.unknown, 2);
});

test("holds the conflicting Oct 19 record and reports the gap", () => {
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/service-usage.json"), "utf8"));
  const result = cleanRows(raw);
  assert.equal(result.counts.held, 1);
  assert.equal(result.counts.duplicates, 1);
  assert.equal(result.counts.normalized, 1);
  assert.equal(result.counts.unknown, 3);
  assert.equal(result.rows.length, 239);
  assert.equal(result.rows.some(r => r.date === "2026-10-19" && r.service === "web-gateway"), false);
  assert.match(result.warnings[0], /web-gateway.*held back/);
});

test("shows the exact held-back warning to operators", () => {
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/service-usage.json"), "utf8"));
  const result = cleanRows(raw);
  assert.deepEqual(result.warnings, [
    "web-gateway: no valid data for Oct 19, 1 ambiguous record held back."
  ]);
  assert.equal(result.counts.input, 241);
  assert.equal(result.counts.output, 239);
});

test("calculates a weighted error rate and ignores unknown latency", () => {
  const result = summarize([
    row, { ...row, date: "2026-10-02", requests: 900, errors: 9, p95_ms: null }
  ]);
  assert.ok(Math.abs(result.rate - 1.4) < 1e-10);
  assert.equal(result.slow.latency, 20);
});

test("health thresholds prioritize high error rates and incomplete data", () => {
  assert.equal(health(6, 1, 1, 0).label, "Act now");
  assert.equal(health(2, 3, 1, 0).label, "Watch");
  assert.equal(health(1, 1, 1, 1).label, "Watch");
  assert.equal(health(1, 1, 1, 0).label, "OK");
});

test("unknown daily cost keeps service cost per thousand unknown", () => {
  const result = summarize([row, { ...row, date: "2026-10-02", cost_usd: null }]);
  assert.equal(result.services[0].costPerThousand, null);
});
