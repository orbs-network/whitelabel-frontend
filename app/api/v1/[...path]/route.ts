import { proxyPerps } from "../../proxyPerps";

function handle(request: Request) {
  if (!new URL(request.url).pathname.startsWith("/api/v1/")) return new Response(null, { status: 404 });
  return proxyPerps(request);
}

export { handle as GET, handle as POST, handle as DELETE };
