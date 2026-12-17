import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  trailingSlash: true,
  // Ship the built-in catalog with the server code.
  outputFileTracingIncludes: { "/**": ["./data/**/*"], "/opengraph-image": ["./public/brand/**/*"], "/api/studio/**": ["./public/fonts/studio/*", "./public/brand/superyou-logo-white.svg"], "/api/admin/studio": ["./public/fonts/studio/*", "./public/brand/superyou-logo-white.svg"] },
  // Security headers on every page. Camera/mic are allowed for our video-call providers only.
  async redirects() {
    // Short, shareable name for the 3D AI skin scan; keeps the share tracking (?utm_source=…).
    // Short links for ads, Reels, stories and print: superyoulb.com/scan. superyoulb.com/superprice is now the SuperPrice explainer page itself.
    const short = (from: string, to: string) => [{ source: from, destination: to, permanent: false }, { source: `${from}/`, destination: to, permanent: false }];
    return [...short("/superscan", "/skin-scan/"), ...short("/scan", "/skin-scan/?utm_campaign=superscan")];
  },
  async headers() {
    return [...(process.env.NEXT_PUBLIC_MARKET_MODE === "1" ? [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }] : []), {
      // Shop pages are the same for every visitor (cart, account and per-person prices load in the browser), so
      // Vercel's CDN keeps each page for 2 minutes, then serves that copy (up to an hour old) while it refreshes in
      // the background: pages open in milliseconds. The bag and checkout always recheck live prices. Personal, checkout and live pages are never cached; nor are
      // in-app navigation requests (RSC) or anything that sets a cookie (Vercel never caches those).
      source: "/:path((?![^?]*\\.[a-zA-Z0-9]{2,5}$)(?!(?:fr/|ar/)?(?:api|_next|admin|img|brand|fb|feeds|opengraph-image|icon|apple-icon|sitemap|robots|llms|studio|f|cart|checkout|order|pay|account|review|wishlist|subscription|call|site-lock|skin-scan/r|card|gift-cards|christmas|advent|ig|login|unsubscribe|sell|seller|sellers)(?:/|$)).*)",
      missing: [{ type: "header", key: "rsc" }, { type: "header", key: "next-router-prefetch" }, { type: "query", key: "_rsc" }, { type: "query", key: "preview" }],
      headers: [{ key: "Vercel-CDN-Cache-Control", value: "max-age=120, stale-while-revalidate=3600" }],
    }, {
      // The admin never appears in search results, even if a link to it leaks.
      source: "/admin/:path*",
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    }, {
      // Social post images: readable by Facebook / Instagram composers when uploading.
      source: "/fb/:path*",
      headers: [{ key: "Access-Control-Allow-Origin", value: "*" }],
    }, {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        // HTTPS only, on every subdomain too, and eligible for the browsers' built-in HTTPS list (hstspreload.org).
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        // Content Security Policy in report-only mode: nothing is blocked yet; browsers report what
        // would be, to /api/csp-report/ (see Admin → My sign-in security). Switch to enforcing once clean.
        { key: "Content-Security-Policy-Report-Only", value: "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://connect.facebook.net https://analytics.tiktok.com https://sc-static.net https://va.vercel-scripts.com https://vercel.live; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; media-src 'self' blob: https:; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://www.google.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://*.doubleclick.net https://*.facebook.com https://*.facebook.net https://analytics.tiktok.com https://*.snapchat.com https://vitals.vercel-insights.com https://vercel.live wss://*.daily.co https://*.daily.co https://*.whereby.com; frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://www.tiktok.com https://player.vimeo.com https://*.daily.co https://*.whereby.com https://epayment.areeba.com https://www.facebook.com https://vercel.live https://td.doubleclick.net https://www.googletagmanager.com; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self' https://epayment.areeba.com; frame-ancestors 'self'; report-uri /api/csp-report/" },
        { key: "Permissions-Policy", value: 'camera=(self "https://*.daily.co" "https://*.whereby.com"), microphone=(self "https://*.daily.co" "https://*.whereby.com"), display-capture=(self "https://*.daily.co" "https://*.whereby.com"), geolocation=(self), payment=(self)' },
      ],
    }];
  },
  experimental: {
    serverActions: { bodySizeLimit: "8mb" }, // admin image uploads
  },
};

export default nextConfig;
