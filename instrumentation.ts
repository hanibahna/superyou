// Marketplace copy only: the server may read from the web (product images, pages) but sends nothing out.
// No WhatsApp, email, SMS, Meta, Google, payment or supplier messages can leave this copy; the only
// writes allowed go to the shop's own database (and Vercel's own cache).
export async function register() {
  if (process.env.NEXT_PUBLIC_MARKET_MODE !== "1" || process.env.NEXT_RUNTIME === "edge") return;
  const dbUrl = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL ?? "";
  const dbHost = (() => { try { return new URL(dbUrl).host; } catch { return ""; } })();
  const own = new Set([dbHost, "localhost", process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL, (() => { try { return new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "").host; } catch { return ""; } })()].filter(Boolean) as string[]);
  const g = globalThis as unknown as { __mkFetch?: boolean };
  if (g.__mkFetch) return;
  g.__mkFetch = true;
  const real = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : null;
    const method = (init?.method ?? req?.method ?? "GET").toUpperCase();
    const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    let host = "";
    try { host = new URL(href, "http://localhost").host; } catch { /* relative */ }
    const outbound = method !== "GET" && method !== "HEAD";
    if (outbound && host && !own.has(host) && !host.endsWith(".vercel-infra.com")) {
      console.warn(`[marketplace copy] blocked ${method} ${host}`);
      return new Response(JSON.stringify({ error: "Sending is switched off on the marketplace test copy." }), { status: 503, headers: { "Content-Type": "application/json" } });
    }
    return real(input, init);
  }) as typeof fetch;
}
