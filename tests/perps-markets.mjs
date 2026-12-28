import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";

const DEV_PROXY_API_PREFIX = "/__backend";
const origin = process.env.TEST_ORIGIN ?? "http://localhost:3000";

const html = await fetch(origin).then(response => response.text());
const dev = html.includes("/@vite/client");
const apiBase = dev ? new URL(DEV_PROXY_API_PREFIX, origin).href : "https://perps-api.orbs.network";

test("local account WebSocket proxy accepts a browser handshake", { skip: !dev }, async t => {
  const browser = await chromium.launch({ channel: process.env.TEST_CHROME_CHANNEL });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(new URL("/favicon.ico", origin).href);
  await page.evaluate(() => new Promise((resolve, reject) => {
    const url = new URL("/__backend-ws", location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(url);
    const timeout = setTimeout(() => { socket.close(); reject(new Error("WebSocket timeout")); }, 10000);
    socket.onopen = () => { clearTimeout(timeout); socket.close(); resolve(); };
    socket.onerror = () => { clearTimeout(timeout); reject(new Error("WebSocket handshake failed")); };
  }));
});

for (const width of [1440, 390]) {
  test(`Perps market filters and Swap navigation at ${width}px`, async (t) => {
    const browser = await chromium.launch({ channel: process.env.TEST_CHROME_CHANNEL });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const exchange = page.waitForResponse(response =>
      new URL(response.url()).pathname === "/fapi/v1/exchangeInfo" && response.ok()).catch(() => null);
    const capabilities = page.waitForResponse(response =>
      response.url() === apiBase + "/api/v2/capabilities");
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
    const exchangeResponse = await exchange;
    assert.ok(exchangeResponse, "Binance exchange info was unavailable");
    const { symbols } = await exchangeResponse.json();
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
    const pathname = new URL(request.url()).pathname;
    const path = pathname.startsWith(DEV_PROXY_API_PREFIX + "/") ? pathname.slice(DEV_PROXY_API_PREFIX.length) : pathname;
    if (/^\/api\/v[12]\/user(\/|$)/.test(path)) requests.push(request.method() + " " + path);
  });
  const capabilities = page.waitForResponse(response =>
    response.url() === apiBase + "/api/v2/capabilities");
  await page.goto(new URL("/trade/portfolio?readonly=1&v=" + encodeURIComponent(btoa(viewer)), origin).href, { waitUntil: "domcontentloaded" });
  const response = await capabilities;
  const portfolio = page.getByTestId("portfolio-page-content");
  await portfolio.waitFor();
  if (response.status() === 404) {
    const path = "/api/v1/user/" + viewer + "/portfolio";
    const expected = "GET " + path;
    if (!requests.includes(expected)) {
      await page.waitForRequest(apiBase + path);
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
