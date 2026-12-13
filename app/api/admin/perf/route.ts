import { NextResponse } from "next/server";
import { adminGuard } from "@/lib/admin-auth";

// Admin-only timing check: how long the building blocks of a page take on this server instance.
export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  const out: Record<string, number | string> = { region: process.env.VERCEL_REGION ?? "?" };
  const t = async (name: string, fn: () => Promise<unknown>) => { const s = performance.now(); try { await fn(); } catch (e) { out[name + ":err"] = String(e).slice(0, 80); } out[name] = Math.round(performance.now() - s); };
  const { db } = await import("@/lib/db");
  out.dbHost = (() => { try { return new URL(process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL ?? "").host; } catch { return "?"; } })();
  try { out.dbInfo = String(await db.cmd(["INFO", "server"])).replace(/\r/g, "").split("\n").filter((l) => /region|zone|cloud|os:|version|uptime|tcp_port/i.test(l)).join(" | ").slice(0, 400); } catch (e) { out.dbInfo = String(e).slice(0, 120); }
  await t("db ping 1", () => db.cmd(["PING"]));
  await t("db ping 2", () => db.cmd(["PING"]));
  await t("db ping 3", () => db.cmd(["PING"]));
  const cat = await import("@/lib/catalog");
  await t("getIndex", () => cat.getIndex());
  await t("getIndex again", () => cat.getIndex());
  const pr = await import("@/lib/pricing");
  await t("liveProducts", () => pr.liveProducts());
  (globalThis as unknown as { __live?: unknown }).__live = undefined;
  await t("liveProducts rebuild", () => pr.liveProducts());
  out.liveParts = JSON.stringify((globalThis as unknown as { __liveT?: object }).__liveT ?? {});
  await t("priceMatches", async () => (await import("@/lib/price-match")).priceMatches());
  await t("ratingMap", async () => (await import("@/lib/growth-store")).ratingMap());
  const ls = await import("@/lib/listing");
  await t("liveCards", () => ls.liveCards());
  const st = await import("@/lib/site-store");
  await t("getSettings", () => st.getSettings());
  await t("getTaxonomy", () => cat.getTaxonomy());
  await t("getGrowth", async () => (await import("@/lib/growth-store")).getGrowth());
  await t("getLanding", () => st.getLanding());
  await t("liveNav", async () => (await import("@/lib/live-nav")).liveNav());
  await t("promoCtx", async () => (await import("@/lib/promo-ctx")).promoCtx());
  await t("anthropicKey", async () => (await import("@/lib/extras")).anthropicKey());
  await t("checkoutMethods", async () => (await import("@/lib/payments")).checkoutMethods());
  await t("getLabels", () => st.getLabels());
  await t("launchOfferItems", async () => (await import("@/lib/launch-offer")).launchOfferItems());
  await t("cardsFor favorite", () => ls.cardsFor({ kind: "tag", value: "favorite" }, 12, "featured"));
  await t("getProductDetail", async () => cat.getProductDetail((await cat.getIndex()).all[0].id));
  return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
}
