"use client";

// Client-side cart + wishlist, persisted in localStorage.
// Each line keeps a snapshot of the product for display; the server
// re-prices everything from the live catalog at checkout.

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Every } from "@/lib/every";
import { firstImage, type AnyProduct } from "@/lib/data/catalog";
import { deliveryFor } from "@/lib/site";
import { useSettings } from "@/lib/site-context";
import { track } from "@/lib/track";

/** A listing card that stands for a product with several options (variantCount from lib/listing). */
const manyOptions = (p: unknown) => ((p as { variantCount?: number }).variantCount ?? 1) > 1;

export type ProductSnap = {
  id: string; slug: string; name: string; brand: string; price: number; compareAt?: number;
  size: string; variant?: string; image?: string; shape: AnyProduct["shape"]; color: string; inStock: boolean;
  origin?: "local" | "international"; shipFrom?: string; daysMin?: number; daysMax?: number;
  match?: string; // SuperPrice: cheaper than this shop ("" = name not shown)
  matchWas?: number; // our price before the SuperPrice
  matchVs?: number; // the competitor's price
  spLimit?: number; // SuperPrice is limited to this many per order (line is over it)
  seller?: string; // marketplace copy: the seller's name when another seller sells this line
  days?: number; // marketplace copy: days to arrive for this offer (the seller's packing time included)
};

export const snap = (p: AnyProduct | ProductSnap): ProductSnap => ({
  id: p.id, slug: p.slug, name: p.name, brand: p.brand, price: p.price, compareAt: p.compareAt,
  size: p.size, variant: p.variant, image: firstImage(p as { image?: string; images?: string[] }), shape: p.shape, color: p.color, inStock: p.inStock,
  ...("origin" in p && p.origin ? { origin: p.origin, shipFrom: p.shipFrom, daysMin: p.daysMin, daysMax: p.daysMax } : {}),
  ...("match" in p && p.match !== undefined ? { match: p.match } : {}),
  ...("matchWas" in p && p.matchWas ? { matchWas: p.matchWas, matchVs: p.matchVs } : {}),
  ...("seller" in p && p.seller ? { seller: p.seller } : {}),
  ...("days" in p && typeof p.days === "number" ? { days: p.days } : "mk" in p && (p as { mk?: { days: number } }).mk ? { days: (p as { mk: { days: number } }).mk.days } : {}),
});

/** every: subscription interval in months (1, 2, 3, 4 or 6, per product); none = one-time purchase. */
export type CartLine = { productId: string; qty: number; product: ProductSnap; every?: Every; start?: string; forMonths?: number };

/** What the server says the cart costs (sale prices, coupon, gifts, delivery). */
export type ServerQuote = {
  lines: { productId: string; price: number; compareAt?: number; available: boolean; match?: string; matchWas?: number; matchVs?: number; spLimit?: number; bulk?: { units: number; pct: number; saving: number; left: number; business?: string } }[];
  /** Bulk buy offer (buy 2–3 of a product, paid now). */
  bulk?: { pct: number; maxUnits: number; business?: string; minQty?: number };
  subtotal: number;
  discounts: { name: string; code?: string; amount: number }[];
  discountTotal: number;
  delivery: number;
  total: number;
  couponError?: string;
  couponNote?: string;
  giftCard?: { code: string; amount: number; balance: number };
  giftCardError?: string;
  minOrder: number;
  /** SuperPrime for this phone and cart: membership, the choice made at checkout, the fee added. */
  prime?: { status: "none" | "trial" | "active" | "lapsed"; until?: string; trialUsed: boolean; trialOk: boolean; choice?: "trial" | "join" | "year"; fee: number; free: boolean; known: boolean };
  gifts: { id: string; name: string; unlocked: boolean; remaining: number; pick: number; showProgress: boolean; options: ProductSnap[] }[];
  routine?: { have: number; need: number; percent: number; steps: string[]; all: string[] } | null;
  doublePointsAt?: number;
};

