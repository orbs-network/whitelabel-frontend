import assert from "node:assert/strict";
import test from "node:test";

const origin = process.env.TEST_ORIGIN || "http://localhost:3000";

for (const path of ["/", "/trade"]) {
  test(`Default market redirect at ${path}`, async () => {
    const response = await fetch(new URL(path + "?chain=42161", origin), { redirect: "manual" });
    assert.equal(response.status, 307);
    const destination = new URL(response.headers.get("location"), origin);
    assert.equal(destination.pathname, "/trade/BTC");
    assert.equal(destination.searchParams.get("chain"), "42161");
  });
}

for (const path of ["/trade/ETH?chain=42161", "/portfolio", "/swap", "/swap?tab=twap", "/orders"]) {
  test(`Next.js renders ${path} under the shared root`, async () => {
    const response = await fetch(new URL(path, origin), { redirect: "manual" });
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /data-partner=/);
    assert.match(html, /\/_next\/static\//);
    assert.doesNotMatch(html, /<iframe\b|id="root"/);
  });
}

for (const path of ["/explorer", "/explorer/123"]) {
  test(`Removed Perps route ${path} returns 404`, async () => {
    const response = await fetch(new URL(path, origin), { redirect: "manual" });
    assert.equal(response.status, 404);
  });
}

for (const path of ["/api/v2/order", "/api/v2/unlisted"]) {
  test(`Perps proxy rejects GET ${path} locally`, async () => {
    const response = await fetch(new URL(path, origin), { redirect: "manual" });
    assert.equal(response.status, 404);
    assert.equal(await response.text(), "");
  });
}
