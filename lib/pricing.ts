import { shopCode } from "@/lib/shop-codes";
import "server-only";

// Live shop prices (automatic sales applied) and the authoritative cart quote.

import { shopImg } from "@/lib/img-server";
import { db } from "@/lib/db";
import { MARKET } from "@/lib/market-mode";
import { normPhone } from "@/lib/wa";
import type { Every } from "@/lib/every";
import { getIndex } from "@/lib/catalog";
import type { ProductLite } from "@/lib/data/catalog";
import { inScope, isLive, quote, salePrice, storeDiscounts, type Promotions, type QuoteLine, type Settings } from "@/lib/site";
import { getPromotions, getRoutine, getSettings, getSourcing, getLabels, getVisibility, inHiddenLine } from "@/lib/site-store";
import { labelIds } from "@/lib/labels";
import { priceMatches } from "@/lib/price-match";
import { floorPrice, getMargins } from "@/lib/margins";
import { shipInfo } from "@/lib/sourcing";
import { collectionsFor } from "@/lib/import/collection-map";
import { bucketKey, nameTokens, sameNames, stepOf, type Growth } from "@/lib/growth";
import { getGrowth, getVoucher, ratingMap, voucherRule } from "@/lib/growth-store";
import type { ProductSnap, ServerQuote } from "@/lib/store";

const g = globalThis as unknown as { __live?: { key: string; list: ProductLite[]; byId: Map<string, ProductLite>; dupOf: Map<string, string> } };

/** Same product in two catalogs → keep one listing (in stock first, then the preferred catalog or the cheapest). */
/** Same product listed from several catalogs: groups of 2+ (brand + size, same name, different source). */
function groupDuplicates(list: ProductLite[]): ProductLite[][] {
  // Group by brand + size, then cluster names that are the same (allowing small spelling differences).
  const buckets = new Map<string, ProductLite[]>();
  for (const p of list) {
    const k = bucketKey(p);
    const arr = buckets.get(k);
    arr ? arr.push(p) : buckets.set(k, [p]);
  }
  const groups: ProductLite[][] = [];
  for (const arr of buckets.values()) {
    if (arr.length < 2 || new Set(arr.map((p) => p.source)).size < 2) continue;
    const toks = arr.map((p) => nameTokens(p));
    const used = new Set<number>();
    for (let i = 0; i < arr.length; i++) {
      if (used.has(i) || toks[i].join(" ").length < 3) continue;
      const g = [arr[i]];
      for (let j = i + 1; j < arr.length; j++) if (!used.has(j) && arr[j].source !== arr[i].source && sameNames(toks[i], toks[j])) (g.push(arr[j]), used.add(j));
      if (g.length > 1) groups.push(g);
    }
  }
  return groups;
}

/** Duplicate groups as product ids, for the price check: a competitor price found on one copy
 *  (e.g. the Skin Society import, which has a barcode) applies to the copy the shop shows. */
export async function duplicateIdGroups(): Promise<string[][]> {
  const [idx, growth] = await Promise.all([getIndex(), getGrowth()]);
  if (!growth.dedupe.enabled) return [];
  return groupDuplicates(idx.all.filter((p) => p.status === "active")).map((g) => g.map((p) => p.id));
}

function mergeDuplicates(list: ProductLite[], prefer: Growth["dedupe"]["prefer"], preferLocal = true) {
  const groups = groupDuplicates(list);
  const drop = new Set<string>();
  const dupOf = new Map<string, string>(); // dropped slug → kept slug
  for (const arr of groups) {
    // In stock first, then local stock over international drop shipping, then the preferred catalog or the cheapest.
    const score = (p: ProductLite) => (p.inStock ? 0 : 1e6) + (preferLocal && p.origin === "international" ? 5e5 : 0) + (prefer !== "cheapest" && p.source === prefer ? 0 : prefer !== "cheapest" ? 1e5 : 0) + p.price - (p.image ? 0.001 : 0);
    const keep = arr.reduce((a, b) => (score(b) < score(a) ? b : a));
    for (const p of arr) if (p.source !== keep.source) (drop.add(p.id), p.slug !== keep.slug && dupOf.set(p.slug, keep.slug));
  }
  // Only drop a page when every one of its variants is a duplicate.
  const bySlug = new Map<string, ProductLite[]>();
  for (const p of list) (bySlug.get(p.slug) ?? bySlug.set(p.slug, []).get(p.slug)!).push(p);
  const keptSlugs = new Set([...bySlug.entries()].filter(([, vs]) => vs.some((v) => !drop.has(v.id))).map(([s]) => s));
  for (const s of [...dupOf.keys()]) if (keptSlugs.has(s)) dupOf.delete(s);
  return { list: list.filter((p) => !drop.has(p.id)), dupOf };
}

