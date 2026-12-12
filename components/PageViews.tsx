"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { countPageView } from "@/lib/popup-gate";

/** Counts pages viewed this visit (for the one-pop-up-per-visit rule, lib/popup-gate.ts). */
export function PageViews() {
  const path = usePathname();
  useEffect(() => countPageView(), [path]);
  return null;
}
