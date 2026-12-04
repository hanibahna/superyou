import Link from "next/link";
import { redirect } from "next/navigation";
import { ProductCard } from "@/components/ProductCard";
import { HuntPanel, MusicButton, XmasCountdown } from "@/components/Xmas";
import { getGrowth } from "@/lib/growth-store";
import { getT } from "@/lib/i18n-server";
import { cardsFor } from "@/lib/listing";
import { getXmas, xmasPublic } from "@/lib/xmas-store";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return { title: "Christmas at SuperYou", description: "Christmas gifts in skincare, make-up, fragrance and wellness, a countdown to Christmas, an advent calendar and a gift hunt.", ...(await (await import("@/lib/seo")).canonical("/christmas/")) };
}

export default async function ChristmasPage() {
  const [x, cfg, g, t] = await Promise.all([xmasPublic(), getXmas(), getGrowth(), getT()]);
  if (!x.on) redirect("/shop/");
  const col = cfg.page.collection.trim();
  // Gift ideas: brands taken in turn (best offer of each first), so the grid isn't one brand.
  const pool = (await cardsFor(col ? { kind: "collection", value: col } : { kind: "sale", value: "" }, 400, "discount").catch(() => [])).filter((c) => c.image);
  const byBrand = new Map<string, typeof pool>();
  for (const c of pool) byBrand.set(c.brand, [...(byBrand.get(c.brand) ?? []), c]);
  const gifts: typeof pool = [];
  for (let round = 0; gifts.length < 16 && round < 4; round++) for (const l of byBrand.values()) if (l[round] && gifts.length < 16) gifts.push(l[round]);
  const now = new Date(Date.now() + 2 * 3600e3);
  const adventOn = g.advent.enabled && now.getUTCMonth() === 11 && now.getUTCDate() <= 24;
  return (
    <div className="pb-16">
      <section className="relative overflow-hidden text-center text-[#fbf2df]" style={{ background: "radial-gradient(90% 120% at 50% 0%,#2c5d47 0%,#173d2f 45%,#0c2219 100%)" }}>
        <div className="pointer-events-none absolute inset-0 opacity-40" style={{ background: "radial-gradient(40% 30% at 15% 20%,rgba(255,200,120,.25),transparent),radial-gradient(35% 30% at 85% 30%,rgba(255,200,120,.18),transparent)" }} aria-hidden />
        <div className="container-x relative py-14 md:py-20">
          <p className="text-xs uppercase tracking-[0.4em] text-[#e8c06a]">{t("Season's greetings")}</p>
          <h1 className="mt-3 font-serif text-4xl font-semibold md:text-6xl">{t(cfg.page.title || "Christmas at SuperYou")}</h1>
          {cfg.page.intro && <p className="mx-auto mt-4 max-w-xl text-white/75">{t(cfg.page.intro)}</p>}
          {x.countdown && <div className="mt-9"><p className="mb-3 text-sm text-white/70">{t("Christmas morning in")}</p><XmasCountdown variant="big" /></div>}
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <a href="#gifts" className="rounded-full bg-[#e8c06a] px-6 py-3 text-sm font-bold text-[#1b2a22]">{t("Shop gifts")}</a>
            {x.hunt && <a href="#hunt" className="rounded-full border border-white/30 px-6 py-3 text-sm font-semibold">🎁 {t("Gift hunt")}</a>}
            {adventOn && <Link href="/advent/" className="rounded-full border border-white/30 px-6 py-3 text-sm font-semibold">{t("Advent calendar")}</Link>}
          </div>
          {x.music !== "off" && <MusicButton label className="mt-5 inline-flex items-center rounded-full px-4 py-2 text-sm text-[#f7dc95] hover:bg-white/10" />}
        </div>
      </section>

      <div className="container-x mt-10 space-y-12">
        {x.hunt && <HuntPanel x={x} />}

        {adventOn && (
          <Link href="/advent/" className="flex flex-col items-center justify-between gap-4 rounded-3xl border border-[#a3202c]/15 bg-[#fbf3ee] p-6 md:flex-row md:p-8">
            <div className="text-center md:text-start">
              <p className="text-xs uppercase tracking-[0.3em] text-[#a3202c]">{t("Advent calendar")}</p>
              <p className="mt-1 font-serif text-2xl font-semibold text-ink">{t("A door to open every day until the 24th")}</p>
              <p className="mt-1 text-sm text-muted">{t("Today's door is open. Come back tomorrow for the next one.")}</p>
            </div>
            <span className="rounded-full bg-[#a3202c] px-6 py-3 text-sm font-bold text-white">{t("Open today's door")} →</span>
          </Link>
        )}

        {gifts.length > 0 && (
          <section id="gifts" className="scroll-mt-28">
            <div className="mb-5 text-center">
              <p className="text-xs uppercase tracking-[0.3em] text-[#a3202c]">{t("Gift ideas")}</p>
              <h2 className="mt-1 font-serif text-3xl font-semibold">{t("Something lovely for everyone")}</h2>
            </div>
            <div className="pgrid grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{gifts.map((p) => <ProductCard key={p.slug} product={p} />)}</div>
            <div className="mt-6 text-center"><Link href={col ? `/collections/${col}/` : "/shop/?sale=1"} className="inline-block rounded-full border border-ink px-6 py-3 text-sm font-semibold">{t("See more gifts")}</Link></div>
          </section>
        )}
      </div>
    </div>
  );
}