/** Active products with automatic sale prices applied. Cached until the catalog or promotions change. */
const SUPPLIER_LABELS = new Set(["neovitale"]);
export async function liveProducts() {
  const t0 = performance.now();
  const [idx, promos, vis, growth, ratings, sourcing, pm, margins, labels] = await Promise.all([getIndex(), getPromotions(), getVisibility(), getGrowth(), ratingMap(), getSourcing(), priceMatches(), getMargins(), getLabels()]);
  const pmOn = growth.priceMatch.enabled;
  const auto = storeDiscounts(promos).filter((d) => !d.code && d.minSubtotal === 0 && isLive(d));
  // Re-evaluate at least every minute so scheduled sales start and stop on time.
  const key = `${idx.ver}|pm${pmOn ? pm.ver : 'off'}${growth.priceMatch.badge ? 'b' : ''}|${JSON.stringify(auto)}|${JSON.stringify(vis)}|${JSON.stringify(growth.dedupe)}|${JSON.stringify(sourcing)}|${JSON.stringify(margins)}|${JSON.stringify(labels)}|${ratings.size}:${[...ratings.values()].reduce((s, r) => s + r.count * r.avg, 0)}|${Math.floor(Date.now() / 60000)}`;
  if (g.__live?.key === key) return g.__live;
  const t1 = performance.now();
  const hiddenSrc = new Set(vis.hiddenSources.map((x) => x.toLowerCase()));
  const hiddenBrand = new Set(vis.hiddenBrands.map((x) => x.toLowerCase()));
  const hiddenCat = new Set(vis.hiddenCategories);
  // In-clinic treatments (laser hair removal…) can't be bought online; they stay in the admin only.
  // Sports Nutrition (owner, 16 Dec 2026): every product in it shows, even from a brand or source hidden in Admin → Visibility.
  const sportsItem = (p: ProductLite) => !!p.collections?.some((c) => c.toLowerCase().startsWith("sports-nutrition"));
  const shown = (p: ProductLite) => p.brand !== "SuperYou Clinic" && ((!hiddenBrand.has(p.brand.toLowerCase()) && !hiddenSrc.has((p.source || "manual").toLowerCase())) || sportsItem(p)) && !hiddenCat.has(p.category) && !inHiddenLine(p, vis.hiddenLines);
  const nowMs = Date.now();
  let list = idx.all.filter((p) => p.status === "active" && shown(p)).map((p) => {
    const r = ratings.get(p.slug);
    const ship = shipInfo(p.source, sourcing);
    // Imported catalogs join the same menu collections as local stock (Make Up › Eyes › Mascara…).
    const cols = ship.origin === "international" && !p.collections?.length ? collectionsFor(p.name) : undefined;
    const lab = labelIds(labels, { ...p, collections: cols?.length ? cols : p.collections }, nowMs);
    // Sports Nutrition (owner's decision, 16 Dec 2026): sold-out items stay orderable and show as available.
    const sportsAvail = !p.inStock && !!p.collections?.some((c) => c.toLowerCase().startsWith("sports-nutrition"));
    const q: ProductLite = { ...p, ...(sportsAvail ? { inStock: true } : {}), ...(r ? { rating: r.avg, reviewCount: r.count } : {}), ...(cols?.length ? { collections: cols } : {}), ...(lab.length ? { labels: lab } : {}), origin: ship.origin, shipFrom: ship.country, daysMin: ship.daysMin, daysMax: ship.daysMax };
    let s = auto.length ? salePrice(q, auto) : null;
    // Minimum margin (Admin → Margins): a sale stops at cost + the floor; no sale at all when the floor is above our price.
    const floor = floorPrice(q, margins);
    if (s?.rule && floor !== undefined && s.price < floor) s = floor < q.price - 0.005 ? { ...s, price: floor } : null;
    const sold: ProductLite = s?.rule ? { ...q, price: s.price, compareAt: s.compareAt, ...(s.rule.id.startsWith("bf") ? { bf: true } : {}) } : q;
    // Price guarantee: a competitor sells it for less → match it (never below cost + margin).
    const m = pmOn ? pm.map.get(p.id) : undefined;
    // Shops we buy from are never named to customers (also for checks stored before this rule).
    const ok = (s: string, show: boolean) => show && !SUPPLIER_LABELS.has(s.toLowerCase());
    // Other shops are shown as 3-letter codes (owner, 10 Dec 2026), never by full name.
    const named = (all?: [string, number, boolean][]) => all?.map(([s, t, show]) => [ok(s, show) ? shopCode(s) : "", t] as [string, number]);
    const mp = m ? Math.max(m.p, floor ?? 0) : 0;
    if (m && mp < sold.price - 0.005) return { ...sold, price: mp, matchWas: sold.price, matchVs: m.t, ...(growth.priceMatch.badge ? { match: ok(m.s, m.show) ? shopCode(m.s) : "", shops: named(m.all), beat: m.beat ?? "full" } : {}) };
    // The nightly check compares with our catalogue price; the claim is decided here, against the price
    // the customer actually sees now (Black Friday and other sales included).
    const badge = pmOn && growth.priceMatch.badge;
    if (m) {
      // A sale already took us to (or below) the SuperPrice: if that beats the cheapest shop, say so.
      if (badge && sold.price <= m.t + 0.005) return { ...sold, cmpVs: m.t, cmpShop: ok(m.s, m.show) ? shopCode(m.s) : "", shops: named(m.all), beat: "none" as const };
      return badge ? { ...sold, pmLose: true } : sold;
    }
    const c = badge ? pm.cmp.get(p.id) : undefined;
    if (c && c.t >= sold.price - 0.005) return { ...sold, cmpVs: c.t, cmpShop: ok(c.s, c.show) ? shopCode(c.s) : "", shops: named(c.all), beat: "none" as const };
    // A shop is cheaper than what we sell it for now: no "best price" claim on this product.
    if (c) return { ...sold, pmLose: true };
    return sold;
  });
  // Admin → Margins: a brand's own auto-replenish (Subscribe & save) %.
  const subBrand = margins.subPct ?? {};
  if (Object.keys(subBrand).length) list = list.map((p) => { const v = subBrand[p.brand.toLowerCase()]; return v === undefined ? p : { ...p, subPct: v }; });
  const t2 = performance.now();
  let dupOf = new Map<string, string>();
  if (growth.dedupe.enabled) ({ list, dupOf } = mergeDuplicates(list, growth.dedupe.prefer, sourcing.preferLocal));
  g.__live = { key, list, byId: new Map(list.map((p) => [p.id, p])), dupOf };
  // Timings of the last rebuild (Admin timing check).
  (globalThis as unknown as { __liveT?: object }).__liveT = { reads: Math.round(t1 - t0), prices: Math.round(t2 - t1), dedupe: Math.round(performance.now() - t2), n: list.length };
  return g.__live;
}

