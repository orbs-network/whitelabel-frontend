import { chromium } from "playwright";
import { PARTNER_ID } from "../features/perps/config/partners/identity.ts";
import { PUBLIC_API_URL, PUBLIC_WS_URL } from "../features/perps/config/apiEndpoints.ts";

const target = URL.parse(process.argv[2]);
if (!target || target.protocol !== "https:" || target.href !== target.origin + "/") {
  throw new Error("Usage: yarn check:perps-origin https://your-domain.example");
}

const browser = await chromium.launch({ channel: process.env.TEST_CHROME_CHANNEL });
try {
  const page = await browser.newPage();
  // Give the browser the deployment origin without running any deployed code.
  await page.route(target.href, route => route.fulfill({ contentType: "text/html", body: "<!doctype html>" }));
  await page.goto(target.href);
  console.log("Checking Perps access from", target.origin);
  const results = await page.evaluate(async ({ api, ws, partnerId }) => {
    const headers = {
      "X-Partner-ID": partnerId,
      "X-Partner-Chain-Key": `${partnerId}:42161`,
      "X-Chain-ID": "42161",
    };
    async function read(path) {
      try {
        const response = await fetch(api + path, {
          headers, credentials: "omit", signal: AbortSignal.timeout(10000),
        });
        // A readable capabilities 404 selects the legacy single-venue flow.
        const legacy = path === "/api/v2/capabilities" && response.status === 404;
        if (response.ok) await response.json();
        return { path, ok: response.ok || legacy, detail: response.status };
      } catch (error) {
        return { path, ok: false, detail: error.message };
      }
    }
    const handshake = new Promise(resolve => {
      const socket = new WebSocket(ws);
      function finish(ok, detail) {
        clearTimeout(timer);
        resolve({ path: "/ws", ok, detail });
        socket.close();
      }
      const timer = setTimeout(() => finish(false, "timeout"), 10000);
      socket.onopen = () => finish(true, "connected");
      socket.onerror = () => finish(false, "handshake failed");
    });
    return Promise.all([read("/api/v1/admin/config"), read("/api/v1/markets"), read("/api/v2/capabilities"), handshake]);
  }, { api: PUBLIC_API_URL, ws: PUBLIC_WS_URL, partnerId: PARTNER_ID });
  for (const { path, ok, detail } of results) {
    console.log(ok ? "PASS" : "FAIL", path, detail);
    if (!ok) process.exitCode = 1;
  }
} finally {
  await browser.close();
}
