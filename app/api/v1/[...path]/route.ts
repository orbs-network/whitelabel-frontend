import { perpsEnabled } from "@/lib/products";

async function proxyPerps(request: Request) {
  if (!perpsEnabled) return new Response(null, { status: 404 });

  const { pathname, search } = new URL(request.url);
  if (!pathname.startsWith("/api/v1/")) return new Response(null, { status: 404 });

  // Keep DEX cookies and browser origin headers on this server.
  const headers = new Headers();
  for (const name of ["content-type", "authorization", "x-partner-chain-key", "x-partner-id", "x-chain-id"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  try {
    const upstream = await fetch(`https://perps-api.orbs.network${pathname}${search}`, {
      method: request.method,
      headers,
      body: request.body ? await request.arrayBuffer() : undefined,
      cache: "no-store",
      redirect: "error",
      signal: request.signal,
    });

    const responseHeaders = new Headers({ "cache-control": "no-store" });
    for (const name of ["content-type", "retry-after", "x-request-id"]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return Response.json({ error: "Perps API unavailable" }, { status: 502 });
  }
}

export { proxyPerps as GET, proxyPerps as POST, proxyPerps as DELETE };