const snapOf = (p: ProductLite): ProductSnap => ({
  id: p.id, slug: p.slug, name: p.name, brand: p.brand, price: p.price, compareAt: p.compareAt, size: p.size,
  variant: p.variant, image: shopImg(p.image), match: p.match, matchWas: p.matchWas, matchVs: p.matchVs, shape: p.shape, color: p.color, inStock: p.inStock,
  origin: p.origin, shipFrom: p.shipFrom, daysMin: p.daysMin, daysMax: p.daysMax,
});

/** Has this phone already ordered in the app? (orders.ts adds it when an app order is placed) */
export async function appOrdered(phone: string) {
  return !!(await db.cmd<number>(["SISMEMBER", "app:ordered", normPhone(phone)]).catch(() => 0));
}

export type QuoteInput = { items: { productId: string; qty: number; every?: Every }[]; code?: string; zone?: string; giftCard?: string; subscriptionId?: string; noSuperPrice?: boolean; phone?: string; whatsapp?: string; prime?: "trial" | "join" | "year"; channel?: "app" };

export async function serverQuote(input: QuoteInput): Promise<ServerQuote & { _lines: (QuoteLine & { available: boolean })[]; _promos: Promotions; _settings: Settings }> {
  const [live, basePromos, settings, idx, growth, routine, margins] = await Promise.all([liveProducts(), getPromotions(), getSettings(), getIndex(), getGrowth(), getRoutine(), getMargins()]);
  const promos: Promotions = { discounts: [...storeDiscounts(basePromos)], gifts: [...basePromos.gifts] };
  // App welcome: X% off the customer's first order placed in the app, applied automatically (no code).
  // Known by phone; items already on sale and SuperPrice items are not discounted again.
  if (input.channel === "app" && growth.apps.firstPct > 0 && input.phone && !input.subscriptionId && !(await appOrdered(input.phone)))
    promos.discounts.push({ id: "app-first", name: `App welcome: ${growth.apps.firstPct}% off your first app order`, enabled: true, type: "percent", value: growth.apps.firstPct, scope: { kind: "all", values: [] }, exclude: { kind: "all", values: [] }, code: "", minSubtotal: 0.01, startsAt: "", endsAt: "", stack: false, usageLimit: 0, used: 0 });
  // Christmas card code (Admin → Christmas mode): % off over a minimum while Christmas mode runs. Works on sale
  // items too; like every discount, each item's share stops at its minimum-margin price (Admin → Margins).
  let voucherCardError: string | undefined;
  let cardSamples: { code: string; minSubtotal: number } | undefined; // Christmas card code, freebies reward: one free sample per product
  if (input.code && !input.subscriptionId) {
    const xc = (await (await import("@/lib/xmas-store")).xmasPublic().catch(() => null))?.card;
    let cardUsed = false;
    if (xc && xc.code.toLowerCase() === input.code.trim().toLowerCase() && input.phone) {
      // One order per WhatsApp number with the Christmas card code.
      const { normPhone } = await import("@/lib/wa");
      const { getOrder } = await import("@/lib/orders");
      const ids = await (await import("@/lib/growth-store")).orderIdsByPhone(normPhone(input.phone) || input.phone, 20).catch(() => [] as string[]);
      const prev = await Promise.all(ids.map((id) => getOrder(id).catch(() => null)));
      cardUsed = prev.some((o) => o && !["cancelled", "payment_failed"].includes(o.status) && (o.code || "").toLowerCase() === xc.code.toLowerCase());
    }
    if (cardUsed) voucherCardError = `You've already used ${xc!.code} (one order per WhatsApp number).`;
    else if (xc && xc.code.toLowerCase() === input.code.trim().toLowerCase() && (xc.reward ?? "samples") === "samples") cardSamples = xc;
    else if (xc && xc.code.toLowerCase() === input.code.trim().toLowerCase())
      promos.discounts.push({ id: "xmas-card", name: "Christmas card discount", enabled: true, type: "percent", value: xc.percent, scope: { kind: "all", values: [] }, exclude: { kind: "all", values: [] }, code: xc.code, minSubtotal: xc.minSubtotal, startsAt: "", endsAt: xc.endsAt ? `${xc.endsAt}T21:59:59Z` : "", stack: true, usageLimit: 0, used: 0 });
  }
  // Personal codes (welcome pop-up, club rewards, birthdays) become a one-off coupon rule.
  let voucherError: string | undefined;
  let scanSamples: string | undefined; // SuperScan free-samples code
  let xmasSamples: string | undefined; // Christmas gift hunt: one free sample per product
  let ref: Awaited<ReturnType<typeof import("@/lib/growth-store").memberByRef>> = null;
  // WhatsApp price launch offer: one order at cost + margin on every product (code sent to WhatsApp).
  const wap = await import("@/lib/waprice");
  let waOn: { margin: number; code: string } | null = null;
  if (input.code && wap.isWaCode(input.code) && !input.subscriptionId) {
    const chk = await wap.checkCode(input.code, input.phone);
    if ("error" in chk) voucherError = chk.error;
    else waOn = { margin: chk.cfg.marginPct, code: chk.rec.code };
  }
  // SuperPrice code from a "Found it cheaper?" check: one product at the checked price.
  const spc = await import("@/lib/superprice-claim");
  let spClaim: Awaited<ReturnType<typeof spc.getClaim>> = null;
  if (input.code && spc.isSpCode(input.code) && !input.subscriptionId) {
    const chk = await spc.checkClaim(input.code, input.phone);
    if ("error" in chk) voucherError = chk.error;
    else spClaim = chk;
  }
  if (input.code && !wap.isWaCode(input.code) && !spc.isSpCode(input.code) && !promos.discounts.some((d) => d.code && d.code.toLowerCase() === input.code!.trim().toLowerCase())) {
    ref = /^REF-/i.test(input.code.trim()) && growth.club.enabled && growth.club.referral.enabled ? await (await import("@/lib/growth-store")).memberByRef(input.code) : null;
    const v = ref ? null : await getVoucher(input.code);
    const inf = ref || v ? null : await (await import("@/lib/influencers")).getInfluencer(input.code);
    if (inf?.active && inf.percentOff > 0) {
      // Influencer code: a one-off % off rule, recognised like any coupon.
      promos.discounts.push({ id: `inf-${inf.code}`, name: `${inf.code}: ${inf.percentOff}% off (with ${inf.name.split(" ")[0]})`, enabled: true, type: "percent", value: inf.percentOff, scope: { kind: "all", values: [] }, exclude: { kind: "all", values: [] }, code: inf.code, minSubtotal: inf.minSubtotal, startsAt: "", endsAt: "", stack: true, usageLimit: 0, used: 0 });
    } else if (inf && !inf.active) voucherError = "This code has ended";
    if (v && v.kind === "scan") {
      // SuperScan free samples: nothing off the price, a samples line added to a first order.
      if (v.used) voucherError = "This code has already been used";
      else if (Date.parse(v.expires) < Date.now()) voucherError = "This code has expired";
      else if (input.phone && (await (await import("@/lib/growth-store")).orderIdsByPhone(input.phone, 1).catch(() => [] as string[])).length) voucherError = "SuperScan samples are for first orders only";
      else scanSamples = v.code;
    } else if (v && v.kind === "xmas" && input.phone && !(await (async () => { const { normPhone } = await import("@/lib/wa"); return [input.phone, input.whatsapp].some((n) => !!n && normPhone(n) === v.owner); })())) {
      // A Christmas gift code works only with the WhatsApp number it was sent to.
      voucherError = "This Christmas code belongs to another WhatsApp number. Use the number we sent it to.";
    } else if (v && v.kind === "xmas" && v.percent === 0 && v.amount === 0) {
      // Christmas gift hunt, samples reward: nothing off the price; checkout adds one sample per product bought.
      if (v.used) voucherError = "This Christmas gift has already been used";
      else if (Date.parse(v.expires) < Date.now()) voucherError = "This code has expired";
      else xmasSamples = v.code;
    } else if (v) {
      const rule = voucherRule(v);
      if ("error" in rule) voucherError = rule.error;
      else promos.discounts.push(rule);
    }
  }
  // Free samples: an always-on gift choice.
  if (growth.samples.enabled && growth.samples.skus.length)
    promos.gifts.push({ id: "samples", name: growth.samples.title, enabled: true, minSubtotal: Math.max(0.01, growth.samples.minSubtotal), scope: { kind: "all", values: [] }, choices: growth.samples.skus, pick: growth.samples.pick, startsAt: "", endsAt: "", showProgress: growth.samples.minSubtotal > 0 });
  const pmCfg = growth.priceMatch;
  // A % off some lines, each line's share stopping at its minimum-margin price (Admin → Margins).
  const capped = (ls: { price: number; qty: number; floor?: number }[], pct: number) =>
    ls.reduce((a, l) => a + Math.min((l.price * pct) / 100, l.floor !== undefined ? Math.max(0, l.price - l.floor) : l.price) * l.qty, 0);
  // A subscription's earned % (looked up once): a subscriber keeps the SuperPrice when it is lower than
  // the subscription price, and gets the subscription % otherwise (never both, never more than either).
  const subPricing = growth.subscribe.enabled && input.subscriptionId ? await (await import("@/lib/subscriptions")).subscriptionPricing(input.subscriptionId).catch(() => null) : null;
  // Marketplace copy: a cart id "<productId>~<sellerId>" is that seller's offer (its own price and stock,
  // no SuperPrice, no margin floor: the seller sets the price).
  const mk = MARKET ? await import("@/lib/market") : null;
  const mkOffers = new Map(mk ? await Promise.all(input.items.filter((i) => i.productId.includes(mk.VSEP)).map(async (i) => [i.productId, await mk.resolveOffer(i.productId)] as const)) : []);
  const lines = input.items.map(({ productId, qty }) => {
    const off = mkOffers.get(productId);
    const offBase = off ? live.byId.get(off.productId) : undefined;
    const live0 = off ? (offBase ? { ...offBase, price: off.price, inStock: offBase.status === "active" && off.stock > 0 && off.price > 0, compareAt: undefined, match: undefined, matchWas: undefined, matchVs: undefined } : undefined) : live.byId.get(productId);
    // SuperPrice is off when the customer already used it today, or (subscriptions) when the
    // subscription price is lower anyway.
    const linePct = subPricing?.pct ? live0?.subPct ?? subPricing.pct : 0; // earned: the brand's own % if set
    const subBetter = !!input.subscriptionId && !!live0?.matchWas && live0.matchWas * (1 - linePct / 100) < live0.price - 0.005;
    const spOff = !!live0?.matchWas && (input.noSuperPrice || subBetter);
    let p = live0 && spOff ? { ...live0, price: live0.matchWas!, match: undefined, matchWas: undefined, matchVs: undefined } : live0;
    // Over the unit limit: only the units above it go back to the regular price (blended per unit, rounded down for the customer).
    if (p?.matchWas && qty > pmCfg.maxUnits) p = { ...p, price: Math.floor(((p.price * pmCfg.maxUnits + p.matchWas * (qty - pmCfg.maxUnits)) / qty) * 100) / 100 };
    const base = idx.byId.get(off ? off.productId : productId);
    return p && base
      ? { productId, superPrice: !!p.matchWas, spLimit: !!p.matchWas && qty > pmCfg.maxUnits ? pmCfg.maxUnits : undefined, match: p.match, matchWas: p.matchWas, matchVs: p.matchVs, name: p.name, variant: base.variant ?? base.size, price: p.price, basePrice: off ? off.price : base.price, qty, category: p.category, feedCategory: p.feedCategory, brand: p.brand, concerns: p.concerns, tags: p.tags, sku: p.sku, available: p.inStock, compareAt: p.compareAt, floor: off ? undefined : floorPrice(base, margins) }
      : null;
  });
  const ok = lines.filter((l): l is NonNullable<typeof l> => !!l && l.available);
  const q = quote(ok, promos, settings, { code: ref || scanSamples || xmasSamples || cardSamples || wap.isWaCode(input.code) || spc.isSpCode(input.code) ? undefined : input.code, zone: input.zone });
  if (voucherError || voucherCardError) q.couponError = voucherError || voucherCardError;
  if (scanSamples) q.discounts.push({ name: "SuperScan: free samples", code: scanSamples, amount: 0 });
  if (cardSamples) {
    const n = ok.reduce((a, l) => a + l.qty, 0);
    const short = cardSamples.minSubtotal - q.subtotal;
    if (short > 0.005) q.couponError = `Add $${short.toFixed(2)} more to get your free Christmas samples (orders over $${cardSamples.minSubtotal}).`;
    else q.discounts.push({ name: `Christmas card: ${n} free Christmas sample${n === 1 ? "" : "s"} (one per product)`, code: cardSamples.code, amount: 0 });
  }
  if (xmasSamples) {
    const n = ok.reduce((a, l) => a + l.qty, 0);
    q.discounts.push({ name: `Christmas gift: ${n} free sample${n === 1 ? "" : "s"} (one per product)`, code: xmasSamples, amount: 0 });
  }
  if (waOn) {
    // Every product with a known cost goes to cost + margin; automatic cart discounts count towards it,
    // so the order never goes under the margin. Products without a known cost keep their price.
    const target = ok.reduce((a, l) => { const t = wap.waTarget(idx.byId.get(l.productId)?.cost, waOn!.margin); return a + (t !== undefined && t < l.price ? (l.price - t) * l.qty : 0); }, 0);
    const amount = +Math.max(0, Math.min(q.subtotal - q.discountTotal, target - q.discountTotal)).toFixed(2);
    if (amount > 0) {
      q.discounts.push({ name: "WhatsApp price (first order)", code: waOn.code, amount });
      q.discountTotal = +(q.discountTotal + amount).toFixed(2);
    }
    const { deliveryFor } = await import("@/lib/site");
    q.delivery = deliveryFor(settings, q.subtotal - q.discountTotal, input.zone);
    q.total = +(q.subtotal - q.discountTotal + q.delivery).toFixed(2);
  }
  if (spClaim && !waOn) {
    const spSlug = idx.byId.get(spClaim.productId)?.slug;
    const line = ok.find((l) => l.productId === spClaim!.productId) ?? (spSlug ? ok.find((l) => idx.byId.get(l.productId)?.slug === spSlug) : undefined);
    if (!line) q.couponError = `This SuperPrice code is for ${spClaim.name}. Add it to your bag to use it.`;
    else {
      const amount = +Math.min((line.price - spClaim.price) * Math.min(line.qty, spClaim.maxUnits), q.subtotal - q.discountTotal).toFixed(2);
      if (amount > 0) {
        q.discounts.push({ name: `SuperPrice: ${spClaim.name} at $${spClaim.price.toFixed(2)}`, code: spClaim.code, amount });
        q.discountTotal = +(q.discountTotal + amount).toFixed(2);
        const { deliveryFor } = await import("@/lib/site");
        q.delivery = deliveryFor(settings, q.subtotal - q.discountTotal, input.zone);
        q.total = +(q.subtotal - q.discountTotal + q.delivery).toFixed(2);
      }
      if (spClaim.gift && (spClaim.gift.points || spClaim.gift.samples)) q.discounts.push({ name: `SuperPrice gift: ${spc.giftText(spClaim.gift)}`, amount: 0 });
    }
  }
  // Referral code: a fixed amount off the friend's first order (checked again at checkout).
  if (ref && !waOn) {
    const r = growth.club.referral;
    if (q.subtotal < r.friendMinSubtotal) q.couponError = `Spend at least $${r.friendMinSubtotal} to use this code`;
    else {
      const amount = +Math.min(r.friendAmount, q.subtotal - q.discountTotal).toFixed(2);
      q.discounts.push({ name: `Friend of ${ref.name.split(" ")[0]}: $${r.friendAmount} off your first order`, code: input.code!.trim().toUpperCase(), amount });
      q.discountTotal = +(q.discountTotal + amount).toFixed(2);
      const { deliveryFor } = await import("@/lib/site");
      q.delivery = deliveryFor(settings, q.subtotal - q.discountTotal, input.zone);
      q.total = +(q.subtotal - q.discountTotal + q.delivery).toFixed(2);
    }
  }
  // Club early access: members at or above the set tier get scheduled sales (no code, no minimum) a set
  // number of hours before they start, at checkout. Never stacked on a lower price, never below the floor.
  if (!waOn && growth.club.enabled && growth.club.early?.enabled && input.phone && !input.subscriptionId) {
    const now = Date.now();
    const ahead = growth.club.early.hours * 3600e3;
    const soon = storeDiscounts(basePromos)
      .filter((d) => d.enabled && !d.code && d.minSubtotal === 0 && !!d.startsAt && Date.parse(d.startsAt) > now && Date.parse(d.startsAt) - now <= ahead && (!d.endsAt || Date.parse(d.endsAt) > now))
      .map((d) => ({ ...d, startsAt: "" }));
    const tierOk = soon.length ? await earlyTier(input.phone, growth) : null;
    if (tierOk) {
      let amount = 0;
      const names = new Set<string>();
      for (const l of ok) {
        const base = idx.byId.get(l.productId);
        if (!base) continue;
        const s = salePrice({ ...base, price: l.basePrice }, soon);
        if (!s.rule) continue;
        const early = Math.max(s.price, l.floor ?? 0);
        if (early < l.price - 0.005) (amount += (l.price - early) * l.qty, names.add(s.rule.name));
      }
      amount = +Math.min(amount, q.subtotal - q.discountTotal).toFixed(2);
      if (amount > 0) {
        q.discounts.push({ name: `${tierOk} early access${names.size === 1 ? `: ${[...names][0]}` : ""}`, amount });
        q.discountTotal = +(q.discountTotal + amount).toFixed(2);
        const { deliveryFor } = await import("@/lib/site");
        q.delivery = deliveryFor(settings, q.subtotal - q.discountTotal, input.zone);
        q.total = +(q.subtotal - q.discountTotal + q.delivery).toFixed(2);
      }
    }
  }
  // Routine bundle: items covering N different routine steps get an extra % off.
  let routineSteps: string[] = [];
  if (growth.bundles.enabled && !waOn) {
    const steps = new Map<string, number>();
    for (const l of ok) {
      const s = stepOf({ name: l.name, category: l.category }, routine.steps);
      if (s) steps.set(s, (steps.get(s) ?? 0) + l.price * l.qty);
    }
    routineSteps = [...steps.keys()];
    if (steps.size >= growth.bundles.minSteps) {
      const spend = [...steps.values()].reduce((a, b) => a + b, 0);
      const amount = +Math.min(q.subtotal - q.discountTotal, (spend * growth.bundles.percent) / 100).toFixed(2);
      if (amount > 0) {
        q.discounts.push({ name: `Routine set: ${growth.bundles.percent}% off ${steps.size} steps`, amount });
        q.discountTotal = +(q.discountTotal + amount).toFixed(2);
        const { deliveryFor } = await import("@/lib/site");
        q.delivery = deliveryFor(settings, q.subtotal - q.discountTotal, input.zone);
        q.total = +(q.subtotal - q.discountTotal + q.delivery).toFixed(2);
      }
    }
  }
  // Subscribe & save. A new subscription pays full price: the % is EARNED after a number of delivered
  // orders (then it applies to every order, plus a one-off rebate on the orders already paid). Only a
  // subscription's own orders get it; older subscriptions keep their discount.
  if (growth.subscribe.enabled && input.subscriptionId) {
    const sp = await (await import("@/lib/subscriptions")).subscriptionPricing(input.subscriptionId);
    if (sp) {
      // Each line at its brand's auto-replenish % (Admin → Margins), else the subscription's earned %.
      const pcts = new Set<number>();
      const raw = sp.pct > 0 ? ok.filter((l) => !l.superPrice).reduce((a, l) => { const pc = live.byId.get(l.productId)?.subPct ?? sp.pct; if (pc > 0) pcts.add(pc); return a + capped([l], pc); }, 0) : 0;
      const amount = +Math.min(q.subtotal - q.discountTotal, raw).toFixed(2);
      if (sp.pct > 0 && amount > 0) {
        q.discounts.push({ name: pcts.size === 1 ? `Subscribe & save (−${[...pcts][0]}%)` : "Subscribe & save", amount });
        q.discountTotal = +(q.discountTotal + amount).toFixed(2);
      }
      const rebate = +Math.min(sp.rebate, q.subtotal - q.discountTotal).toFixed(2);
      if (rebate > 0) {
        q.discounts.push({ name: "Subscription rebate (earned on past orders)", amount: rebate });
        q.discountTotal = +(q.discountTotal + rebate).toFixed(2);
      }
      const { deliveryFor } = await import("@/lib/site");
      q.delivery = sp.freeShip ? 0 : deliveryFor(settings, q.subtotal - q.discountTotal, input.zone);
      q.total = +(q.subtotal - q.discountTotal + q.delivery).toFixed(2);
    }
  }
  // Subscribe & save campaign, on the order that starts a plan: a first-order % on the subscribed
  // items (SuperPrice items excluded) and free delivery.
  const { subPromoLive } = await import("@/lib/growth");
  if (!waOn && growth.subscribe.enabled && !input.subscriptionId && subPromoLive(growth) && input.items.some((i) => i.every)) {
    const pr = growth.subscribe.promo!;
    const subIds = new Set(input.items.filter((i) => i.every).map((i) => i.productId));
    const amount = +Math.min(q.subtotal - q.discountTotal, capped(ok.filter((l) => subIds.has(l.productId) && !l.superPrice), pr.firstPct ?? 0)).toFixed(2);
    if (amount > 0) {
      q.discounts.push({ name: `Subscribe & save: ${pr.firstPct}% off today`, amount });
      q.discountTotal = +(q.discountTotal + amount).toFixed(2);
    }
    if (pr.freeDelivery) q.delivery = 0;
    q.total = +(q.subtotal - q.discountTotal + q.delivery).toFixed(2);
  }
  // Bulk buy: 2 to maxUnits of the same product (not subscribed, not SuperPrice), paid now, get the
  // Subscribe & save 3-month %, never below cost + the minimum margin. At most maxUnits discounted units
  // per product per customer a day.
  const bulkInfo = new Map<string, { units: number; pct: number; saving: number; left: number; business?: string }>();
  // Authorized bulk buyers (Admin › Bulk buyers) get their own %, minimum and daily cap.
  const buyer = !input.subscriptionId ? await (await import("@/lib/bulk")).getBulkBuyer(input.phone) : null;
  if (!waOn && (growth.bulk.enabled || buyer) && !input.subscriptionId) {
    const { bulkPct } = await import("@/lib/growth");
    const pct0 = buyer && buyer.pct > 0 ? buyer.pct : bulkPct(growth);
    const cap = buyer ? (buyer.maxUnits > 0 ? buyer.maxUnits : Infinity) : growth.bulk.maxUnits;
    const minQ = buyer ? Math.max(1, buyer.minQty || 1) : 2;
    const subIds = new Set(input.items.filter((i) => i.every).map((i) => i.productId));
    const { getBulkUsed } = await import("@/lib/bulk");
    let total = 0, count = 0;
    for (const l of ok) {
      if (l.qty < minQ || subIds.has(l.productId) || l.superPrice) continue;
      const used = input.phone && cap !== Infinity ? await getBulkUsed(input.phone, l.productId) : 0;
      const left = cap === Infinity ? 999 : Math.max(0, cap - used);
      const units = Math.min(l.qty, left);
      if (units < minQ && used === 0) continue;
      if (units <= 0) { bulkInfo.set(l.productId, { units: 0, pct: 0, saving: 0, left: 0 }); continue; }
      const cost = idx.byId.get(l.productId)?.cost ?? 0;
      const floor = Math.max(cost > 0 ? cost * (1 + growth.priceMatch.marginPct / 100) : 0, l.floor ?? 0);
      const pct = floor > 0 ? Math.max(0, Math.min(pct0, (1 - floor / l.price) * 100)) : pct0;
      const saving = +((l.price * units * pct) / 100).toFixed(2);
      if (saving <= 0) continue;
      bulkInfo.set(l.productId, { units, pct: Math.round(pct * 10) / 10, saving, left, ...(buyer ? { business: buyer.company || buyer.name } : {}) });
      total += saving; count += units;
    }
    if (total > 0) {
      const amount = +Math.min(total, q.subtotal - q.discountTotal).toFixed(2);
      // Show the % actually given (the margin floor can lower it on some items).
      const ps = [...bulkInfo.values()].filter((x) => x.saving > 0).map((x) => x.pct);
      const pctTxt = Math.min(...ps) === Math.max(...ps) ? `${ps[0]}%` : `up to ${Math.max(...ps)}%`;
      const items = `${count} item${count === 1 ? "" : "s"}`;
      q.discounts.push({ name: buyer ? `Business price${buyer.company ? ` (${buyer.company})` : ""}: ${pctTxt} off ${items}` : `Bulk buy: ${pctTxt} off ${items}`, amount });
      q.discountTotal = +(q.discountTotal + amount).toFixed(2);
      const { deliveryFor } = await import("@/lib/site");
      q.delivery = deliveryFor(settings, q.subtotal - q.discountTotal, input.zone);
      q.total = +(q.subtotal - q.discountTotal + q.delivery).toFixed(2);
    }
  }
  // SuperPrime: members (or a shopper joining with this order) get free delivery from freeMin.
  let prime: ServerQuote["prime"];
  const pr = growth.prime;
  if (pr.enabled && !input.subscriptionId) {
    const { getPrime, primeState } = await import("@/lib/prime");
    const st = primeState(input.phone ? await getPrime(input.phone).catch(() => null) : null);
    const after = q.subtotal - q.discountTotal;
    const member = st.status === "trial" || st.status === "active";
    const { primePromoLive } = await import("@/lib/growth");
    const trialOk = !st.trialUsed && pr.trialMonths > 0 && (primePromoLive(pr) || after >= pr.trialMinOrder);
    const yearly = pr.yearlyPrice ?? 0;
    const choice = member ? undefined : input.prime === "trial" ? (trialOk ? "trial" : undefined) : input.prime === "year" ? (yearly > 0 ? "year" : undefined) : input.prime;
    const fee = choice === "join" ? pr.monthlyPrice : choice === "year" ? yearly : 0;
    const free = (member || !!choice) && after >= pr.freeMin;
    if (free) q.delivery = 0;
    q.total = +(after + q.delivery + fee).toFixed(2);
    prime = { status: st.status, until: st.until, trialUsed: st.trialUsed, trialOk, choice, fee, free, known: !!input.phone };
  } else if (!pr.enabled && !input.subscriptionId && input.phone) {
    // SuperPrime switched off: nobody can join, but anyone already a member keeps free delivery until it ends.
    const { getPrime, primeState } = await import("@/lib/prime");
    const st = primeState(await getPrime(input.phone).catch(() => null));
    const after = q.subtotal - q.discountTotal;
    if ((st.status === "trial" || st.status === "active") && after >= pr.freeMin) {
      q.delivery = 0;
      q.total = +(after + q.delivery).toFixed(2);
      prime = { status: st.status, until: st.until, trialUsed: st.trialUsed, trialOk: false, choice: undefined, fee: 0, free: true, known: true };
    }
  }
  // Club tiers whose perks promise free delivery (Noir: "free delivery on every order") get it, by phone.
  if (growth.club.enabled && input.phone && q.delivery > 0) {
    const gs = await import("@/lib/growth-store");
    const m = await gs.getMember(input.phone).catch(() => null);
    if (m) {
      const { tierFor } = await import("@/lib/growth");
      const t = tierFor(growth.club.tiers, gs.yearSpend(m)).tier;
      if (/free delivery/i.test(t.perks)) {
        q.total = +(q.total - q.delivery).toFixed(2);
        q.delivery = 0;
      }
    }
  }
  const bySku = new Map(live.list.map((p) => [p.sku.toLowerCase(), p]));
  const inBag = new Set(input.items.map((i) => live.byId.get(i.productId)?.slug).filter(Boolean));
  const gc = input.giftCard ? await giftCardFor(input.giftCard, q.total) : null;
  return {
    giftCard: gc && "amount" in gc ? gc : undefined,
    giftCardError: gc && "error" in gc ? gc.error : undefined,
    lines: lines.filter((l): l is NonNullable<typeof l> => !!l).map((l) => ({ productId: l.productId, price: l.price, compareAt: l.compareAt, available: l.available, ...(l.match !== undefined ? { match: l.match } : {}), ...(l.matchWas ? { matchWas: l.matchWas, matchVs: l.matchVs } : {}), ...(l.spLimit ? { spLimit: l.spLimit } : {}), ...(bulkInfo.get(l.productId) ? { bulk: bulkInfo.get(l.productId) } : {}) })),
    bulk: buyer ? { pct: buyer.pct > 0 ? buyer.pct : (await import("@/lib/growth")).bulkPct(growth), maxUnits: buyer.maxUnits > 0 ? buyer.maxUnits : 999, business: buyer.company || buyer.name, minQty: Math.max(1, buyer.minQty || 1) } : growth.bulk.enabled ? { pct: (await import("@/lib/growth")).bulkPct(growth), maxUnits: growth.bulk.maxUnits } : undefined,
    subtotal: q.subtotal,
    discounts: q.discounts,
    discountTotal: q.discountTotal,
    delivery: q.delivery,
    total: q.total,
    couponError: q.couponError,
    couponNote: q.couponError ? undefined : q.couponNote,
    minOrder: settings.checkout.minOrder,
    prime,
    // Gamification: routine completion meter and the double-points step of the reward ladder.
    routine: growth.bundles.enabled ? { have: routineSteps.length, need: growth.bundles.minSteps, percent: growth.bundles.percent, steps: routineSteps.map((id) => routine.steps.find((x) => x.id === id)?.name ?? id), all: routine.steps.filter((x) => x.essential || routine.steps.length <= 6).map((x) => x.name) } : null,
    doublePointsAt: growth.game?.enabled && growth.game.ladder.enabled && growth.club.enabled ? growth.game.ladder.doublePointsAt : 0,
    gifts: q.gifts.map(({ tier, unlocked, remaining }) => ({
      id: tier.id, name: tier.name, unlocked, remaining, pick: tier.pick, showProgress: tier.showProgress,
      // Samples of other products than the ones in the bag.
      options: tier.choices.map((sku) => bySku.get(sku.toLowerCase())).filter((p): p is ProductLite => !!p && !inBag.has(p.slug)).map(snapOf),
    })),
    _lines: ok,
    _promos: promos,
    _settings: settings,
  };
}

