import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MARKET } from "@/lib/market-mode";
import { SellerLogin } from "@/components/market/SellerLogin";

export const metadata: Metadata = { title: "Sign in · Seller Central", robots: { index: false, follow: false } };

export default function SellerLoginPage() {
  if (!MARKET) notFound();
  return <div className="container-x flex justify-center py-10 md:py-16"><SellerLogin /></div>;
}
