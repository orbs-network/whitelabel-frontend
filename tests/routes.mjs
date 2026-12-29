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
  await page.goto("/portfolio?chain=42161#balances");
  await page.waitForURL("/trade/portfolio?chain=42161#balances");
  assert.equal(await page.locator(".perps-tab a").getAttribute("href"), "/trade/BTC?chain=42161");
  assert.equal(await page.locator(".trading-brand").getAttribute("href"), "/trade/BTC?chain=42161");
  for (const path of ["/trade/ETH?chain=42161", "/trade/portfolio", "/swap"]) {
    const response = await page.goto(path);
    assert.equal(response.status(), 200);
    await page.getByRole("button", { name: /connect wallet/i }).first().waitFor();
    assert.equal(new URL(page.url()).pathname, path.split("?")[0]);
    await page.locator(".trading-brand").click();
    const home = path === "/swap" ? "/swap" : "/trade/BTC";
    await page.waitForURL(url => url.pathname === home);
  }
  await page.goto("/orders");
  await page.waitForURL("/swap");
  await page.getByRole("button", { name: /^Activity/ }).click();
  const activity = page.locator("[data-order-history][role=dialog]");
  await activity.waitFor();
  assert.equal(new URL(page.url()).pathname, "/swap");
  await page.keyboard.press("Escape");
  await activity.waitFor({ state: "hidden" });
  await page.goto("/orders/42161/example");
  await page.getByRole("link", { name: "Back to Swap" }).click();
  await page.waitForURL("/swap");
  await page.getByText("TWAP", { exact: true }).first().click();
  await page.waitForURL(url => url.searchParams.get("tab") === "twap");
  await page.reload();
  await page.getByRole("button", { name: /connect wallet/i }).first().click();
  await page.getByRole("dialog").first().waitFor();
  for (const path of ["/explorer/123?ref=ignored#old", "/join/", "/orders/invalid/id", "/trade/invalid/path"]) {
    await page.goto(path);
    await page.waitForURL("/swap");
    await page.getByText("TWAP", { exact: true }).first().waitFor();
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(localApi, []);
});

const isLayoutModule = url => /\/(layout-[^/]+\.js|\((?:perps|spot)\)\/layout\.tsx)$/.test(decodeURIComponent(url.pathname));

test("Swap and Perps lazy loading keeps the header and shows only a centered spinner", async t => {
  const browser = await chromium.launch({ channel: process.env.TEST_CHROME_CHANNEL });
  t.after(() => browser.close());
  for (const start of ["/", "/trade/ETH", "/trade/portfolio", "/swap", "/swap?tab=swap"]) {
    const page = await browser.newPage({ baseURL: origin });
    page.setDefaultTimeout(8000);
    const gate = Promise.withResolvers();
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || url.pathname.startsWith("/__backend/")) return route.abort();
      if (isLayoutModule(url) &&
          (start !== "/swap" || new URL(page.url()).pathname !== "/swap")) await gate.promise;
      return route.continue();
    });
    try {
      await page.goto(start, { waitUntil: "domcontentloaded" });
      if (start === "/swap") {
        await page.getByText("TWAP", { exact: true }).first().waitFor();
        await page.locator(".perps-tab a").click();
      }
      const loading = page.locator("[data-trading-loading]");
      const spinner = loading.locator("svg");
      await spinner.waitFor();
      assert.ok(await page.locator(".trading-header").isVisible());
      assert.equal(await loading.locator("[data-slot=skeleton]").count(), 0);
      const area = await loading.boundingBox();
      const icon = await spinner.boundingBox();
      assert.deepEqual(await spinner.evaluate(el => [el.clientWidth, el.clientHeight]), [24, 24]);
      assert.ok(Math.abs(icon.x + icon.width / 2 - (area.x + area.width / 2)) < 1);
      assert.ok(Math.abs(icon.y + icon.height / 2 - (area.y + area.height / 2)) < 1);
      assert.equal(await page.locator("[data-trading-card]:visible").count(), 0);
    } finally {
      gate.resolve();
    }
    await page.getByRole("button", { name: /connect wallet/i }).first().waitFor();
    await page.close();
  }
});

test("the trading error card stays centered and reloads a failed route", async t => {
  const browser = await chromium.launch({ channel: process.env.TEST_CHROME_CHANNEL });
  t.after(() => browser.close());
  const page = await browser.newPage({ baseURL: origin });
  let failLayout = true;
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || (failLayout && isLayoutModule(url))) {
      return route.abort();
    }
    return route.continue();
  });
  await page.goto("/trade/BTC?chain=42161#market");
  const failedUrl = page.url();
  const card = page.getByRole("alert").filter({ hasText: "Trading view could not load" });
  await card.waitFor({ timeout: 10000 });
  for (const [width, height] of [[3232, 1204], [390, 844]]) {
    await page.setViewportSize({ width, height });
    const box = await card.boundingBox();
    assert.ok(Math.abs(box.x + box.width / 2 - width / 2) < 1);
    assert.ok(Math.abs(box.y + box.height / 2 - height / 2) < 1);
  }

  failLayout = false;
  await Promise.all([
    page.waitForEvent("load", { timeout: 10000 }),
    card.getByRole("button", { name: "Reload trading view" }).click(),
  ]);
  assert.equal(page.url(), failedUrl);
  await page.getByRole("button", { name: /connect wallet/i }).first().waitFor({ timeout: 10000 });
  assert.equal(await card.count(), 0);
});
