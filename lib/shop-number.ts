// Customer-facing numbers (owner's request, 4 Dec 2026):
// - +961 81 743 210 is the shop's contact number and the number behind every WhatsApp button, and the
//   team's WhatsApp. It replaces +961 70 777 608 (old team number) and +961 76 628 656 on buttons.
// - Old saved settings holding either earlier number show the new one instead.
// - +961 76 628 656 stays the website's Cloud API number for automated messages (order updates,
//   START opt-ins, WhatsApp price codes, live-chat relay); those flows answer only on that number.
// 9 Dec 2026: the contact number moved to the new WhatsApp Business account +961 71 512 560;
// saved settings still holding 81 743 210 show the new number too.
export const CONTACT_PHONE = "+961 71 512 560";
export const CONTACT_WA = "96171512560";
export const SHOP_PHONE = "+961 76 628 656"; // Cloud API sending number
export const SHOP_WA = "96176628656";
const OLD = /(?:\+?\s*961[\s.-]*)?0?(?:70[\s.-]*777[\s.-]*608|76[\s.-]*628[\s.-]*656|81[\s.-]*743[\s.-]*210)/g;
const isOld = (d: string) => d.endsWith("70777608") || d.endsWith("76628656") || d.endsWith("81743210");

/** Text with an earlier number replaced by the contact number. */
export const noTeamText = (s: string) => (s ? s.replace(OLD, CONTACT_PHONE) : s);
/** A WhatsApp button number in digits: an earlier number becomes the contact WhatsApp. */
export const noTeamWa = (s: string) => (s && isOld(s.replace(/\D/g, "")) ? CONTACT_WA : s);
/** Team numbers that receive alerts/relayed chats: the old team number becomes the new one. */
// The shop's own sending number (76 628 656) can't be a team number either: messages to it never reach
// a phone (that is what stopped chats reaching 81 743 210 on 4 Dec 2026).
export const newTeamWa = (s: string) => (s && isOld(s.replace(/\D/g, "")) ? CONTACT_WA : s);
