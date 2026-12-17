import { brandHref } from "@/lib/brand-pages";
import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, audit, lockToken, sitePassword, userFromCookie } from "@/lib/admin-session";
import { areaOf, can } from "@/lib/roles";
import { MARKET } from "@/lib/market-mode";

const OPEN = /^\/(api\/)?admin\/(login|logout)(\/|$)/;

// Private preview: when SITE_PASSWORD is set in Vercel, the shop asks for it before showing anything.
// The admin keeps its own login; payment returns, webhooks and the daily job keep working.
const LOCK_FREE = /^\/(admin|api\/admin|api\/webhooks|api\/cron|api\/payments|api\/site-lock|api\/csp-report|site-lock|img\/|brand|icon|apple-icon|feeds\/|api\/feeds\/|fb\/|api\/app\/|robots\.txt|tiktok\w+\.txt|pages\/(privacy-policy|terms-conditions)\/?$|sitemap\.xml|llms|favicon|opengraph-image)/;

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  // Marketplace test copy: no scheduled jobs and no incoming webhooks (WhatsApp, Meta, payments) here.
  if (MARKET && /^\/api\/(cron|webhooks)(\/|$)/.test(path)) return new NextResponse("Not available on the marketplace copy", { status: 404 });
  // The shop moved from shopsuperyou.com to superyoulb.com: every page, feed, sitemap and file on the old
  // address forwards (301, same path; Google's change-of-address tool wants a 301) to the new one. A few things still answer on the old address:
  // calls that send data (payment, WhatsApp and other webhooks that may not follow a redirect), the daily jobs and the
  // old domain's own verification files, so the old domain stays verified with Meta, TikTok and Google.
  const host = (req.headers.get("host") ?? "").toLowerCase().replace(/:\d+$/, "");
  if (/(^|\.)shopsuperyou\.com$/.test(host) && (req.method === "GET" || req.method === "HEAD" || !path.startsWith("/api/")) && !/^\/(api\/cron\/|tiktok\w+\.txt|google[0-9a-f]+\.html|BingSiteAuth\.xml|robots\.txt|\.well-known\/)/.test(path)) {
    return NextResponse.redirect(`https://www.superyoulb.com${path}${req.nextUrl.search}`, 301);
  }
  // The bare address (superyoulb.com) forwards to www here rather than in Vercel's domain settings, so the forward
  // itself carries the full HTTPS policy (needed for the browsers' HTTPS preload list, hstspreload.org).
  if (host === "superyoulb.com") {
    const res = NextResponse.redirect(`https://www.superyoulb.com${path}${req.nextUrl.search}`, 308);
    res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
    return res;
  }
  const pw = sitePassword();
  if (pw && !LOCK_FREE.test(path) && req.cookies.get("site_lock")?.value !== lockToken(pw)) {
    if (path.startsWith("/api/")) return NextResponse.json({ error: "This site is private for now." }, { status: 401 });
    const to = new URL("/site-lock/", req.url);
    to.searchParams.set("next", path + req.nextUrl.search);
    const res = NextResponse.redirect(to);
    res.headers.set("X-Robots-Tag", "noindex");
    return res;
  }
  if (path.startsWith("/admin") || path.startsWith("/api/admin")) return adminGate(req, path);
  // Instagram bio link (www.superyoulb.com): the first homepage visit from Instagram's in-app browser
  // opens the link page with every feature. The logo and later visits go to the normal homepage.
  if (path === "/" && !req.nextUrl.search && /Instagram/i.test(req.headers.get("user-agent") ?? "") && !req.cookies.get("sy_ig")) {
    const res = NextResponse.redirect(new URL("/ig/?utm_source=instagram&utm_medium=bio", req.url), 307);
    res.cookies.set("sy_ig", "1", { path: "/", maxAge: 60 * 60 * 6, sameSite: "lax" });
    return res;
  }
  // The page in the address decides the language, so every address always shows the same page (and can be cached).
  // A visitor who chose French or Arabic and opens a plain address is sent to its /fr/ or /ar/ version.
  const pageGet = (req.method === "GET" || req.method === "HEAD") && !/^\/(api|_next|admin)\b/.test(path) && !/\.[a-z0-9]{2,5}$/i.test(path);
  const chosen = req.cookies.get("lang")?.value;
  if (pageGet && (chosen === "fr" || chosen === "ar") && !/^\/(ar|fr)(\/|$)/.test(path) && !isRsc(req)) {
    const to = req.nextUrl.clone();
    to.pathname = `/${chosen}${path === "/" ? "/" : path}`;
    return NextResponse.redirect(to, 307);
  }
  // Category pages have clean addresses (/shop/skincare/); the old ?category= address forwards there (301).
  if (pageGet && !isRsc(req)) {
    const sp = req.nextUrl.searchParams;
    const inner = path.replace(/^\/(ar|fr)(?=\/)/, "");
    const cat = sp.get("category");
    if (inner === "/shop/" || inner === "/shop") {
      if (cat && /^[a-z0-9-]+$/.test(cat) && [...sp.keys()].every((k) => k === "category" || k.startsWith("utm_"))) {
        const to = req.nextUrl.clone();
        to.pathname = `${path.startsWith("/ar/") ? "/ar" : path.startsWith("/fr/") ? "/fr" : ""}/shop/${cat}/`;
        to.searchParams.delete("category");
        return NextResponse.redirect(to, 301);
      }
      // A single-brand listing has its own page (/brands/cerave/): the old ?brand= address forwards there (301).
      const brands = sp.getAll("brand");
      if (brands.length === 1 && brands[0].trim() && [...sp.keys()].every((k) => k === "brand" || k.startsWith("utm_"))) {
        const to = req.nextUrl.clone();
        to.pathname = `${path.startsWith("/ar/") ? "/ar" : path.startsWith("/fr/") ? "/fr" : ""}${brandHref(brands[0])}`;
        to.searchParams.delete("brand");
        return NextResponse.redirect(to, 301);
      }
    }
  }
  const catPath = path.match(/^(\/(?:ar|fr))?\/shop\/([a-z0-9-]+)\/?$/);
  if (catPath && !/^\/(ar|fr)(\/|$)/.test(path)) {
    const url = req.nextUrl.clone();
    url.pathname = "/shop/";
    url.searchParams.set("category", catPath[2]);
    const res = NextResponse.rewrite(url);
    return cacheable(req, path, pw) ? withCdnCache(res) : res;
  }
  if (!/^\/(ar|fr)(\/|$)/.test(path)) return cacheable(req, path, pw) ? withCdnCache(NextResponse.next()) : NextResponse.next();

  // French and Arabic pages live at /fr/… and /ar/… so Google can index them. The same pages are served,
  // with the Arabic interface switched on (see app/layout.tsx).
  const url = req.nextUrl.clone();
  const lang = path.startsWith("/fr") ? "fr" : "ar";
  url.pathname = path.replace(/^\/(ar|fr)(?=\/|$)/, "") || "/";
  const langCat = url.pathname.match(/^\/shop\/([a-z0-9-]+)\/?$/);
  if (langCat) { url.pathname = "/shop/"; url.searchParams.set("category", langCat[1]); }
  const h = new Headers(req.headers);
  h.set("x-lang", lang);
  const res = NextResponse.rewrite(url, { request: { headers: h } });
  // Remember the choice so in-page requests (cart, routine finder…) answer in the same language.
  if (req.cookies.get("lang")?.value !== lang) res.cookies.set("lang", lang, { path: "/", maxAge: 31536000, sameSite: "lax" });
  else if (cacheable(req, url.pathname, pw)) withCdnCache(res);
  return res;
}

