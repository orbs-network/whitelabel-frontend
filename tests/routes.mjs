import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";

const origin = process.env.TEST_ORIGIN || "http://localhost:3000";

test("static deep links, client redirects and wallet chooser", async t => {
  const browser = await chromium.launch({ channel: process.env.TEST_CHROME_CHANNEL });
  t.after(() => browser.close());
  const page = await browser.newPage({ baseURL: origin });
  page.setDefaultTimeout(10000);
  const errors = [];
  const localApi = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.origin === origin && url.pathname.startsWith("/api/")) localApi.push(url.pathname);
  });
  // Routing and wallet UI must work independently of live trading services.
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    return url.origin === origin && !url.pathname.startsWith("/__backend/") ? route.continue() : route.abort();
  });
  for (const path of ["/", "/trade"]) {
    await page.goto(path + "?chain=42161#market");
    await page.waitForURL("/trade/BTC?chain=42161#market");
  }
  for (const path of ["/trade/ETH?chain=42161", "/portfolio", "/orders", "/swap"]) {
    const response = await page.goto(path);
    assert.equal(response.status(), 200);
    await page.getByRole("button", { name: /connect wallet/i }).first().waitFor();
    assert.equal(new URL(page.url()).pathname, path.split("?")[0]);
  }
  await page.getByText("TWAP", { exact: true }).first().click();
  await page.waitForURL(url => url.searchParams.get("tab") === "twap");
  await page.reload();
  await page.getByRole("button", { name: /connect wallet/i }).first().click();
  await page.getByRole("dialog").first().waitFor();
  await page.goto("/explorer/123");
  await page.getByRole("heading", { name: "Page not found" }).waitFor();
  assert.deepEqual(errors, []);
  assert.deepEqual(localApi, []);
});
