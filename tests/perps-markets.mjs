import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";

const origin = process.env.TEST_ORIGIN ?? "http://localhost:3000";

for (const width of [1440, 390]) {
  test(`Perps market filters and Swap navigation at ${width}px`, async (t) => {
    const browser = await chromium.launch({ channel: process.env.TEST_CHROME_CHANNEL });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const exchange = page.waitForResponse(response =>
      new URL(response.url()).pathname === "/fapi/v1/exchangeInfo" && response.ok());
    const capabilities = page.waitForResponse(response =>
      response.url() === new URL("/api/v2/capabilities", origin).href);
    await page.goto(new URL("/trade/ETH", origin).href, { waitUntil: "domcontentloaded" });
    const response = await capabilities;
    assert.equal(response.request().headers()["x-partner-chain-key"], "global:42161");
    if (response.status() !== 404) {
      assert.equal(response.status(), 200);
      assert.equal((await response.json()).schemaVersion, 2);
    }
    await page.locator('button[aria-label="Markets"][aria-haspopup="dialog"]').click();
    const filters = page.getByRole("group", { name: "Market categories" });
    const all = filters.getByRole("button", { name: "All", exact: true });
    const crypto = filters.getByRole("button", { name: "Crypto", exact: true });
    await all.waitFor();
    assert.equal(await all.getAttribute("aria-pressed"), "true");
    await crypto.click();
    const { symbols } = await (await exchange).json();
    assert.ok(symbols.some(item => item.symbol === "ETHUSDT" && item.underlyingSubType.includes("Crypto")));
    const dialog = page.getByRole("dialog");
    const eth = dialog.getByText(/^ETH-?USDT$/).first();
    await eth.waitFor();
    assert.equal(await crypto.getAttribute("aria-pressed"), "true");
    await filters.getByRole("button", { name: "USDC", exact: true }).click();
    await eth.waitFor({ state: "hidden" });
    await all.click();
    await eth.waitFor();
    assert.equal(await all.getAttribute("aria-pressed"), "true");
    if (width < 768) await page.getByRole("button", { name: "Close markets" }).click();
    else await page.keyboard.press("Escape");
    const products = page.getByRole("navigation", { name: "Products" });
    await products.locator('a[href^="/swap"]').click();
    await page.waitForURL(url => url.pathname === "/swap");
    await page.goBack();
    await page.waitForURL(url => url.pathname === "/trade/ETH");
    await page.locator('button[aria-label="Markets"][aria-haspopup="dialog"]').waitFor();
    assert.deepEqual(errors, []);
  });
}

test("A signed-out portfolio viewer never submits a signed account request", async (t) => {
  const browser = await chromium.launch({ channel: process.env.TEST_CHROME_CHANNEL });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const viewer = "0x0000000000000000000000000000000000000001";
  const requests = [];
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (/^\/api\/v[12]\/user(\/|$)/.test(path)) requests.push(request.method() + " " + path);
  });
  const capabilities = page.waitForResponse(response =>
    response.url() === new URL("/api/v2/capabilities", origin).href);
  await page.goto(new URL("/portfolio?readonly=1&v=" + encodeURIComponent(btoa(viewer)), origin).href, { waitUntil: "domcontentloaded" });
  const response = await capabilities;
  const portfolio = page.getByTestId("portfolio-page-content");
  await portfolio.waitFor();
  if (response.status() === 404) {
    const path = "/api/v1/user/" + viewer + "/portfolio";
    const expected = "GET " + path;
    if (!requests.includes(expected)) {
      await page.waitForRequest(new URL(path, origin).href);
    }
    assert.ok(requests.includes(expected));
  } else {
    assert.equal(response.status(), 200);
    await portfolio.getByText("Unable to load portfolio").waitFor();
    assert.ok(!requests.some(path => path.endsWith("/portfolio")));
  }
  assert.deepEqual(requests.filter(path => !path.startsWith("GET ")), []);
  assert.deepEqual(errors, []);
});