/** Which gift products the customer may take, given their cart (server check). */
export function allowedGifts(q: Awaited<ReturnType<typeof serverQuote>>, picks: { tierId: string; productIds: string[] }[]) {
  const out: ProductSnap[] = [];
  for (const pick of picks) {
    const tier = q.gifts.find((t) => t.id === pick.tierId && t.unlocked);
    if (!tier) continue;
    const chosen = pick.productIds.slice(0, tier.pick).map((id) => tier.options.find((o) => o.id === id && o.inStock)).filter((x): x is ProductSnap => !!x);
    out.push(...chosen);
  }
  return out;
}

export { inScope };

/** How much of an order total a gift card covers (shown in the cart; charged again at checkout). */
export async function giftCardFor(code: string, total: number): Promise<{ code: string; amount: number; balance: number } | { error: string }> {
  const { getGiftCard, giftCardProblem } = await import("@/lib/giftcards");
  const { getOps } = await import("@/lib/ops-store");
  if (!(await getOps()).giftCards.enabled) return { error: "Gift cards can't be used right now" };
  const gc = await getGiftCard(code);
  const problem = giftCardProblem(gc);
  if (problem || !gc) return { error: problem ?? "Gift card not found" };
  return { code: gc.code, amount: +Math.min(gc.balance, total).toFixed(2), balance: gc.balance };
}


/** The member's tier name when it qualifies for early access (Admin → SuperYou Club), else null. */
async function earlyTier(phone: string, growth: Growth): Promise<string | null> {
  const { getMember, yearSpend } = await import("@/lib/growth-store");
  const m = await getMember(phone).catch(() => null);
  if (!m) return null;
  const { tierFor } = await import("@/lib/growth");
  const sorted = [...growth.club.tiers].sort((a, b) => a.minSpend - b.minSpend);
  const { tier } = tierFor(sorted, yearSpend(m));
  return sorted.indexOf(tier) >= growth.club.early.minTier ? tier.name : null;
}
