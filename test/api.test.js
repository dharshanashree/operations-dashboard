const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createServer } = require("../server");

test("usage API filters by service and inclusive dates", async t => {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port + "/api/usage";

  const service = await (await fetch(base + "?service=search")).json();
  assert.equal(service.rows.length, 30);
  assert.ok(service.rows.every(row => row.service === "search"));

  const response = await fetch(base + "?service=search&from=2026-10-24&to=2026-10-26");
  assert.equal(response.status, 200);
  const range = await response.json();
  assert.equal(range.rows.length, 3);
  assert.equal(range.summary.start, "2026-10-24");
  assert.equal(range.summary.end, "2026-10-26");
  assert.equal(range.summary.daily.length, 3);
  assert.ok(range.summary.services[0].costPerThousand > 0);
});

test("usage API rejects invalid dates and reversed ranges", async t => {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port + "/api/usage";
  assert.equal((await fetch(base + "?from=2026-10-30&to=2026-10-01")).status, 400);
  assert.equal((await fetch(base + "?from=2026-10-32")).status, 400);
});
