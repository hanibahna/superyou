import "server-only";
import { memo } from "@/lib/memo";
import type { PromoCtx } from "@/lib/promo-clean";

/** Which campaigns are running right now (for hiding old campaign copy). Cached 30 s. */
export function promoCtx(): Promise<PromoCtx> {
  return memo(`promo:ctx:${Math.floor(Date.now() / 30000)}`, 30_000, async () => {
    const [{ bfPublic }, { getXmas }, { isLive }, { getGrowth }] = await Promise.all([import("@/lib/bf-public"), import("@/lib/xmas-store"), import("@/lib/xmas"), import("@/lib/growth-store")]);
    const [bf, x, g] = await Promise.all([bfPublic().catch(() => null), getXmas().catch(() => null), getGrowth().catch(() => null)]);
    const day = new Date(Date.now() + 2 * 3600e3);
    return {
      bf: !!bf && (bf.phase === "soon" || bf.phase === "live"),
      xmas: !!x && isLive(x),
      advent: !!g?.advent.enabled && day.getUTCMonth() === 11 && day.getUTCDate() <= 24,
    };
  }).catch(() => ({ bf: false, xmas: false, advent: false }));
}
