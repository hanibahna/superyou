// Where the floating WhatsApp and Ask AI buttons show.
// Phones: only where they can't sit over a product's Add to bag (home, guides, info pages…). Product pages,
// the bag and listings have a WhatsApp/pharmacist link in the page itself. Checkout: never, on any screen.
export function floatMode(path: string): "all" | "desktop" | "none" {
  const p = path.replace(/^\/(ar|fr)(?=\/|$)/, "") || "/";
  // Checkout, and product pages (their own "Ask a pharmacist / Ask AI" row): never, on any screen.
  if (/^\/(checkout|pay|products)(\/|$)/.test(p)) return "none";
  if (/^\/(cart|skin-scan|shop|collections)(\/|$)/.test(p) || /^\/brands\/[^/]+\/?$/.test(p)) return "desktop";
  return "all";
}
