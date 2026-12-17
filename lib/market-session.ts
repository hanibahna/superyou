import "server-only";
import { cookies } from "next/headers";
import { MARKET } from "@/lib/market-mode";
import { getSeller, readSellerToken, SELLER_COOKIE, SELF, type Seller } from "@/lib/market";

/** The seller signed in on this browser (marketplace copy only). */
export async function currentSeller(): Promise<Seller | null> {
  if (!MARKET) return null;
  const id = readSellerToken((await cookies()).get(SELLER_COOKIE)?.value);
  if (!id || id === SELF) return null;
  const s = await getSeller(id);
  return s; // any status: a seller still setting up (or paused) can still sign in to Seller Central
}
