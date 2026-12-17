"use client";

import { brandHref } from "@/lib/brand-pages";
import { honest } from "@/lib/claims";
import { ShareButton } from "@/components/ShareButton";
import { commonEvery, SubscribeChoice } from "@/components/SubscribePlan";
import { ProductLabels } from "@/components/ProductLabels";
import { subPct } from "@/lib/every";
import type { Every } from "@/lib/every";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { track } from "@/lib/track";
import { Qty } from "@/components/CartDrawer";
import { HeartIcon } from "@/components/Icons";
import { ProductImage } from "@/components/ProductImage";
import { cleanName, shortName, fullName, discountPct, type ProductLite } from "@/lib/data/catalog";
import { BfProductTag, bfConfetti } from "@/components/BlackFriday";
import { money } from "@/lib/format";
import { imgUrl } from "@/lib/img";
import { TrackView } from "@/components/Growth";
import { Stars } from "@/components/Stars";
import { deliveryBy } from "@/lib/growth";

/** A variant name that is only a size or pack ("30 ml", "1.7 oz", "60 capsules", "Pack of 2"): not a shade or colour. */
const SIZE_RE = /^\s*(\d+([.,]\d+)?\s*(ml|l|cl|g|gr|kg|mg|mcg|oz|fl\.?\s?oz|iu|caps?(ules?)?|soft\s?gels?|tabs?(lets?)?|pcs|pieces|sachets?|ampoules?|vials?|patches|pairs?|count|ct|wipes|pads|x\s*\d+)\b.*|(pack|set|box) of \d+.*|travel size.*|mini( size)?|full size|refill.*)$/i;
import { localeOf } from "@/lib/i18n";
import { useGrowth, useLang, useSettings, useT } from "@/lib/site-context";
import { snap, useShop } from "@/lib/store";
import { ShipBadge } from "@/components/ShipBadge";
import { PriceMatchBadge, SuperPriceButton, SuperPriceCard, SuperPriceTag } from "@/components/PriceMatch";
import { BulkOffer } from "@/components/Bulk";
import { SellerPanel, type MarketOffer } from "@/components/market/SellerPanel";
import { MARKET } from "@/lib/market-mode";
import { PromiseBox } from "@/components/market/PromiseBox";
import type { ProductRule } from "@/lib/market-promise";

