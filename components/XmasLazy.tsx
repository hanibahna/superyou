"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import type { XmasPublic } from "@/lib/xmas";

// Christmas extras are loaded only where and when they're used, so every other page stays light:
// the dance show and its music only on the home page and /christmas, the snow and gift-hunt layer
// after the page has loaded (it was part of every page's main code before).
const DanceLauncher = dynamic(() => import("@/components/XmasDance").then((m) => m.DanceLauncher), { ssr: false });
const XmasFx = dynamic(() => import("@/components/Xmas").then((m) => m.XmasFx), { ssr: false });

export function XmasDanceLazy({ x }: { x: XmasPublic }) {
  const path = (usePathname() ?? "").replace(/^\/(ar|fr)(?=\/|$)/, "") || "/";
  if (!(path === "/" || path.startsWith("/christmas"))) return null;
  return <DanceLauncher x={x} />;
}

export function XmasFxLazy({ x }: { x: XmasPublic }) {
  return <XmasFx x={x} />;
}