type ShopState = {
  lines: CartLine[];
  wishlist: ProductSnap[];
  add: (product: AnyProduct | ProductSnap, qty?: number, every?: Every | null, start?: string, forMonths?: number) => void;
  /** The item just added (for the SuperPrice reveal in the bag). */
  lastAdded: { id: string; at: number } | null;
  /** SuperPrime at checkout: the phone typed (to recognise members) and the shopper's choice. */
  primePhone: string;
  setPrimePhone: (v: string) => void;
  primeChoice: "" | "trial" | "join" | "year";
  setPrimeChoice: (v: "" | "trial" | "join" | "year") => void;
  setEvery: (productId: string, every?: Every, start?: string, forMonths?: number) => void;
  setQty: (productId: string, qty: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
  toggleWish: (product: AnyProduct | ProductSnap) => void;
  isWished: (productId: string) => boolean;
  count: number;
  detailed: Array<CartLine & { lineTotal: number }>;
  subtotal: number;
  delivery: number;
  total: number;
  drawerOpen: boolean;
  setDrawerOpen: (v: boolean) => void;
  addMany: (products: (AnyProduct | ProductSnap)[]) => void;
  /** Products with several shades, flavours or sizes that an "add all" skipped: the shopper picks one first. */
  toChoose: { slug: string; name: string; brand: string }[];
  clearToChoose: () => void;
  code: string;
  setCode: (c: string) => void;
  giftCard: string;
  setGiftCard: (c: string) => void;
  giftCardAmount: number;
  zone: string;
  setZone: (z: string) => void;
  giftPicks: Record<string, string[]>; // tier id → chosen product ids
  toggleGift: (tierId: string, productId: string, pick: number) => void;
  quote: ServerQuote | null;
  discountTotal: number;
};

const ShopContext = createContext<ShopState | null>(null);

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable — keep in memory only */
  }
}

// Inside the iPhone app, "Add to bag" on a web page goes to the app's own bag.
function toApp(product: AnyProduct | ProductSnap, qty: number) {
  const h = (globalThis as unknown as { webkit?: { messageHandlers?: { superyouBag?: { postMessage: (m: unknown) => void } } } }).webkit?.messageHandlers?.superyouBag;
  if (!h) return false;
  const s = snap(product);
  h.postMessage({ id: s.id, slug: s.slug, name: s.name, brand: s.brand, price: s.price, compareAt: s.compareAt ?? null, image: s.image ?? null, origin: s.origin ?? "local", qty });
  return true;
}

