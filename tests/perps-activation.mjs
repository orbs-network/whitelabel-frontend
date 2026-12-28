import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";

// Run against the static preview. The dev server intentionally proxies Perps.
const origin = process.env.TEST_ORIGIN ?? "http://localhost:4173";

test("Perps shows one persistent connection toast for a blocked origin and clears it on recovery", async t => {
  const browser = await chromium.launch({ channel: process.env.TEST_CHROME_CHANNEL });
  t.after(() => browser.close());
  const page = await browser.newPage({ baseURL: origin });
  page.setDefaultTimeout(10000);
  let state = "blocked";
  await page.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin) return route.continue();
    if (url.href !== "https://perps-api.orbs.network/api/v1/admin/config") return route.abort();
    if (state === "offline") return route.abort("internetdisconnected");
    if (request.method() === "HEAD") return route.fulfill({ status: 204 });
    if (state === "blocked") return route.abort("failed");
    return route.fulfill({
      status: state === "available" ? 200 : 503,
      headers: { "access-control-allow-origin": origin },
      json: state === "available" ? { config: { symbolConfigs: {} } } : {},
    });
  });

  await page.goto("/trade/ETH");
  const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Perps connection unavailable" });
  await toast.waitFor();
  assert.equal(await toast.getAttribute("data-dismissible"), "false");
  assert.equal(await toast.locator("button, a").count(), 0);
  assert.match(await toast.innerText(), /Retrying automatically/);
  assert.equal(await page.getByText("DEX activation pending", { exact: true }).count(), 0);
  await page.keyboard.press("Escape");
  const configRead = request => request.method() === "GET" && request.url().endsWith("/api/v1/admin/config");
  await page.waitForRequest(configRead);
  assert.equal(await toast.count(), 1);
  state = "available";
  await page.waitForResponse(response => configRead(response.request()) && response.ok());
  await toast.waitFor({ state: "detached" });

  for (const failure of ["unavailable", "offline"]) {
    state = failure;
    await page.reload();
    await page.getByTestId("trading-connection-error").getByText("Retry").waitFor();
    assert.equal(await toast.count(), 0, failure);
  }
});
