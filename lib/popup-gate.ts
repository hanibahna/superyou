"use client";

// One pop-up per visit, and none on the first page: a shopper who just landed sees the page they came for.
// Counts pages viewed in this browser tab session; the first pop-up to open by itself claims the visit.
const PV = "sy:pv", CLAIM = "sy:popup-visit";
const ss = () => { try { return window.sessionStorage; } catch { return null; } };

export function countPageView() {
  const s = ss();
  if (s) s.setItem(PV, String(Number(s.getItem(PV) ?? 0) + 1));
}

/** May a pop-up open by itself now? Only from the second page of the visit, and only if no other has. */
export function mayAutoOpen(): boolean {
  const s = ss();
  if (!s) return false;
  return Number(s.getItem(PV) ?? 0) >= 2 && !s.getItem(CLAIM);
}

/** Call when a pop-up opens by itself: no other one will this visit. */
export function claimAutoOpen(id: string) {
  ss()?.setItem(CLAIM, id);
}