export function BuyBox({
  variants,
  initialId,
  preselected = false,
  gallery,
  concernNames,
  freeOver,
  children,
  subOk = true,
  life = null,
  underImage,
  market,
  rule,
}: {
  /** Marketplace copy: every seller's offer per variant id, best first. */
  market?: Record<string, MarketOffer[]>;
  /** Marketplace copy: rules for this type of product (layer 2). */
  rule?: ProductRule;
  subOk?: boolean;
  life?: { days: number; every: Every; basis: string } | null;
  underImage?: React.ReactNode;
  variants: ProductLite[];
  initialId: string;
  preselected?: boolean;
  gallery: string[];
  concernNames: Record<string, string>;
  freeOver: string;
  children: ReactNode;
}) {
  const tx = useT();
  // Phones: the floating Add to bag bar shows whenever the main button is off screen (still below on arrival,
  // or scrolled past), so buying is always one tap away and there is never two buttons on screen.
  const mainBuy = useRef<HTMLSpanElement>(null);
  const [mainOnScreen, setMainOnScreen] = useState(true);
  useEffect(() => {
    const el = mainBuy.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setMainOnScreen(e.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const { add, toggleWish, isWished } = useShop();
  const [id, setId] = useState(initialId);
  // Any product with more than one option (shade, colour or size): nothing is ever chosen for the shopper,
  // not even from a link; they must pick one before adding to the bag.
  const shadeSet = variants.length > 1 && variants.some((x) => !!x.variant && !SIZE_RE.test(x.variant));
  const [chosen, setChosen] = useState(variants.length <= 1);
  void preselected;
  const word: "shade" | "option" | "size" = !shadeSet ? "size" : /make|lip|eye|nail|brow|face|foundation|concealer|powder|blush|hair\s?colou?r|dye/i.test(`${variants[0].category} ${variants[0].name}`) ? "shade" : "option";
  const W = {
    shade: { many: "shades", choose: "Choose your shade", first: "Please choose a shade first.", btn: "Choose a shade" },
    option: { many: "options", choose: "Choose your option", first: "Please choose an option first.", btn: "Choose an option" },
    size: { many: "sizes", choose: "Choose your size", first: "Please choose a size first.", btn: "Choose a size" },
  }[word];
  const [nudge, setNudge] = useState(false);
  const chooser = useRef<HTMLDivElement>(null);
  const [qty, setQty] = useState(1);
  const [plan, setPlan] = useState<0 | Every>(0);
  const [start, setStart] = useState<string | undefined>();
  const [forMonths, setFor] = useState<number | undefined>();
  const v0 = variants.find((x) => x.id === id) ?? variants[0];
  // Marketplace: the shopper buys from the best offer unless they pick another seller.
  const offers = market?.[v0.id] ?? [];
  const [sellerPick, setSellerPick] = useState<string | null>(null);
  // A link from a seller's page or a seller deal (?seller=<slug>) opens with that seller's offer chosen.
  useEffect(() => { const want = new URLSearchParams(location.search).get("seller"); setSellerPick(want ? offers.find((o) => o.sellerSlug === want)?.sellerId ?? null : null); }, [v0.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const offer = offers.find((o) => o.sellerId === sellerPick) ?? offers.find((o) => o.best) ?? offers[0];
  const other = !!offer && !offer.self;
  const v: ProductLite & { seller?: string } = other ? { ...v0, id: offer.cartId, price: offer.price, compareAt: offer.wasPrice, match: undefined, matchWas: undefined, matchVs: undefined, inStock: offer.inStock, stock: offer.stock, bf: undefined, origin: undefined, seller: offer.sellerName } as ProductLite & { seller?: string } : v0;
  const [shown, setShown] = useState<string | undefined>(v.image ?? gallery[0]);
  const pct = discountPct(v);
  const wished = isWished(v0.id);
  useEffect(() => track({ type: "view_item", item: { id: v.id, name: v.name, brand: v.brand, price: v.price } }), [v.id, v.name, v.brand, v.price]);
  const t = useT();
  const lang = useLang();
  const growth = useGrowth();
  const settings = useSettings();
  const sp = !!useGrowth().superPrice && !other;
  // Products that run out open with "Deliver every…" chosen (Admin → Subscribe & bulk); one tap switches to one-time.
  const preset = useRef(false);
  useEffect(() => {
    if (preset.current) return;
    preset.current = true;
    const sub = growth.subscribe;
    if (subOk && v.inStock && sub?.enabled && sub.preselect !== false && (v.subPct ?? subPct(sub)) > 0) setPlan(commonEvery(life));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const rating = variants.find((x) => x.reviewCount)?.rating;
  const reviewCount = variants.find((x) => x.reviewCount)?.reviewCount ?? 0;
  // Another seller's offer: their preparation time is added before our delivery time.
  const baseDays = v.daysMax ? String(v.daysMax) : settings.delivery.estimate || "3";
  const offerDays = other && offer ? String((Number(String(baseDays).match(/\d+/g)?.pop() ?? 3) || 3) + Math.ceil(Math.max(0, offer.prepHours) / 24)) : baseDays;
  const by = deliveryBy(offerDays).toLocaleDateString(localeOf(lang), { weekday: "short", day: "numeric", month: "short" });

  const buy = (e: { clientX: number; clientY: number }) => {
    if (!chosen) {
      setNudge(true);
      chooser.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    // Subscriptions are SuperYou's own: another seller's offer is always a one-time purchase.
    const sub = other ? 0 : plan;
    add(MARKET ? { ...v, days: Number(offerDays.match(/\d+/g)?.pop() ?? 3) } as typeof v : v, qty, sub || null, sub ? start : undefined, sub ? forMonths : undefined);
    if (v.bf) bfConfetti(e.clientX, e.clientY);
  };
  const pick = (x: ProductLite) => {
    setId(x.id);
    setChosen(true);
    setNudge(false);
    if (x.image) setShown(x.image);
    const u = new URL(window.location.href);
    u.searchParams.set("v", x.id);
    window.history.replaceState(null, "", u.toString());
  };

  return (
    // Phones: photos, then name, price and Add to bag, then pharmacist, how-to and videos.
    // Desktop: photos and extras on the left, the buy column on the right.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:grid-rows-[auto_1fr] md:gap-x-10 md:gap-y-0">
      {MARKET && (
        <div className="order-0 md:hidden" aria-hidden>
          <p className="text-sm font-bold uppercase tracking-wider text-brand-600">{v.brand}</p>
          <p className="mt-0.5 text-xl font-semibold leading-tight">{shortName(v.brand, v.name)}</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm"><b className="text-2xl">{v.price > 0 ? money(v.price) : t("Sold out")}</b><span className="text-muted">Sold by {other && offer ? offer.sellerName : "SuperYou"}{offers.length > 1 ? ` · ${offers.length} offers` : ""}</span></p>
        </div>
      )}
      <div className="relative order-1 min-w-0 md:col-start-1 md:row-start-1">
        <TrackView product={snap(variants.find((x) => x.inStock) ?? v)} />
        <div className="relative">
          <ProductImage product={{ ...v, image: shown }} width={1000} priority className="pdp-main aspect-square w-full rounded-2xl border border-line" />
          <ProductLabels ids={v.labels} pct={discountPct(v)} size="lg" />
        </div>
        {gallery.length > 1 && (
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto md:grid md:grid-cols-5">
            {gallery.slice(0, 10).map((src) => (
              <button key={src} onClick={() => setShown(src)} className={`w-16 shrink-0 overflow-hidden rounded-lg border md:w-auto ${shown === src ? "border-brand-500 ring-1 ring-brand-500" : "border-line"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imgUrl(src, 160)} alt="" className="aspect-square w-full bg-white object-contain" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* On phones this wrapper "disappears" (display: contents) so its two parts can sit either side of the extras. */}
      <div className="contents md:col-start-2 md:row-span-2 md:row-start-1 md:block">
        <div className="order-2">
        <Link href={brandHref(v.brand)} className={`pdp-brand text-sm font-bold uppercase tracking-wider text-brand-600 hover:underline ${MARKET ? "max-md:hidden" : ""}`}>{v.brand}</Link>
        <h1 className={`pdp-title mt-1 text-2xl font-semibold leading-tight md:text-3xl ${MARKET ? "max-md:sr-only" : ""}`}>{shortName(v.brand, v.name)}</h1>
        {growth.reviews.enabled && reviewCount >= 3 && (
          <a href="#reviews" className="mt-1 inline-flex items-center gap-2 text-sm hover:underline">
            {rating ? <><Stars value={rating} size={15} /> <span>{rating.toFixed(1)} · {reviewCount} {t("Reviews")}</span></> : <span className="text-muted">{t("Write a review")}</span>}
          </a>
        )}
        {chosen ? (v.variant || v.size) && <p className="mt-1 text-sm text-muted">{v.variant ?? v.size}</p> : <p className="mt-1 text-sm text-muted">{variants.length} {t(W.many)} · {t("choose yours below")}</p>}
        {v.concerns.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {v.concerns.map((c) => (
              <Link key={c} href={`/shop/?concern=${c}`} className="rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">{concernNames[c] ?? c}</Link>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-baseline gap-3">
          {sp && v.matchWas && v.match !== undefined ? <SuperPriceTag was={v.matchWas} price={v.price} /> : <span className={`pdp-price text-3xl font-bold ${pct ? "text-sale" : ""}`}>{v.price > 0 ? money(v.price) : t("Sold out")}</span>}
          {pct && !v.matchWas && <span className="text-lg text-muted line-through">{money(v.compareAt!)}</span>}
          {pct && !v.matchWas && <span className="rounded bg-sale/10 px-2 py-0.5 text-sm font-semibold text-sale">Save {money(v.compareAt! - v.price)}</span>}
        </div>
        {v.bf && <BfProductTag slug={v.slug} price={v.price} was={v.compareAt} />}
        {growth.club?.enabled && growth.game?.enabled && growth.club.pointsPerDollar > 0 && v.price >= 1 && !other && (
          <p className="mt-3 text-xs text-muted">✦ Earn <b className="text-ink">{Math.floor(v.price * growth.club.pointsPerDollar)} {growth.club.name || "Club"} points</b>{growth.game.badges.enabled && growth.game.badges.points.review ? <> · review it after delivery for +{growth.club.bonus.review || growth.game.badges.points.review}</> : null}</p>
        )}

        {offers.length > 0 && offer && <SellerPanel offers={offers} offer={offer} onPick={setSellerPick} warranty={!!rule?.warranty} />}

        {variants.length > 1 && (
          <div ref={chooser} data-variant-chooser className={`mt-5 scroll-mt-28 rounded-xl ${nudge ? "-m-2 p-2 ring-2 ring-sale" : ""}`}>
            <p className="mb-2 text-sm font-semibold">{variants.length > 1 ? <>{t(W.choose)} <span className="text-sale">*</span>{chosen && (v.variant || v.size) ? <span className="font-normal text-muted"> · {v.variant ?? v.size}</span> : null}</> : t("Choose an option")}</p>
            {nudge && <p className="mb-2 text-sm font-semibold text-sale">{t(W.first)}</p>}
            <div className="flex flex-wrap gap-2">
              {variants.map((x) => (
                <button
                  key={x.id}
                  onClick={() => pick(x)}
                  className={`pdp-opt rounded-lg border px-3 py-2 text-sm ${chosen && x.id === v0.id ? "border-brand-500 bg-brand-50 font-semibold text-brand-700" : "border-line hover:border-ink"} ${x.inStock ? "" : "text-muted line-through decoration-1"}`}
                >
                  {x.variant ?? x.size ?? x.sku}
                  <span className="ml-1.5 text-xs text-muted no-underline">{x.price > 0 ? money(x.price) : t("Sold out")}</span>
                </button>
              ))}
            </div>
          </div>
        )}


        <div className="mt-5 flex items-center gap-2.5 sm:gap-3">
          {v.inStock ? (
            <>
              <Qty qty={qty} onChange={(n) => setQty(Math.max(1, n))} />
              <span ref={mainBuy} className="relative flex flex-1">
                <SuperPriceButton show={!!sp && !v.pmLose} label={!chosen ? t(W.btn) : plan && !other ? t("Subscribe") : t("Add to bag")} onClick={buy} className="tap flex-1 rounded-lg bg-brand-500 py-3 font-semibold text-white hover:bg-brand-600" />
              </span>
            </>
          ) : (
            <StockAlert productId={v0.id} />
          )}
          <button onClick={() => toggleWish(v0)} aria-label={tx("Wishlist")} className={`grid h-12 w-12 shrink-0 place-items-center rounded-full border border-line ${wished ? "text-sale" : "text-muted hover:text-ink"}`}>
            <HeartIcon filled={wished} />
          </button>
          <ShareButton compact title={`${fullName(v.brand, v.name)}`} text={`${fullName(v.brand, v.name)} at SuperYou`} />
        </div>

        {/* Under the button: how to save more (closed), one delivery line and three reasons to trust the order. */}
        {/* Subscribe & save and Bulk buy sit behind one "Save more" choice, so price → delivery → Add to bag stays clear.
            It opens by itself once the shopper has picked a plan or more than one. */}
        {v.inStock && !other && (subOk || !v.matchWas) && (
          <details className="save-more group mt-3 rounded-2xl border border-line" open={!!plan || qty > 1}>
            <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-semibold">
              <span>{tx("Save more")}{MARKET && offers.length > 1 ? <span className="font-normal text-muted"> (SuperYou offer)</span> : null} <span className="font-normal text-muted">· {[subOk && tx("subscribe"), !v.matchWas && tx("buy 2 or more")].filter(Boolean).join(` ${tx("or")} `)}</span></span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden className="transition group-open:rotate-180"><path d="M6 9l6 6 6-6" /></svg>
            </summary>
            <div className="space-y-3 px-3 pb-3">
              {subOk && <SubscribeChoice price={v.price} brandPct={v.subPct} value={plan} onChange={(e) => { setPlan(e); setStart(undefined); }} life={life} start={start} onStart={setStart} forMonths={forMonths} onFor={setFor} />}
              {!plan && !v.matchWas && <BulkOffer price={v.price} qty={qty} onQty={setQty} />}
            </div>
          </details>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          {v.origin === "international" && <ShipBadge p={v} size="md" />}
          {v.inStock && <p>🚚 {t("Delivered by")} <b>{by}</b>{freeOver && <span className="text-muted"> · {t("free over")} {freeOver}</span>}</p>}
          <PriceMatchBadge p={v} size="md" />
        </div>
        {MARKET && rule ? (
          <PromiseBox rule={rule} self={!other} seller={offer && !offer.self ? offer.sellerName : "SuperYou"} area={offer?.area} by={by} expiry={offer?.expiry} returnDays={offer?.returnDays ?? 10} warrantyMonths={offer?.warrantyMonths ?? 0} />
        ) : (
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
            <li>✓ {t("Sealed, genuine product")}</li>
            <li>✓ {t("Pay on delivery")}</li>
            <li>✓ {t("Unopened returns within 7 days")}</li>
          </ul>
        )}
        {v.origin === "international" && (
          <p className="mt-2 rounded-lg border border-[#c7d2fe] bg-[#eef2ff] p-3 text-xs leading-relaxed text-[#312e81]">
            {t("Imported for you from")} {v.shipFrom || t("abroad")}. {t("The price already includes international shipping, customs duty and VAT, with nothing more to pay at the door. Original product, ordered from an authorised supplier when you place your order.")}
          </p>
        )}
        {/* Buy bar that stays on screen (phones above the tab bar; desktop centred at the bottom) */}
        {v.inStock && !mainOnScreen && (
          <div className="sheet-up fixed inset-x-3 bottom-[calc(80px+env(safe-area-inset-bottom))] z-30 flex items-center gap-3 rounded-[22px] border border-line bg-white/90 px-3 py-2 shadow-lg backdrop-blur-xl md:inset-x-0 md:bottom-6 md:mx-auto md:w-[460px]">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs text-muted">{other && offer ? `Sold by ${offer.sellerName}` : MARKET ? "Sold by SuperYou" : v.brand}</p>
              <p className={`font-bold ${pct ? "text-sale" : ""}`}>{v.price > 0 ? money(v.price) : t("Sold out")}</p>
            </div>
            <SuperPriceButton short show={!!sp && !v.pmLose} label={!chosen ? t(W.btn) : plan && !other ? t("Subscribe") : t("Add to bag")} onClick={buy} className="tap min-w-[10.5rem] shrink-0 rounded-full bg-ink px-6 font-semibold text-white" />
          </div>
        )}
        </div>
        <div className="order-4">{children}</div>
        {/* Price promises, after the description: the SuperPrice comparison and the WhatsApp price-drop alert. */}
        <div className="order-5">
          {!other && <SuperPriceCard key={v.id} p={v} item={v as never} name={fullName(v.brand, v.name)} className="mt-5" mustChoose={!chosen} />}
          {v.inStock && v.price > 0 && !other && <PriceAlert productId={v0.id} />}
        </div>
      </div>

      {/* Under the photos on desktop; last on phones: How to use and Videos. */}
      <div className="order-6 self-start md:col-start-1 md:row-start-2">
        {underImage}
      </div>
    </div>
  );
}

/** Sold out: "Notify me when it's back" — WhatsApp or text message, optional email. */
function StockAlert({ productId }: { productId: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [via, setVia] = useState<"whatsapp" | "sms">("whatsapp");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"" | "busy" | "done">("");
  const [err, setErr] = useState("");
  useEffect(() => { setOpen(false); setState(""); }, [productId]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("busy");
    setErr("");
    const r = await fetch("/api/stock-alert/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productId, phone, via, email }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { setState(""); return setErr(d.error ?? t("Something went wrong, please try again")); }
    setState("done");
  };
  if (state === "done") return <p className="sp-in flex-1 rounded-lg bg-[#ecfdf3] px-4 py-3 text-sm font-semibold text-[#046c4e]">✓ {t("Done! We'll message you as soon as it's back in stock.")}</p>;
  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="tap flex flex-1 items-center justify-center gap-2 rounded-lg bg-ink py-3 font-semibold text-white hover:bg-black">
        <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs font-bold uppercase tracking-wide">{t("Sold out")}</span>
        🔔 {t("Notify me when it's back")}
      </button>
    );
  return (
    <form onSubmit={send} className="sp-in flex flex-1 flex-col gap-2 rounded-xl border border-line p-3">
      <p className="text-sm font-semibold">🔔 {t("Tell me when it's back in stock")}</p>
      <div className="inline-flex self-start rounded-full bg-[#f2f2f2] p-1 text-xs">
        <button type="button" onClick={() => setVia("whatsapp")} className={`rounded-full px-3 py-1 ${via === "whatsapp" ? "bg-white font-semibold shadow" : ""}`}>WhatsApp</button>
        <button type="button" onClick={() => setVia("sms")} className={`rounded-full px-3 py-1 ${via === "sms" ? "bg-white font-semibold shadow" : ""}`}>{t("Text message")}</button>
      </div>
      <input required type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="70 123 456" aria-label={t("Mobile number")} className="tap w-full rounded-lg border border-line px-3 py-2.5 text-sm outline-none focus:border-ink" />
      <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("Email (optional)")} aria-label={t("Email (optional)")} className="tap w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-ink" />
      <button disabled={state === "busy"} className="tap rounded-lg bg-ink py-2.5 text-sm font-semibold text-white disabled:opacity-60">{state === "busy" ? "…" : t("Notify me")}</button>
      {err && <p className="text-xs text-sale">{err}</p>}
    </form>
  );
}

/** In stock: "Alert me on WhatsApp if the price drops" (one message, then the request is removed). */
function PriceAlert({ productId }: { productId: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [state, setState] = useState<"" | "busy" | "done">("");
  const [err, setErr] = useState("");
  useEffect(() => { setOpen(false); setState(""); }, [productId]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("busy");
    setErr("");
    const r = await fetch("/api/price-alert/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productId, phone }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { setState(""); return setErr(d.error ?? t("Something went wrong, please try again")); }
    setState("done");
  };
  if (state === "done") return <p className="sp-in mt-3 text-sm font-semibold text-[#046c4e]">✓ {t("Done! We'll message you on WhatsApp if the price drops.")}</p>;
  if (!open) return <button onClick={() => setOpen(true)} className="mt-3 text-sm text-muted underline underline-offset-2 hover:text-ink">🔔 {t("Alert me on WhatsApp if the price drops")}</button>;
  return (
    <form onSubmit={send} className="sp-in mt-3 flex flex-wrap items-center gap-2">
      <input required type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t("WhatsApp number")} aria-label={t("WhatsApp number")} className="tap min-w-0 flex-1 rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-ink" />
      <button disabled={state === "busy"} className="tap rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{state === "busy" ? "…" : t("Alert me")}</button>
      {err && <p className="w-full text-xs text-sale">{err}</p>}
    </form>
  );
}