export function ShopProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [wishlist, setWishlist] = useState<ProductSnap[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [code, setCode] = useState("");
  const [giftCard, setGiftCard] = useState("");
  const [zone, setZone] = useState("");
  const [giftPicks, setGiftPicks] = useState<Record<string, string[]>>({});
  const [quote, setQuote] = useState<ServerQuote | null>(null);
  const [lastAdded, setLastAdded] = useState<{ id: string; at: number } | null>(null);
  const [toChoose, setToChoose] = useState<{ slug: string; name: string; brand: string }[]>([]);
  const [primePhone, setPrimePhone] = useState("");
  const [primeChoice, setPrimeChoice] = useState<"" | "trial" | "join" | "year">("");
  const settings = useSettings();

  useEffect(() => {
    // v2 keys: older carts stored ids only.
    setLines(load<CartLine[]>("cart:v3", []).filter((l) => l?.product?.id));
    setWishlist(load<ProductSnap[]>("wishlist:v3", []).filter((p) => p?.id));
    const extra = load<{ code?: string; zone?: string; gifts?: Record<string, string[]>; giftCard?: string }>("cart-extra:v1", {});
    setCode(extra.code ?? "");
    setGiftCard(extra.giftCard ?? "");
    setZone(extra.zone ?? "");
    setGiftPicks(extra.gifts ?? {});
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) save("cart-extra:v1", { code, zone, gifts: giftPicks, giftCard });
  }, [code, zone, giftPicks, giftCard, hydrated]);

  // Ask the server for live prices, promotions and free-gift eligibility.
  useEffect(() => {
    if (!hydrated) return;
    if (!lines.length) return setQuote(null);
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch("/api/cart/quote/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: lines.map((l) => ({ productId: l.productId, qty: l.qty, ...(l.every ? { every: l.every } : {}) })), code, zone, giftCard: giftCard || undefined, ...(primePhone ? { phone: primePhone } : {}), ...(primeChoice ? { prime: primeChoice } : {}) }),
        signal: ctl.signal,
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((q: ServerQuote | null) => {
          if (!q) return;
          setQuote(q);
          // Keep the displayed prices in step with the shop (sales start and end).
          setLines((prev) => {
            let changed = false;
            const next = prev.map((l) => {
              const s = q.lines.find((x) => x.productId === l.productId);
              if (!s || (s.price === l.product.price && s.compareAt === l.product.compareAt && s.match === l.product.match && s.spLimit === l.product.spLimit)) return l;
              changed = true;
              return { ...l, product: { ...l.product, price: s.price, compareAt: s.compareAt, match: s.match, matchWas: s.matchWas, matchVs: s.matchVs, spLimit: s.spLimit } };
            });
            return changed ? next : prev;
          });
        })
        .catch(() => {});
    }, 250);
    return () => (clearTimeout(t), ctl.abort());
  }, [lines, code, zone, giftCard, hydrated, primePhone, primeChoice]);

  useEffect(() => {
    if (hydrated) save("cart:v3", lines);
  }, [lines, hydrated]);
  useEffect(() => {
    if (hydrated) save("wishlist:v3", wishlist);
  }, [wishlist, hydrated]);

  const value = useMemo<ShopState>(() => {
    const detailed = lines.map((l) => ({ ...l, lineTotal: +(l.product.price * l.qty).toFixed(2) }));
    const subtotal = +detailed.reduce((s, l) => s + l.lineTotal, 0).toFixed(2);
    const fresh = quote && Math.abs(quote.subtotal - subtotal) < 0.01;
    const discountTotal = fresh ? quote.discountTotal : 0;
    const delivery = fresh ? quote.delivery : deliveryFor(settings, subtotal, zone);
    const giftCardAmount = fresh && quote.giftCard ? quote.giftCard.amount : 0;
    const add = (product: AnyProduct | ProductSnap, qty = 1, every?: Every | null, start?: string, forMonths?: number) => {
      const s = snap(product);
      setLines((prev) => {
        const found = prev.find((l) => l.productId === s.id);
        // Adding from the product page sets the delivery plan; a plain "add" keeps whatever was chosen.
        return found
          ? prev.map((l) => (l.productId === s.id ? { ...l, qty: l.qty + qty, product: s, ...(every !== undefined ? { every: every ?? undefined, start: every ? start : undefined, forMonths: every ? forMonths : undefined } : {}) } : l))
          : [...prev, { productId: s.id, qty, product: s, ...(every ? { every, ...(start ? { start } : {}), ...(forMonths ? { forMonths } : {}) } : {}) }];
      });
    };
    return {
      lines,
      lastAdded,
      primePhone,
      setPrimePhone,
      primeChoice,
      setPrimeChoice,
      wishlist,
      setEvery: (productId, every, start, forMonths) => setLines((prev) => prev.map((l) => (l.productId === productId ? { ...l, every, start: every ? (start ?? l.start) : undefined, forMonths: every ? (forMonths ?? l.forMonths) : undefined } : l))),
      add: (product, qty = 1, every, start, forMonths) => {
        // A product card with several shades, flavours or sizes: nothing is picked for the shopper.
        if (manyOptions(product)) { window.location.href = `/products/${product.slug}/`; return; }
        if (toApp(product, qty)) return;
        add(product, qty, every, start, forMonths);
        setLastAdded({ id: product.id, at: Date.now() });
        track({ type: "add_to_cart", item: { id: product.id, name: product.name, brand: product.brand, price: product.price, qty } });
        setDrawerOpen(true);
      },
      addMany: (products) => {
        // Single-option products go in the bag; the others wait in the bag for a choice of shade, flavour or size.
        const many = products.filter(manyOptions), one = products.filter((p) => !manyOptions(p));
        setToChoose(many.map((p) => ({ slug: p.slug, name: p.name, brand: p.brand })));
        // Inside the iPhone app the single-option ones go to the app's bag (toApp); on the website, to this bag.
        const inApp = one.length > 0 && one.every((p) => toApp(p, 1));
        if (!inApp) one.forEach((p) => add(p, 1));
        if (inApp && !many.length) return;
        setDrawerOpen(true);
      },
      toChoose,
      clearToChoose: () => setToChoose([]),
      code,
      setCode,
      giftCard,
      setGiftCard,
      giftCardAmount,
      zone,
      setZone,
      giftPicks,
      toggleGift: (tierId, productId, pick) =>
        setGiftPicks((prev) => {
          const cur = prev[tierId] ?? [];
          if (cur.includes(productId)) return { ...prev, [tierId]: cur.filter((x) => x !== productId) };
          return { ...prev, [tierId]: pick === 1 ? [productId] : [...cur, productId].slice(-pick) };
        }),
      quote: fresh ? quote : null,
      discountTotal,
      setQty: (productId, qty) =>
        setLines((prev) =>
          qty <= 0 ? prev.filter((l) => l.productId !== productId) : prev.map((l) => (l.productId === productId ? { ...l, qty } : l)),
        ),
      remove: (productId) => setLines((prev) => prev.filter((l) => l.productId !== productId)),
      clear: () => setLines([]),
      toggleWish: (product) =>
        setWishlist((prev) => (prev.some((p) => p.id === product.id) ? prev.filter((p) => p.id !== product.id) : [...prev, snap(product)])),
      isWished: (productId) => wishlist.some((p) => p.id === productId),
      count: lines.reduce((s, l) => s + l.qty, 0),
      detailed,
      subtotal,
      delivery,
      total: Math.max(0, +(subtotal - discountTotal + delivery + (fresh ? quote.prime?.fee ?? 0 : 0) - giftCardAmount).toFixed(2)),
      drawerOpen,
      setDrawerOpen,
    };
  }, [lines, wishlist, drawerOpen, code, giftCard, zone, giftPicks, quote, settings, lastAdded, primePhone, primeChoice]);

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop() {
  const ctx = useContext(ShopContext);
  if (!ctx) throw new Error("useShop must be used inside <ShopProvider>");
  return ctx;
}
