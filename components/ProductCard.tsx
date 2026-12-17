"use client";

import { deliveryBy } from "@/lib/growth";

import Link from "next/link";
import { ShipBadge } from "./ShipBadge";
import { shortName, cleanName, discountPct, type AnyProduct } from "@/lib/data/catalog";
import { money } from "@/lib/format";
import { useGrowth, useLabels, useT } from "@/lib/site-context";
import { useShop, type ProductSnap } from "@/lib/store";
import { Stars } from "./Stars";
import { HeartIcon } from "./Icons";
import { ProductImage } from "./ProductImage";
import { bfConfetti } from "./BlackFriday";
import { BfLogo } from "./BfLogo";
import { ProductLabels, useLabelCorner } from "./ProductLabels";

type Card = (AnyProduct | ProductSnap) & { variantCount?: number; priceMax?: number; rating?: number; reviewCount?: number; seller?: string; mk?: { seller: string; sellerSlug: string; days: number; n: number; from: number } };

export function ProductCard({ product }: { product: Card }) {
  const tx = useT();
  const { add, toggleWish, isWished } = useShop();
  const pct = discountPct(product);
  const wished = isWished(product.id);
  const multi = (product.variantCount ?? 1) > 1;
  const href = `/products/${product.slug}/`;
  const t = useT();
  const { reviews } = useGrowth();
  const labelIds = "labels" in product ? product.labels : undefined;
  const tlTaken = useLabelCorner(labelIds, pct, "tl");
  const badgesOn = useLabels() !== undefined; // Admin → Product labels on/off also hides the Black Friday sticker

  return (
    <div className="pcard group relative flex h-full flex-col rounded-xl border border-line bg-white p-3 transition hover:shadow-md">
      <Link href={href} className="relative block overflow-hidden rounded-lg">
        <ProductImage product={product} width={480} className="pimg aspect-square w-full transition duration-300 group-hover:scale-105" />
        <ProductLabels ids={labelIds} pct={pct} />
        {badgesOn && "bf" in product && product.bf && !tlTaken && <BfLogo variant="pill" animated={false} className="pointer-events-none absolute start-2 top-2 z-10 h-6 w-auto" />}
      </Link>
      <div className="mt-3 flex flex-1 flex-col">
        <div className="flex items-center justify-between gap-2">
          <p className="pbrand truncate text-xs font-semibold uppercase tracking-wide text-muted">{product.brand}</p>
          <button
            onClick={() => toggleWish(product)}
            aria-label={wished ? tx("Remove from wishlist") : tx("Add to wishlist")}
            className={`-my-1.5 -me-1.5 shrink-0 rounded-full p-1.5 ${wished ? "text-sale" : "text-muted hover:text-ink"}`}
          >
            <HeartIcon filled={wished} width={18} height={18} />
          </button>
        </div>
        <Link href={href} className="pname mt-0.5 line-clamp-2 text-sm font-medium leading-snug hover:text-brand-600">
          {shortName(product.brand, product.name)}
        </Link>
        {reviews.showOnCards && !!product.reviewCount && product.rating && <div className="mt-1"><Stars value={product.rating} count={product.reviewCount} size={12} /></div>}
        {multi && <p className="mt-0.5 text-xs text-muted">{product.variantCount} {t("options")}</p>}
        <ShipBadge quiet p={product as Parameters<typeof ShipBadge>[0]["p"]} className="mt-1.5 self-start" />
        <div className="mt-auto pt-2">
          <div className="flex items-baseline gap-2">
            <span className={`font-semibold ${pct ? "text-sale" : ""}`}>
              {product.price > 0 ? <>{multi && product.priceMax && product.priceMax > product.price ? `${t("From")} ` : ""}{money(("matchWas" in product && product.matchWas) || product.price)}</> : t("Sold out")}
            </span>
            {pct && <span className="text-xs text-muted line-through">{money(product.compareAt!)}</span>}
          </div>
          {/* Marketplace copy: who sells the offer shown, when it arrives, and the other offers. */}
          {product.mk && (
            <div className="mt-1 space-y-0.5 text-[11.5px] leading-snug text-muted">
              <p className="truncate">Sold by <span className="text-ink">{product.mk.seller}</span></p>
              <p>Arrives by <b className="text-ink">{deliveryBy(String(product.mk.days)).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</b></p>
              {product.mk.n > 1 && <Link href={href} className="block text-[#007185] hover:underline">{product.mk.n - 1} more offer{product.mk.n > 2 ? "s" : ""}</Link>}
            </div>
          )}
          {!product.inStock ? (
            <button disabled className="tap mt-2 w-full cursor-not-allowed rounded-lg bg-line py-2 text-sm font-semibold text-muted">{t("Sold out")}</button>
          ) : multi ? (
            <Link href={href} className="buy-alt tap mt-2 block w-full rounded-lg border border-brand-500 py-2 text-center text-sm font-semibold text-brand-600 transition hover:bg-brand-50">
              {t("Choose option")}
            </Link>
          ) : (
            <button onClick={(e) => { add(product); if ("bf" in product && product.bf) bfConfetti(e.clientX, e.clientY); }} className="buy tap mt-2 w-full rounded-lg bg-brand-500 py-2 text-sm font-semibold text-white transition hover:bg-brand-600">
              {t("Add to bag")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