// Shop pages are the same for every visitor (cart, account and prices per person load in the browser), so the
// CDN keeps each one for a minute and serves a slightly older copy while it refreshes: pages open in milliseconds
// and Admin changes show within about a minute. Personal pages, checkout and live pages are never cached.
const NO_CACHE = /^\/(cart|checkout|order|pay|account|review|wishlist|subscription|call|site-lock|skin-scan\/r|card|gift-cards|christmas|advent|ig|login|unsubscribe)(\/|$)/;
const isRsc = (req: NextRequest) => req.headers.has("rsc") || req.headers.has("next-router-prefetch") || req.nextUrl.searchParams.has("_rsc");
function cacheable(req: NextRequest, path: string, pw: string | undefined | null) {
  if (pw || (req.method !== "GET" && req.method !== "HEAD")) return false;
  if (/^\/(api|_next|admin)\b/.test(path) || /\.[a-z0-9]{2,5}$/i.test(path) || NO_CACHE.test(path)) return false;
  if (isRsc(req) || /SuperYouApp/.test(req.headers.get("user-agent") ?? "") || req.nextUrl.searchParams.has("preview")) return false;
  return true;
}
function withCdnCache(res: NextResponse) {
  // The cache rule itself lives in next.config.ts (headers): Vercel's CDN reads it from there.
  res.headers.set("x-sy-cdn", "60");
  return res;
}

/** Every admin page and admin API call: signed in, and allowed for this person's role. Changes are logged. */
async function adminGate(req: NextRequest, path: string) {
  if (OPEN.test(path)) return NextResponse.next();
  const api = path.startsWith("/api/");
  const user = await userFromCookie(req.cookies.get(ADMIN_COOKIE)?.value);
  if (!user) return api ? NextResponse.json({ error: "Not signed in" }, { status: 401 }) : NextResponse.redirect(new URL("/admin/login/", req.url));
  const area = areaOf(path);
  if (!can(user.role, area)) {
    return api ? NextResponse.json({ error: "Your account can't do this" }, { status: 403 }) : NextResponse.redirect(new URL("/admin/?denied=1", req.url));
  }
  if (api && req.method !== "GET" && req.method !== "HEAD") await audit(user.name === "Owner" ? "Owner" : `${user.name} (${user.id})`, `${req.method} ${path.replace(/^\/api\/admin\//, "").replace(/\/$/, "")}`).catch(() => {});
  return NextResponse.next();
}

// Everything except Next's own static files (needed for the private-preview lock).
export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
