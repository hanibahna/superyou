// Marketplace copy of the shop (Vercel project "superyou-market", git branch "marketplace").
// Set NEXT_PUBLIC_MARKET_MODE=1 on that project only. The live shop never sets it.
export const MARKET = process.env.NEXT_PUBLIC_MARKET_MODE === "1";
