// The team's own WhatsApp (+961 70 777 608) is never shown to customers (owner's request, 3 Dec 2026):
// anything customer-facing uses the shop's WhatsApp number instead, even if an old saved setting still
// holds the team number. Internal alerts to the team phone are not affected.
export const SHOP_PHONE = "+961 76 628 656";
export const SHOP_WA = "96176628656";
const TEAM = /(?:\+?\s*961[\s.-]*)?0?70[\s.-]*777[\s.-]*608/g;

/** Text with the team number replaced by the shop number. */
export const noTeamText = (s: string) => (s ? s.replace(TEAM, SHOP_PHONE) : s);
/** A WhatsApp number in digits: the team number becomes the shop number. */
export const noTeamWa = (s: string) => (s && s.replace(/\D/g, "").endsWith("70777608") ? SHOP_WA : s);
