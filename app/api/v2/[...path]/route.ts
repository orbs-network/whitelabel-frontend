import { proxyPerps } from "../../proxyPerps";

const publicRoutes = new Set([
  "GET /api/v2/capabilities",
  "GET /api/v2/market-data",
  "GET /api/v2/market-data/details",
  "GET /api/v2/market-data/depth",
  "GET /api/v2/market-data/klines",
  "POST /api/v2/funding/interest",
  "POST /api/v2/user",
  "POST /api/v2/user/risk-preview",
  "POST /api/v2/user/portfolio",
  "POST /api/v2/order",
  "DELETE /api/v2/order",
  "POST /api/v2/leverage",
]);

function handle(request: Request) {
  const path = new URL(request.url).pathname;
  if (!publicRoutes.has(request.method + " " + path)) return new Response(null, { status: 404 });
  return proxyPerps(request);
}

export { handle as GET, handle as POST, handle as DELETE };
