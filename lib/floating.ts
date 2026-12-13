// Where the floating WhatsApp and Ask AI buttons show.
// Phones: only where they can't sit over a product's Add to bag (home, guides, info pages…). Product pages,
// the bag and listings have a WhatsApp/pharmacist link in the page itself. Checkout: never, on any screen.
export function floatMode(path: string): "all" | "desktop" | "none" {
  const p = path.replace(/^\/(ar|fr)(?=\/|$)/, "") || "/";
  if (/^\/(checkout|pay)(\/|$)/.test(p)) return "none";
  if (/^\/(products|cart|skin-scan|shop|collections)(\/|$)/.test(p) || /^\/brands\/[^/]+\/?$/.test(p)) return "desktop";
  return "all";
}
