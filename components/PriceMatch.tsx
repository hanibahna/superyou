"use client";

// SuperPrice Guaranteed: an item another shop sells for less is sold here for less again
// (matched, never under cost + margin; "Found it cheaper?" adds a gift of Club points + a sample pack). Prices are compared every night at 3 am (Beirut).
import { useEffect, useRef, useState } from "react";
import { money } from "@/lib/format";
import { useShop } from "@/lib/store";
import { useGrowth, useSettings, useT } from "@/lib/site-context";

type SP = { pmLose?: boolean; match?: string; matchWas?: number; matchVs?: number; price?: number; spLimit?: number; cmpVs?: number; cmpShop?: string; shops?: [string, number][]; beat?: "full" | "partial" | "none" };

/** Next nightly price check: 01:00 UTC (3 am in Beirut). */
function nextCheck(now = Date.now()) {
  const d = new Date(now);
  const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 1, 0, 0);
  return t > now ? t : t + 86400_000;
}

function useCountdown() {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(nextCheck() - Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  if (left === null) return "";
  const s = Math.max(0, Math.floor(left / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

const Mark = () => (
  <span aria-hidden className="grid h-4 w-4 place-items-center rounded-full bg-[#a94468] text-[9px] font-black text-white">S</span>
);

/** Small pill: "SuperPrice" (+ the shop on larger sizes). */
export function PriceMatchBadge({ p, size = "sm", className = "" }: { p: SP; size?: "sm" | "md"; className?: string }) {
  const t = useT();
  if (p.spLimit) return <span className={`inline-flex rounded-full bg-[#fdecef] px-2 py-0.5 text-xs font-semibold text-[#9b2c50] ${className}`}>{t("SuperPrice on the first")} {p.spLimit}{t(", the rest at our regular price")}</span>;
  const cls = size === "md" ? "px-2.5 py-1 text-xs" : "px-2 py-0.5 text-[11px]";
  // Product page: one sticker for every shop we're cheaper than (SuperPrice or already cheaper).
  if (size === "md" && p.shops?.length && p.price) {
    const below = p.shops.filter(([, x]) => x - p.price! > 0.009);
    if (below.length)
      return (
        <>
          {below.map(([name, x], i) => (
            <span key={i} title={`${name || t("Another shop")}: ${money(x)}`} className={`sp-shine sp-in inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full bg-[#fdecef] font-semibold text-[#9b2c50] ${cls} ${className}`} style={{ animationDelay: `${i * 0.12}s` }}>
              <Mark />
              SuperPrice · {t("below")} {name || t("another shop")}
            </span>
          ))}
        </>
      );
  }
  if (p.match === undefined) return null;
  return (
    <span title={p.match ? `${t("Cheaper than")} ${p.match}` : t("Cheaper than other shops")} className={`sp-shine inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full bg-[#fdecef] font-semibold text-[#9b2c50] ${cls} ${className}`}>
      <Mark />
      SuperPrice{size === "md" && p.match ? ` · ${t("below")} ${p.match}` : ""}
    </span>
  );
}

/** Product page, every product: the nightly comparison, revealed with a short animation.
 *  SuperPrice (we lowered ours), already the best price, or not sold at the other shops. */
export function SuperPriceCard({ p, name = "", item, className = "", mustChoose = false }: { p: SP; name?: string; item?: { id: string } & Record<string, unknown>; className?: string; mustChoose?: boolean }) {
  const t = useT();
  const st = useSettings();
  const on = !!useGrowth().superPrice;
  const [stage, setStage] = useState(0);
  useEffect(() => {
    setStage(0);
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return setStage(2);
    // Shops appear one by one, then each shows its verdict.
    const a = setTimeout(() => setStage(1), 900);
    const b = setTimeout(() => setStage(2), 1300 + Math.min(p.shops?.length ?? 1, 8) * 280);
    return () => (clearTimeout(a), clearTimeout(b));
  }, [p.price, p.shops?.length]);
  if (!on || !p.price || p.pmLose) return null;
  const lowered = !!p.matchWas && p.match !== undefined;
  const vs = lowered ? p.matchVs : p.cmpVs;
  const shop = (lowered ? p.match : p.cmpShop) || t("Another shop");
  return (
    <div className={`overflow-hidden rounded-xl border border-[#f3c4d2] bg-gradient-to-r from-[#fff5f8] to-white p-3 text-sm ${className}`}>
      <p className="flex items-center gap-2 font-semibold text-[#9b2c50]">
        <Mark /> SuperPrice Guaranteed
        {stage >= 2 && <span className="sp-pop grid h-4 w-4 place-items-center rounded-full bg-[#046c4e] text-[10px] text-white" aria-hidden>✓</span>}
      </p>
      {stage === 0 && (
        <p className="mt-1 flex items-center gap-2 text-xs text-muted">
          <span className="sp-scan relative h-1 w-16 overflow-hidden rounded-full bg-[#f3c4d2]" aria-hidden />
          {t("Comparing prices with other shops in Lebanon…")}
        </p>
      )}
      {stage >= 1 && (p.shops?.length ? (
        <ul className="sp-in mt-1.5 space-y-0.5 text-xs">
          {p.shops.map(([name, price], i) => {
            const d = price - (p.price ?? 0);
            const before = p.matchWas ?? p.price ?? 0;
            // Already cheaper than them at our normal price, or we took a little off to get below them.
            const tookOff = lowered && price <= before * 1.005;
            return (
              <li key={i} className="sp-in rounded-lg px-1.5 py-1 text-muted odd:bg-[#fff0f4]/60" style={{ animationDelay: `${i * 0.28}s` }}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium text-ink">{name || t("Another shop")}</span>
                  <span className="tabular-nums">
                    <span className={stage >= 2 && d > 0.009 ? "line-through decoration-[#a94468]/60" : ""}>{money(price)}</span>
                  </span>
                </div>
                {stage < 2 ? (
                  <span className="sp-scan relative mt-1 block h-0.5 w-full overflow-hidden rounded-full bg-[#f3c4d2]" aria-hidden />
                ) : d > 0.009 ? (
                  <div className="sp-pop mt-0.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs" style={{ animationDelay: `${i * 0.15}s` }}>
                    <span className={`rounded-full px-1.5 py-px font-semibold ${tookOff ? "bg-[#9b2c50] text-white" : "bg-[#e6f4ee] text-[#046c4e]"}`}>
                      {tookOff ? (Math.abs(price - before) < 0.01 * price ? t("Same price → we took extra off") : t("Cheaper there → we took extra off")) : t("Already cheaper here")}
                    </span>
                    <span className="font-bold text-[#046c4e]">{t("Beaten by")} {money(d)} · {fmtPct(d / price)}</span>
                  </div>
                ) : (
                  <div className="sp-pop mt-0.5 text-xs font-semibold text-ink">{t("Same price")}</div>
                )}
              </li>
            );
          })}
          {stage >= 2 && (
            <li className="sp-in flex justify-between gap-3 border-t border-[#f3c4d2] pt-1 font-bold text-ink">
              <span>SuperYou</span><span className="sp-pop tabular-nums">{money(p.price)}</span>
            </li>
          )}
        </ul>
      ) : vs !== undefined ? (
        <p className="sp-in mt-1 text-xs text-muted">
          {shop}: <span className={lowered ? "line-through" : ""}>{money(vs)}</span>
          {stage >= 2 && <span className="sp-pop ml-2 font-bold text-ink">{t("SuperYou:")} {money(p.price)}</span>}
        </p>
      ) : null)}
      {stage >= 2 && <BeatLine p={p} vs={vs} lowered={lowered} />}
      {stage >= 2 && (
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          {item && <CheaperCheck item={item} name={name} mustChoose={mustChoose} />}
          {!item && st.store.whatsapp && (
            <a href={`https://wa.me/${st.store.whatsapp}?text=${encodeURIComponent(`${t("Hi, I found a lower price for")} ${name}: `.trim())}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full bg-[#25D366] px-3 py-1 font-semibold text-white">{t("Found it cheaper? Tell us on WhatsApp")}</a>
          )}
          <a href="/superprice/" className="font-semibold text-[#9b2c50] underline">{t("How SuperPrice works")}</a>
        </p>
      )}
    </div>
  );
}

const fmtPct = (x: number) => `${Math.round(x * 1000) / 10}%`;

/** Who we beat, by how much ($ and %), and whether the extra discount below them was applied. */
function BeatLine({ p, vs, lowered }: { p: SP; vs?: number; lowered: boolean }) {
  const t = useT();
  if (vs === undefined || !p.price) return <NoCheaper />;
  const price = p.price;
  const shops = (p.shops?.length ? p.shops : [[lowered ? p.match ?? "" : p.cmpShop ?? "", vs] as [string, number]]).filter(([, x]) => x - price > 0.009);
  const who = shops.map(([n, x]) => `${n || t("another shop")} ${t("by")} ${money(x - price)} (${fmtPct((x - price) / x)})`);
  const list = who.length > 1 ? `${who.slice(0, -1).join(", ")} ${t("and")} ${who[who.length - 1]}` : who[0];
  const wasTie = lowered && Math.abs(vs - (p.matchWas ?? 0)) < 0.01 * vs;
  const status = lowered
    ? p.beat === "partial"
      ? t("Extra discount applied, as far as this item allows.")
      : wasTie
        ? t("Same price elsewhere, so we went lower.")
        : t("Cheaper elsewhere, so we went lower.")
    : "";
  return (
    <p className="sp-in mt-1.5 text-xs leading-relaxed">
      {list ? <b className="text-[#046c4e]">✓ {lowered ? t("Beats") : t("Cheaper than")} {list}.</b> : <b className="text-[#046c4e]">✓ {t("Same as the best price we found.")}</b>}{" "}
      <span className="text-muted">{status} {t("Checked twice a day.")}</span>
    </p>
  );
}

/** When the last nightly check ran, as "today at 3:00 am" / "2 h ago" (client-side, Beirut 3 am = 01:00 UTC). */
let lastAt: Promise<string | null> | null = null;
/** When the last price check really finished, said plainly ("today at 3:04 am", "yesterday at 2:10 pm"). */
function useLastCheck() {
  const t = useT();
  const [v, setV] = useState("");
  useEffect(() => {
    lastAt ??= fetch("/api/price-check/").then((r) => r.json()).then((d) => d.at as string | null).catch(() => null);
    lastAt.then((at) => {
      if (!at) return;
      const d = new Date(at), now = new Date();
      const h = Math.floor((now.getTime() - d.getTime()) / 3600_000);
      const day = (x: Date) => x.toLocaleDateString("en-GB", { timeZone: "Asia/Beirut" });
      const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Beirut" }).toLowerCase();
      const yest = new Date(now.getTime() - 86400_000);
      const when = day(d) === day(now) ? t("today at") : day(d) === day(yest) ? t("yesterday at") : `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Beirut" })},`;
      setV(h < 1 ? t("less than an hour ago") : `${when} ${time} (${h} ${t("h ago")})`);
    });
  }, [t]);
  return v;
}

/** No shop sells it for less: every shop checked ticks off one by one, then the verdict. */
function NoCheaper() {
  const t = useT();
  const g = useGrowth();
  const shops = g.superPriceShops ?? [];
  const [n, setN] = useState(0);
  const [all, setAll] = useState(false);
  const lastCheck = useLastCheck();
  const list = shops;
  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return setN(list.length + 1);
    setN(0);
    let i = 0;
    const id = setInterval(() => {
      i += 1;
      setN(i);
      if (i > list.length) clearInterval(id);
    }, 110);
    return () => clearInterval(id);
  }, [list.length]);
  if (!shops.length) return <p className="sp-in mt-1.5 text-xs text-muted">{t("No lower price found in the latest check. Checked twice a day.")}</p>;
  const done = n > list.length;
  return (
    <div className="sp-in mt-2">
      <div className="flex items-center gap-3">
        <span className="relative grid h-10 w-10 shrink-0 place-items-center" aria-hidden>
          <svg viewBox="0 0 36 36" className="absolute inset-0 h-10 w-10 -rotate-90">
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="#f3c4d2" strokeWidth="3" />
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="#046c4e" strokeWidth="3" strokeLinecap="round" strokeDasharray="97.4" strokeDashoffset={97.4 * (1 - Math.min(n, list.length) / Math.max(list.length, 1))} style={{ transition: "stroke-dashoffset .15s linear" }} />
          </svg>
          {done ? <span className="sp-pop text-base font-black text-[#046c4e]">✓</span> : <span className="text-[10px] font-bold tabular-nums text-muted">{Math.min(n, list.length)}</span>}
        </span>
        <div className="min-w-0">
          <p className="text-[15px] font-bold leading-tight text-ink">
            {done ? <span className="sp-pop">{t("Lowest price among")} {shops.length} {t("online shops in Lebanon")}</span> : <>{t("Checking")} {Math.min(n, list.length)}/{list.length}…</>}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#d92d20] px-1.5 py-px text-[10px] font-black uppercase tracking-wider text-white">
              <span className="relative flex h-1.5 w-1.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" /><span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-white" /></span>
              Live
            </span>
            <span>{lastCheck ? <>{t("Checked")} {lastCheck}.</> : t("Checked twice a day.")}</span>
          </p>
        </div>
      </div>
      {done && (
        <p className="sp-pop mt-2 text-xs leading-relaxed text-ink">
          {t("If one of these shops lists it for less, we")} <b>{(g.superPriceBeat ?? 0) > 0 ? `${t("go")} ${g.superPriceBeat}% ${t("below their price")}` : t("match their price")}</b>. <span className="text-muted">{t("Shelf prices only, not their promo codes or delivery fees.")}</span>{" "}
          <button type="button" onClick={() => setAll((a) => !a)} aria-expanded={all} className="font-semibold text-[#9b2c50] underline">{all ? t("Hide the shops") : `${t("See the")} ${shops.length} ${t("shops")}`}</button>
        </p>
      )}
      {done && all && (
        <ul className="sp-in mt-2 flex flex-wrap gap-1.5">
          {shops.map((name) => (
            <li key={name} className="inline-flex items-center gap-1 rounded-full border border-[#bfe3d2] bg-[#e6f4ee] px-2 py-0.5 text-xs font-medium text-[#046c4e]"><span aria-hidden>✓</span>{name}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Bag: shown once for the item just added. */
export function SuperPriceReveal({ p }: { p: SP & { name: string } }) {
  const t = useT();
  const [done, setDone] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setDone(true), 1400);
    return () => clearTimeout(id);
  }, []);
  if (!p.matchWas || p.match === undefined || !p.price) return null;
  const saved = (p.matchVs ?? p.matchWas) - p.price;
  return (
    <div className="sp-in mx-5 mt-4 rounded-xl border border-[#f3c4d2] bg-[#fff5f8] p-3 text-sm" role="status">
      <p className="flex items-center gap-2 font-semibold text-[#9b2c50]"><Mark /> {done ? "SuperPrice Guaranteed" : t("Checking the best price…")}</p>
      {done && (
        <p className="sp-pop mt-1 text-xs">
          {p.match ? `${p.match} ${t("sells it for")}` : t("Another shop sells it for")} {money(p.matchVs ?? 0)}. {t("You pay")} <b>{money(p.price)}</b>{saved > 0.009 ? ` (${money(saved)} ${t("less")})` : ""}.
        </p>
      )}
    </div>
  );
}

/** Checkout: total SuperPrice saving, and how long the prices are held. */
export function PriceGuaranteeNote({ items, className = "" }: { items: (SP & { qty?: number })[]; className?: string }) {
  const t = useT();
  const left = useCountdown();
  const sp = items.filter((i) => i.matchWas && i.match !== undefined && i.price);
  if (!sp.length) return null;
  const saved = sp.reduce((s, i) => s + ((i.matchVs ?? i.matchWas!) - i.price!) * (i.qty ?? 1), 0);
  const shops = [...new Set(sp.map((i) => i.match).filter(Boolean))];
  return (
    <div className={`sp-in rounded-xl border border-[#f3c4d2] bg-gradient-to-r from-[#fff5f8] to-white p-3 text-xs leading-relaxed ${className}`}>
      <p className="flex items-center gap-2 text-sm font-semibold text-[#9b2c50]"><Mark /> SuperPrice Guaranteed</p>
      <p className="mt-1">
        {sp.length} {sp.length === 1 ? t("item is") : t("items are")} {t("cheaper here than at")} {shops.length ? shops.join(", ") : t("other shops in Lebanon")}
        {saved > 0.009 && <> · <b>{money(saved)}</b> {t("less")}</>}.
      </p>
      {left && <p className="mt-1 text-muted">{t("SuperPrices held for")} <b className="tabular-nums text-ink">{left}</b> {t("(next price check at 3 am). One SuperPrice order per customer a day.")}</p>}
    </div>
  );
}

/** Sticker on the Add to cart button, on every product: the SuperPrice promise, with a short
 *  explanation on tap. Animated (shine + gentle bob); still for visitors who reduce motion. */
export function SuperPriceSticker({ p }: { p: SP }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const cheaper = !!p.matchWas && p.match !== undefined;
  if (p.pmLose) return null;
  return (
    <span className="absolute -top-3 right-2 z-10">
      <button
        type="button"
        onClick={(e) => (e.stopPropagation(), setOpen((o) => !o))}
        aria-expanded={open}
        className="sp-sticker flex items-center gap-1 whitespace-nowrap rounded-full border border-[#f3c4d2] bg-[#fdecef] px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-[#9b2c50] shadow-sm"
      >
        <span className="sp-spin inline-grid"><Mark /></span> SuperPrice {t("Guaranteed")}
      </button>
      {open && (
        <span role="dialog" className="sp-in absolute right-0 top-7 w-64 rounded-xl border border-line bg-white p-3 text-left text-xs font-normal normal-case leading-relaxed text-ink shadow-lg">
          <b className="flex items-center gap-1.5 text-[#9b2c50]"><Mark /> SuperPrice Guaranteed</b>
          <span className="mt-1 block">
            {cheaper
              ? `${p.match || t("Another shop")} ${t("sells it for")} ${money(p.matchVs ?? 0)}. ${t("Here it's")} ${money(p.price ?? 0)}.`
              : p.cmpVs !== undefined
                ? `${t("Price compared:")} ${p.cmpShop || t("another shop")} ${money(p.cmpVs)}, SuperYou ${money(p.price ?? 0)}.`
                : t("We compare our prices with other shops in Lebanon twice a day. When one lists it for less, we lower ours to match.")}
          </span>
          <span className="mt-1 block text-muted">{t("Original products only. Limited quantity per order; one SuperPrice order a day.")}</span>
        </span>
      )}
    </span>
  );
}

/** Product page price: our normal price first, then the SuperPrice discount comes off it. */
export function SuperPriceTag({ was, price }: { was: number; price: number }) {
  const t = useT();
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(false);
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const id = setTimeout(() => setOn(true), reduce ? 0 : 1100);
    return () => clearTimeout(id);
  }, [was, price]);
  const off = was - price;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-3">
      <span className={`pdp-price font-bold transition-all duration-500 ${on ? "text-lg text-muted line-through decoration-[#a94468]" : "text-3xl"}`}>{money(was)}</span>
      {on ? (
        <>
          <span className="sp-pop pdp-price text-3xl font-bold text-[#9b2c50]">{money(price)}</span>
          <span className="sp-pop sp-shine inline-flex items-center gap-1 rounded-full bg-[#fdecef] px-2.5 py-1 text-sm font-bold text-[#9b2c50]"><Mark /> SuperPrice −{money(off)} · {fmtPct(off / was)}</span>
        </>
      ) : (
        <span className="flex items-center gap-2 text-xs text-muted"><span className="sp-scan relative h-1 w-14 overflow-hidden rounded-full bg-[#f3c4d2]" aria-hidden />{t("Checking other shops…")}</span>
      )}
    </span>
  );
}

/** The Add to cart button itself announces SuperPrice: its label rolls between "Add to cart" and
 *  "SuperPrice guaranteed" (and turns rose for that moment), then back. No sticker on top of it.
 *  Stops rolling while touched, hovered or focused; still for visitors who reduce motion. */
export function SuperPriceButton({ label, onClick, className = "", show = true, short = false }: { label: string; onClick: (e: React.MouseEvent<HTMLButtonElement>) => void; className?: string; show?: boolean; short?: boolean }) {
  const t = useT();
  const [sp, setSp] = useState(false);
  const [hold, setHold] = useState(false);
  // The full "SuperPrice guaranteed" only when the button is wide enough; otherwise "SuperPrice ✓".
  const ref = useRef<HTMLButtonElement>(null);
  const [narrow, setNarrow] = useState(short);
  useEffect(() => {
    const el = ref.current;
    if (!el || short) return;
    const ro = new ResizeObserver(([e]) => setNarrow(e.contentRect.width < 250));
    ro.observe(el);
    return () => ro.disconnect();
  }, [short]);
  useEffect(() => {
    if (!show || hold || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setSp(false); return; }
    let on = false;
    let id = setTimeout(function flip() { on = !on; setSp(on); id = setTimeout(flip, on ? 2200 : 3600); }, 2400);
    return () => clearTimeout(id);
  }, [show, hold]);
  return (
    <button
      ref={ref}
      onClick={onClick}
      onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}
      aria-label={show ? `${label}, SuperPrice ${t("guaranteed")}` : label}
      className={`sp-roll relative overflow-hidden transition-colors duration-500 ${sp ? "is-sp" : ""} ${className}`}
    >
      <span aria-hidden className={`block transition-all duration-500 ${sp ? "-translate-y-[150%] opacity-0" : "translate-y-0 opacity-100"}`}>{label}</span>
      {show && (
        <span aria-hidden className={`absolute inset-0 flex items-center justify-center gap-1.5 whitespace-nowrap px-3 transition-all duration-500 ${sp ? "translate-y-0 opacity-100" : "translate-y-[150%] opacity-0"}`}>
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white text-[11px] font-black text-[#9b2c50]">S</span>
          {/* Narrow buttons (the floating bar on phones) say less, so nothing is cut off. */}
          <span className={`truncate font-bold ${narrow ? "text-[15px]" : "text-[16px]"}`}>{narrow ? <>SuperPrice <span aria-hidden>✓</span></> : <>SuperPrice {t("guaranteed")}</>}</span>
        </span>
      )}
    </button>
  );
}

type CheckRes =
  | { status: "offer"; code: string; price: number; was: number; theirs: number; site: string; expires: string; sent: boolean; waNumber: string; gift?: { points: number; samples: number } }
  | { status: "already"; ours: number; theirs: number; site: string }
  | { status: "review"; reason: string; waNumber: string }
  | { error: string };

/** "Found it cheaper?": paste the other shop's link + WhatsApp number → instant SuperPrice code (or the team checks). */
/** A screenshot resized in the browser (long side ≤ 1600 px, JPEG) so it uploads quickly and stays readable. */
async function shrinkShot(f: File): Promise<string> {
  const bm = await createImageBitmap(f);
  const k = Math.min(1, 1600 / Math.max(bm.width, bm.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(bm, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

function CheaperCheck({ item, name, mustChoose = false }: { item: { id: string } & Record<string, unknown>; name: string; mustChoose?: boolean }) {
  const t = useT();
  const { add, setCode, setDrawerOpen } = useShop();
  const gift = (useGrowth() as { superPriceGift?: { points: number; samples: number } }).superPriceGift;
  const giftLine = [gift?.points ? `${gift.points} ${t("Club points")}` : "", gift?.samples ? `${t("a free pack of")} ${gift.samples} ${t("samples")}` : ""].filter(Boolean).join(" + ");
  const [url, setUrl] = useState("");
  const [shot, setShot] = useState<{ data: string; name: string } | null>(null);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<CheckRes | null>(null);
  useEffect(() => { try { const ph = localStorage.getItem("sy-wa-phone"); if (ph) setPhone(ph); } catch {} }, []);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setRes(null);
    try { localStorage.setItem("sy-wa-phone", phone); } catch {}
    const r = await fetch("/api/superprice/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ productId: item.id, ...(url.trim() ? { url: url.trim() } : shot ? { image: shot.data } : { url }), phone, consent: true }) }).then((x) => x.json()).catch(() => ({ error: t("Something went wrong. Try again.") }));
    setRes(r); setBusy(false);
  };
  return (
    <span className="sp-in mt-1 block w-full rounded-xl border border-line bg-white p-3 text-xs">
      {!res || "error" in res ? (
        <form onSubmit={send} className="grid gap-2">
          <b className="text-[13px]">{t("Found it cheaper?")} <span className="font-normal">{t("We match their price")}{giftLine ? <> {t("and add a gift")}: <b>{giftLine}</b></> : null}. {t("Paste the other shop's link for")} {name}</span></b>
          <input required={!shot} type="url" inputMode="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} className="min-h-[40px] rounded-lg border border-line px-3 text-sm" />
          {/* No link handy? A screenshot of the other shop's product page works too: we read it and check that shop's live price. */}
          <label className="flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-dashed border-line px-3 text-sm text-muted">
            <span aria-hidden>📷</span>
            <span className="min-w-0 flex-1 truncate">{shot ? `${t("Screenshot added")}: ${shot.name}` : t("Or upload a screenshot of their product page")}</span>
            {shot && <button type="button" onClick={(e) => { e.preventDefault(); setShot(null); }} className="text-[12px] font-semibold underline">{t("Remove")}</button>}
            <input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setShot({ data: await shrinkShot(f), name: f.name }); }} />
          </label>
          <input required type="tel" inputMode="tel" autoComplete="tel" placeholder={t("Your WhatsApp number")} value={phone} onChange={(e) => setPhone(e.target.value)} className="min-h-[40px] rounded-lg border border-line px-3 text-sm" />
          <span className="text-muted">{t("We check the price right away and send your offer on WhatsApp. By sending, you agree to get this offer on WhatsApp.")}</span>
          {res && "error" in res && <span className="text-[#b42318]">{res.error}</span>}
          <button disabled={busy} className="min-h-[40px] rounded-full bg-ink px-4 text-sm font-semibold text-white disabled:opacity-60">{busy ? (shot && !url.trim() ? t("Reading your screenshot…") : t("Checking…")) : t("Check the price")}</button>
        </form>
      ) : res.status === "offer" ? (
        <span className="grid gap-2">
          <b className="text-[14px] text-[#046c4e]">✓ {t("Price matched")}: ${res.price.toFixed(2)} <s className="font-normal text-muted">${res.was.toFixed(2)}</s></b>
          {res.gift && (res.gift.points > 0 || res.gift.samples > 0) && (
            <span className="rounded-lg bg-[#fdf2f6] px-2.5 py-1.5 text-[12px]">🎁 <b>{t("Your gift")}:</b> {[res.gift.points ? `${res.gift.points} ${t("Club points")}` : "", res.gift.samples ? `${t("a free pack of")} ${res.gift.samples} ${t("samples")}` : ""].filter(Boolean).join(" + ")}. {t("The samples come with your order; the points are added when it's delivered.")}</span>
          )}
          <span>{t("Code")} <b className="font-mono tracking-widest">{res.code}</b> {res.sent ? t("is on its way to your WhatsApp.") : ""} {t("Valid 48 hours, for this product, with this WhatsApp number.")}</span>
          {mustChoose ? (
            // Several shades or sizes and none chosen yet: keep the code and send the shopper to pick one.
            <button type="button" onClick={() => { setCode(res.code); document.querySelector("[data-variant-chooser]")?.scrollIntoView({ behavior: "smooth", block: "center" }); }} className="min-h-[40px] rounded-full bg-ink px-4 text-sm font-semibold text-white">{t("Keep my code and choose a shade")}</button>
          ) : (
            <button type="button" onClick={() => { add(item as never, 1); setCode(res.code); setDrawerOpen(true); }} className="min-h-[40px] rounded-full bg-ink px-4 text-sm font-semibold text-white">{t("Add to bag with my SuperPrice")}</button>
          )}
        </span>
      ) : res.status === "already" ? (
        <span className="grid gap-2">
          <span><b>{t("Good news: our price is already lower.")}</b> {t("That shop lists it at")} ${res.theirs.toFixed(2)}; {t("ours is")} ${res.ours.toFixed(2)}.</span>
          <button type="button" onClick={() => { setRes(null); setUrl(""); setShot(null); }} className="justify-self-start text-[12px] font-semibold underline underline-offset-2">{t("Check another link")}</button>
        </span>
      ) : (
        <span className="grid gap-2">
          <b>{t("Thanks! Our team is checking this one and will reply on WhatsApp shortly.")}</b>
          <a href={`https://wa.me/${res.waNumber}?text=${encodeURIComponent(`${t("Hi, I found a lower price for")} ${name}: ${url || t("(screenshot sent on the website)")}`)}`} target="_blank" rel="noreferrer" className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-[#25D366] px-4 text-sm font-semibold text-white">{t("Chat with us on WhatsApp")}</a>
        </span>
      )}
    </span>
  );
}
