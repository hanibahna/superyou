"use client";

import { resolveLabels } from "@/lib/labels";
import { useLabels } from "@/lib/site-context";

// The labels set in Admin → Product labels, one per photo corner (discount labels only on sale).
const POS = { tl: "left-2 top-2", tr: "right-2 top-2", bl: "left-2 bottom-2", br: "right-2 bottom-2" } as const;

export function ProductLabels({ ids, pct, size = "sm" }: { ids?: string[]; pct?: number | null; size?: "sm" | "lg" }) {
  const shown = resolveLabels(ids, useLabels(), pct);
  if (!shown.length) return null;
  return (
    <>
      {shown.map((l) => (
        <span
          key={l.id}
          className={`plabel pointer-events-none absolute z-[5] font-bold leading-none tracking-wide ${POS[l.corner]} ${l.shape === "pill" ? "rounded-full" : "rounded-[3px]"} ${size === "lg" ? "px-3 py-1.5 text-sm" : "px-2 py-1 text-[11px]"}`}
          style={{ background: l.bg, color: l.fg }}
        >
          {l.text}
        </span>
      ))}
    </>
  );
}

/** True when a label takes this corner (so a built-in sticker there steps aside). */
export function useLabelCorner(ids: string[] | undefined, pct: number | null | undefined, corner: "tl" | "tr" | "bl" | "br") {
  return resolveLabels(ids, useLabels(), pct).some((l) => l.corner === corner);
}
