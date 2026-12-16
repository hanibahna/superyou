// WhatsApp messaging: types, defaults, validation and helpers. Client-safe (no secrets here —
// the access token and IDs live in Vercel environment variables).

import { z } from "zod";

/** Normalise a phone number to WhatsApp's international digits (Lebanon by default). */
export function normPhone(raw: string, country = "961"): string {
  let d = (raw || "").replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = country + d.slice(1);
  else if (d.length <= 8) d = country + d; // local Lebanese number without the leading 0 (e.g. 81743210)
  return /^\d{8,15}$/.test(d) ? d : "";
}

// ── Contacts ─────────────────────────────────────────────

export type Contact = {
  phone: string; // international digits, e.g. 96181743210
  name: string;
  email: string;
  updates: boolean; // order / booking messages
  offers: boolean; // marketing opt-in
  optInAt?: string;
  optOutAt?: string;
  sources: string[]; // checkout, booking, newsletter, import, manual
  tags: string[];
  orders: number;
  spent: number;
  lastOrderAt?: string;
  brands: string[]; // brands bought
  categories: string[]; // categories bought
  services: string[]; // services booked / events joined
  lastInboundAt?: string; // last message from the customer (24-hour reply window)
  createdAt: string;
};

// ── Automations ─────────────────────────────────────────

export type AutomationKey = "orderPlaced" | "orderConfirmed" | "orderShipped" | "orderDelivered" | "bookingReceived" | "bookingConfirmed" | "bookingReminder" | "welcomeOptIn" | "welcomeCode" | "reviewRequest" | "reorderReminder" | "clubReward" | "birthday" | "cartReminder" | "giftCardSent" | "subscriptionStarted" | "subscriptionReminder" | "subscriptionUnlocked" | "skinScanResult" | "skinScanSamples" | "skinScanFollowUp" | "backInStock" | "supplierOrder" | "pickupRequest" | "opsUpdate" | "courierDetails" | "welcomeWeek" | "priceDrop" | "routinePlan";

export type Automation = {
  enabled: boolean;
  template: string; // approved template name in Meta
  language: string; // e.g. en, ar
  params: string[]; // body variables in order, using {{tokens}} like {{first_name}}
};

export const automationInfo: Record<AutomationKey, { label: string; when: string; tokens: string[]; category: "UTILITY" | "MARKETING" }> = {
  orderPlaced: { label: "Order received", when: "As soon as a customer places an order", tokens: ["first_name", "order_id", "total", "items", "link"], category: "UTILITY" },
  orderConfirmed: { label: "Order confirmed", when: "When you set an order to Confirmed", tokens: ["first_name", "order_id", "total", "link"], category: "UTILITY" },
  orderShipped: { label: "Order on its way", when: "When you set an order to Shipped", tokens: ["first_name", "order_id", "link", "courier", "tracking", "tracking_link"], category: "UTILITY" },
  orderDelivered: { label: "Order delivered", when: "When you set an order to Delivered", tokens: ["first_name", "order_id"], category: "UTILITY" },
  bookingReceived: { label: "Booking received", when: "When someone books a service or signs up for an event", tokens: ["first_name", "service", "date", "time"], category: "UTILITY" },
  bookingConfirmed: { label: "Booking confirmed", when: "When you set a booking to Confirmed", tokens: ["first_name", "service", "date", "time"], category: "UTILITY" },
  bookingReminder: { label: "Appointment reminder", when: "The day before (sent each morning around 10:00)", tokens: ["first_name", "service", "date", "time"], category: "UTILITY" },
  welcomeOptIn: { label: "Welcome to offers", when: "When someone first opts in to WhatsApp offers", tokens: ["first_name"], category: "MARKETING" },
  welcomeCode: { label: "Welcome discount code", when: "When someone signs up through the pop-up with their WhatsApp number", tokens: ["first_name", "code", "percent", "days"], category: "MARKETING" },
  reviewRequest: { label: "Review request", when: "A day after an order is set to Delivered", tokens: ["first_name", "order_id", "link"], category: "MARKETING" },
  supplierOrder: { label: "Order to supplier (NeoVitale)", when: "When an order with the supplier's products is placed: label + pick list link", tokens: ["order_id", "items", "link"], category: "UTILITY" },
  pickupRequest: { label: "Pickup request to courier", when: "When the supplier marks an order ready for pickup", tokens: ["order_id", "pickup_address", "deliver_to", "collect", "link"], category: "UTILITY" },
  courierDetails: { label: "Delivery details to courier", when: "When the parcel's QR label is scanned: customer's name, address, phone and cash to collect, only to the courier's WhatsApp", tokens: ["po", "name", "address", "phone", "collect", "link"], category: "UTILITY" },
  opsUpdate: { label: "Order update to our team", when: "Picked up by the courier, delivered (with photo), payment due to the supplier", tokens: ["order_id", "update", "link"], category: "UTILITY" },
  backInStock: { label: "Back in stock", when: "When a sold-out product someone asked about is available again", tokens: ["first_name", "product", "link"], category: "UTILITY" },
  reorderReminder: { label: "Time to restock", when: "When a product bought earlier is likely running out", tokens: ["first_name", "product", "link"], category: "MARKETING" },
  clubReward: { label: "Club reward voucher", when: "When a member's points turn into a voucher", tokens: ["first_name", "code", "value", "points"], category: "MARKETING" },
  birthday: { label: "Birthday gift", when: "On the member's birthday (morning)", tokens: ["first_name", "code", "percent"], category: "MARKETING" },
  giftCardSent: { label: "Gift card received", when: "When a gift card bought on the site is paid — sent to the person receiving it", tokens: ["first_name", "from", "amount", "code", "message", "link"], category: "UTILITY" },
  subscriptionStarted: { label: "Subscription started", when: "When a customer subscribes to monthly or quarterly delivery", tokens: ["first_name", "items", "every", "next_date", "link"], category: "UTILITY" },
  subscriptionReminder: { label: "Subscription delivery coming", when: "3 days before the next subscription order is placed", tokens: ["first_name", "items", "next_date", "total", "link"], category: "UTILITY" },
  subscriptionUnlocked: { label: "Subscription discount unlocked", when: "When a subscriber completes the deliveries that unlock their discount", tokens: ["first_name", "deliveries", "percent", "rebate", "next_date", "link"], category: "UTILITY" },
  skinScanResult: { label: "SuperScan results", when: "When a customer asks to get their AI skin scan routine on WhatsApp", tokens: ["first_name", "skin_type", "routine", "link"], category: "UTILITY" },
  skinScanSamples: { label: "SuperScan results + free samples code", when: "When a customer asks for their SuperScan results on WhatsApp and gets a free-samples code for their first order", tokens: ["first_name", "skin_type", "link", "code", "until"], category: "MARKETING" },
  skinScanFollowUp: { label: "Rescan your skin (6 weeks)", when: "6 weeks after a skin scan, inviting the customer to rescan and compare", tokens: ["first_name", "link"], category: "MARKETING" },
  welcomeWeek: { label: "Double points week ending", when: "A few days after a Club member's first order, before their double points week ends", tokens: ["first_name", "days_left", "link"], category: "MARKETING" },
  priceDrop: { label: "Price drop alert", when: "When a product a shopper asked us to watch gets cheaper", tokens: ["first_name", "product", "price", "link"], category: "UTILITY" },
  routinePlan: { label: "Routine and workbook", when: "When a shopper asks to get their workout, supplement or skin routine (with the tracking workbook) on WhatsApp", tokens: ["first_name", "title", "link", "workbook"], category: "UTILITY" },
  cartReminder: { label: "Forgot something? (abandoned cart)", when: "A few hours after someone leaves checkout without ordering (only if they ticked WhatsApp offers)", tokens: ["first_name", "items", "total", "link"], category: "MARKETING" },
};

export type WaConfig = {
  live: boolean; // false = test mode: messages are logged, not sent
  testPhone: string; // your own number for test sends
  automations: Record<AutomationKey, Automation>;
};

const auto = (template: string, params: string[], enabled = true): Automation => ({ enabled, template, language: "en", params });

export const defaultWaConfig: WaConfig = {
  live: false,
  testPhone: "96181743210",
  automations: {
    orderPlaced: auto("order_received", ["{{first_name}}", "{{order_id}}", "{{total}}"]),
    orderConfirmed: auto("order_confirmed", ["{{first_name}}", "{{order_id}}"], false),
    orderShipped: auto("order_shipped", ["{{first_name}}", "{{order_id}}"]),
    orderDelivered: auto("order_delivered", ["{{first_name}}", "{{order_id}}"]),
    bookingReceived: auto("booking_received", ["{{first_name}}", "{{service}}", "{{date}}", "{{time}}"]),
    bookingConfirmed: auto("booking_confirmed", ["{{first_name}}", "{{service}}", "{{date}}", "{{time}}"]),
    bookingReminder: auto("booking_reminder", ["{{first_name}}", "{{service}}", "{{time}}"]),
    welcomeOptIn: auto("welcome_offers", ["{{first_name}}"], false),
    welcomeCode: auto("welcome_code", ["{{first_name}}", "{{percent}}", "{{code}}", "{{days}}"]),
    reviewRequest: auto("review_request", ["{{first_name}}", "{{order_id}}", "{{link}}"]),
    supplierOrder: auto("supplier_order", ["{{order_id}}", "{{items}}", "{{link}}"]),
    pickupRequest: auto("pickup_request", ["{{order_id}}", "{{pickup_address}}", "{{deliver_to}}", "{{collect}}", "{{link}}"]),
    courierDetails: auto("courier_details", ["{{po}}", "{{name}}", "{{address}}", "{{phone}}", "{{collect}}", "{{link}}"]),
    opsUpdate: auto("ops_update", ["{{order_id}}", "{{update}}", "{{link}}"]),
    backInStock: auto("back_in_stock", ["{{first_name}}", "{{product}}", "{{link}}"]),
    reorderReminder: auto("restock_reminder", ["{{first_name}}", "{{product}}", "{{link}}"]),
    clubReward: auto("club_reward", ["{{first_name}}", "{{value}}", "{{code}}"]),
    birthday: auto("birthday_gift", ["{{first_name}}", "{{percent}}", "{{code}}"]),
    cartReminder: auto("cart_reminder", ["{{first_name}}", "{{link}}"]),
    welcomeWeek: auto("double_points_week", ["{{first_name}}", "{{days_left}}", "{{link}}"]),
    priceDrop: auto("price_drop_alert", ["{{first_name}}", "{{product}}", "{{price}}", "{{link}}"]),
    // Off until the routine_plan template is approved by Meta; until then the page opens WhatsApp with the plan typed in.
    routinePlan: auto("routine_plan", ["{{first_name}}", "{{title}}", "{{link}}"], false),
    giftCardSent: auto("gift_card_received", ["{{first_name}}", "{{from}}", "{{amount}}", "{{code}}"]),
    skinScanResult: auto("skin_scan_result", ["{{first_name}}", "{{skin_type}}", "{{link}}"]),
    skinScanSamples: auto("skin_scan_samples", ["{{first_name}}", "{{skin_type}}", "{{link}}", "{{code}}", "{{until}}"]),
    skinScanFollowUp: auto("skin_scan_follow_up", ["{{first_name}}", "{{link}}"]),
    subscriptionStarted: auto("subscription_started", ["{{first_name}}", "{{every}}", "{{next_date}}", "{{link}}"]),
    subscriptionReminder: auto("subscription_reminder", ["{{first_name}}", "{{next_date}}", "{{total}}", "{{link}}"]),
    subscriptionUnlocked: auto("subscription_unlocked", ["{{first_name}}", "{{deliveries}}", "{{percent}}", "{{rebate}}", "{{next_date}}", "{{link}}"]),
  },
};

const automationSchema = z.object({ enabled: z.boolean(), template: z.string().regex(/^[a-z0-9_]*$/, "Template names use lowercase letters, numbers and _").max(512), language: z.string().max(10), params: z.array(z.string().max(200)).max(10) });
export const waConfigSchema = z.object({
  live: z.boolean(),
  testPhone: z.string().max(20),
  automations: z.object(Object.fromEntries((Object.keys(automationInfo) as AutomationKey[]).map((k) => [k, automationSchema])) as Record<AutomationKey, typeof automationSchema>),
});

/** Ready-to-submit templates (create them in one click from the admin, then wait for Meta's approval). */
export const templatePresets: { name: string; category: "UTILITY" | "MARKETING"; body: string; example: string[]; header?: "IMAGE"; headerSample?: string; buttons?: string[] }[] = [
  { name: "advent_calendar_launch", category: "MARKETING", header: "IMAGE", headerSample: "https://www.superyoulb.com/social/whatsapp/advent-header.jpg", body: "Hi {{1}}, the SuperYou Advent Calendar is open! 🎄 A new door opens every day until 24 December, each with a beauty surprise.\n\nJoin our Christmas gift hunt too: find the 5 gifts hidden around our site and unlock up to {{2}}% extra off, on top of our sale prices.\n\nStart here: {{3}}\n\nReply STOP to unsubscribe.", example: ["Rana", "10", "https://www.superyoulb.com/advent/"] },
  { name: "advent_daily_door", category: "MARKETING", body: "Good morning {{1}}! 🎁 Door {{2}} of the SuperYou Advent Calendar is open. See today's surprise: {{3}}\n\nReply STOP to stop these messages.", example: ["Rana", "6", "https://www.superyoulb.com/advent/?door=6"] },
  { name: "skin_scan_result", category: "UTILITY", body: "Hi {{1}}, here are your SuperScan results: {{2}} skin. Your morning and evening routine, with the products we picked for you: {{3}}\n\nThe SuperYou team", example: ["Rana", "combination", "https://shopsuperyou.com/skin-scan/r/SC-1/?t=x"] },
  { name: "skin_scan_samples", category: "MARKETING", body: "Hi {{1}}, thanks for trying SuperScan! Your {{2}} skin results and routine: {{3}}\n\nYour free samples code for your first order: {{4}} (valid until {{5}}). Type it in the discount box at checkout and we'll add samples that suit your skin.\n\nReply STOP to unsubscribe.", example: ["Rana", "combination", "https://superyoulb.com/skin-scan/r/SC-1/?t=x", "SCAN-7KQ2M", "3 January"] },
  { name: "skin_scan_follow_up", category: "MARKETING", body: "Hi {{1}}, it's been 6 weeks since your SuperScan. Do a new SuperScan to see how your skin has changed and update your routine: {{2}}\n\nThe SuperYou team", example: ["Rana", "https://shopsuperyou.com/skin-scan/?from=SC-1&t=x"] },
  { name: "subscription_started", category: "UTILITY", body: "Hi {{1}}, your SuperYou subscription is set: delivered {{2}}, next order on {{3}}. Your Subscribe & save discount unlocks once your first deliveries are completed, and you'll get it back on those orders too. Track your progress, skip, change or cancel any time: {{4}}\n\nThe SuperYou team", example: ["Rana", "every month", "22 Dec", "https://shopsuperyou.com/subscription/?id=SUB-1&t=x"] },
  { name: "subscription_unlocked", category: "UTILITY", body: "Hi {{1}}, you've completed {{2}} subscription deliveries with SuperYou, so {{3}}% off is now unlocked on every subscription order. Your rebate of {{4}} on the orders you've already received comes off your next delivery on {{5}}. Details: {{6}}\n\nThe SuperYou team", example: ["Rana", "3", "10", "$11.40", "22 Feb", "https://shopsuperyou.com/subscription/?id=SUB-1&t=x"] },
  { name: "subscription_reminder", category: "UTILITY", body: "Hi {{1}}, your next SuperYou subscription order will be placed on {{2}} ({{3}}, pay on delivery). To skip or change it: {{4}}\n\nThe SuperYou team", example: ["Rana", "22 Dec", "$38.50", "https://shopsuperyou.com/subscription/?id=SUB-1&t=x"] },
  { name: "order_received_v2", category: "UTILITY", body: "Hi {{1}}! 🎉 Thank you for shopping with SuperYou. Your order {{2}} is in, total {{3}}. 🛍️\n\nWe're getting it ready now and will message you the moment it's on its way. 🚚\n\nQuestions? Just reply here. 💚", example: ["Rana", "SUP-M3K2Q", "$45.90"] },
  { name: "order_confirmed_v2", category: "UTILITY", body: "Great news, {{1}}! ✅ Your SuperYou order {{2}} is confirmed and our team is packing it with care. 📦✨\n\nWe'll let you know as soon as it leaves.", example: ["Rana", "SUP-M3K2Q"] },
  { name: "order_shipped_v2", category: "UTILITY", body: "It's on its way, {{1}}! 🚚💨 Your SuperYou order {{2}} has left us. Our driver will call you before arriving, so keep your phone close. 📱\n\nCan't wait for you to try it! 💚", example: ["Rana", "SUP-M3K2Q"] },
  { name: "order_delivered_v2", category: "UTILITY", body: "Delivered! 🎁 {{1}}, your SuperYou order {{2}} has arrived. Enjoy every bit of it. ✨\n\nNeed anything? Just reply to this message and we'll help. 💚", example: ["Rana", "SUP-M3K2Q"] },
  { name: "bell_contest_daily", category: "MARKETING", body: "Hi {{1}}, your 3 tries in today's SuperYou bell contest are back 🔔 Today's carol is {{2}}. Ring the most golden bells to win a prize from our tree: {{3}}\n\nReply STOP to stop these messages.", example: ["Rana", "Jingle Bells", "https://www.superyoulb.com/?contest=1"] },
  { name: "advent_calendar_launch_v2", category: "MARKETING", header: "IMAGE", headerSample: "https://www.superyoulb.com/social/whatsapp/advent-header.jpg", body: "Hi {{1}}, the SuperYou Advent Calendar is open! 🎄 A new door opens every day until 24 December, each with a beauty surprise.\n\nJoin our Christmas gift hunt too: find the 5 gifts hidden around our site and get a free sample with every product you buy. 🎁\n\nStart here: {{2}}\n\nReply STOP to unsubscribe.", example: ["Rana", "https://www.superyoulb.com/advent/"] },
  { name: "order_received", category: "UTILITY", body: "Hi {{1}}, thank you for your order {{2}} at SuperYou! Total: {{3}}. We'll let you know as soon as it's on its way.", example: ["Rana", "SUP-M3K2Q", "$45.90"] },
  { name: "order_confirmed", category: "UTILITY", body: "Hi {{1}}, your SuperYou order {{2}} is confirmed and being prepared.", example: ["Rana", "SUP-M3K2Q"] },
  { name: "order_shipped", category: "UTILITY", body: "Good news {{1}}! Your SuperYou order {{2}} is on its way. Our driver will call you before arriving.", example: ["Rana", "SUP-M3K2Q"] },
  { name: "order_delivered", category: "UTILITY", body: "Hi {{1}}, your SuperYou order {{2}} has been delivered. Enjoy! Reply to this message if you need anything.", example: ["Rana", "SUP-M3K2Q"] },
  { name: "booking_received", category: "UTILITY", body: "Hi {{1}}, we received your request for {{2}} on {{3}} at {{4}}. We'll confirm shortly.", example: ["Rana", "Free skin diagnosis", "Tue 24 Nov", "15:30"] },
  { name: "booking_confirmed", category: "UTILITY", body: "Hi {{1}}, your {{2}} on {{3}} at {{4}} is confirmed. See you at SuperYou!", example: ["Rana", "Free skin diagnosis", "Tue 24 Nov", "15:30"] },
  { name: "booking_reminder", category: "UTILITY", body: "Reminder: {{1}}, your {{2}} is tomorrow at {{3}}. Reply if you need to change it.", example: ["Rana", "Free skin diagnosis", "15:30"] },
  { name: "welcome_offers", category: "MARKETING", body: "Welcome to SuperYou on WhatsApp, {{1}}! You'll be first to hear about offers and new arrivals. Reply STOP anytime to unsubscribe.", example: ["Rana"] },
  { name: "welcome_code", category: "MARKETING", body: "Welcome to SuperYou, {{1}}! Here is your {{2}}% welcome code: {{3}}. Use it at checkout within {{4}} days.\n\nReply STOP to unsubscribe.", example: ["Rana", "10", "HELLO-7KQ2", "14"] },
  { name: "review_request", category: "MARKETING", body: "Hi {{1}}, how are you finding your SuperYou order {{2}}? Rate your products in 30 seconds: {{3}}\n\nReply STOP to unsubscribe.", example: ["Rana", "SUP-M3K2Q", "https://shopsuperyou.com/review/?o=SUP-M3K2Q"] },
  { name: "supplier_order", category: "UTILITY", header: "IMAGE", buttons: ["Ready for pickup"], body: "New SuperYou purchase order {{1}}: {{2}}. The parcel label is attached: print it and stick it on the box. Purchase order and label to print: {{3}}\n\nTap Ready for pickup below once it is packed.", example: ["SUP-M3K2Q", "3 items", "https://shopsuperyou.com/f/SUP-M3K2Q?t=abc&r=s"] },
  { name: "pickup_request", category: "UTILITY", buttons: ["Picked up"], body: "SuperYou pickup: order {{1}} is ready at {{2}}. Deliver to {{3}}, collect {{4}}. Scan the label or open {{5}} to confirm pickup and delivery.", example: ["SUP-M3K2Q", "NeoVitale, Beirut", "Rana, Jounieh", "$42.50 cash", "https://shopsuperyou.com/f/SUP-M3K2Q?t=abc&r=c"] },
  { name: "courier_details", category: "UTILITY", body: "SuperYou parcel {{1}}. Deliver to {{2}}, {{3}}. Phone: {{4}}. Collect: {{5}}. Confirm pickup and delivery (with photo): {{6}}\n\nThe SuperYou team", example: ["PO-M3K2Q", "Rana Khoury", "Building 12, Main street, Jounieh", "+961 70 123 456", "$42.50 cash", "https://shopsuperyou.com/f/SUP-M3K2Q?t=abc&r=c"] },
  { name: "ops_update", category: "UTILITY", body: "Update from SuperYou on order {{1}}: {{2}}. Open the order for the full details and the next steps: {{3}}\n\nThe SuperYou team", example: ["SUP-M3K2Q", "picked up by the courier", "https://shopsuperyou.com/admin/orders/SUP-M3K2Q/"] },
  { name: "double_points_week", category: "MARKETING", body: "Hi {{1}}, thanks for your first SuperYou order! For {{2}} more days, every order earns double Club points. Shop here: {{3}}\n\nReply STOP to unsubscribe.", example: ["Rana", "2", "https://superyoulb.com/shop/"] },
  { name: "price_drop_alert", category: "UTILITY", body: "Hi {{1}}, the price of {{2}} you asked us to watch has dropped to {{3}} at SuperYou. Order it here: {{4}}\n\nThis is the only message we'll send about it.", example: ["Rana", "La Roche-Posay Effaclar Duo+", "$18.90", "https://superyoulb.com/products/effaclar-duo/"] },
  { name: "back_in_stock", category: "UTILITY", body: "Hi {{1}}, good news: {{2}} is back in stock at SuperYou. Order it here: {{3}}\n\nThis is the only message we'll send about it.", example: ["Rana", "La Roche-Posay Effaclar Duo+", "https://shopsuperyou.com/products/effaclar-duo/"] },
  { name: "restock_reminder", category: "MARKETING", body: "Hi {{1}}, running low on {{2}}? Reorder in one tap: {{3}}\n\nReply STOP to unsubscribe.", example: ["Rana", "La Roche-Posay Effaclar Duo+", "https://shopsuperyou.com/products/effaclar-duo/"] },
  { name: "club_reward", category: "MARKETING", body: "Congratulations {{1}}! Your SuperYou Club points earned you a {{2}} voucher: {{3}}. Use it on your next order.", example: ["Rana", "$10", "CLUB-4H8K"] },
  { name: "birthday_gift", category: "MARKETING", body: "Happy birthday {{1}}! Enjoy {{2}}% off with code {{3}}, valid for 7 days. With love, SuperYou.", example: ["Rana", "15", "BDAY-2M7P"] },
  { name: "gift_card_received", category: "UTILITY", body: "Hi {{1}}, {{2}} sent you a SuperYou gift card worth {{3}}! Your code is {{4}}. Type it in the discount box at checkout on superyoulb.com.", example: ["Rana", "Maya Haddad", "$50.00", "GC-7KQ2-M4PX"] },
  { name: "cart_reminder", category: "MARKETING", body: "Hi {{1}}, you left some favourites in your SuperYou bag. They're saved for you here: {{2}}\n\nReply STOP to unsubscribe.", example: ["Rana", "https://shopsuperyou.com/cart/?restore=abc123"] },
  { name: "black_friday_2026", category: "MARKETING", header: "IMAGE", body: "Hi {{1}}, Black Friday is here! Up to 70% off skin care, make up and fragrance until 30 November. Shop now: {{2}}\n\nReply STOP to unsubscribe.", example: ["Rana", "https://shopsuperyou.com/collections/value-deals/"] },
  { name: "new_arrivals", category: "MARKETING", header: "IMAGE", body: "Hi {{1}}, new at SuperYou: {{2}}. Discover it here: {{3}}\n\nReply STOP to unsubscribe.", example: ["Rana", "the new La Roche-Posay serum", "https://superyoulb.com/"] },
  { name: "personal_offer", category: "MARKETING", body: "Hi {{1}}, a little thank-you: use code {{2}} for {{3}} off your next order at SuperYou. Valid until {{4}}.\n\nReply STOP to unsubscribe.", example: ["Rana", "THANKYOU10", "10%", "31 December"] },
  { name: "whatsapp_price_launch", category: "MARKETING", body: "Hi {{1}}, SuperYou now has a WhatsApp price: up to {{2}}% off your first order, with free delivery from $100. Get your personal code here: {{3}}\n\nReply STOP to unsubscribe.", example: ["Rana", "25", "https://superyoulb.com/?wap=1"] },
  { name: "whatsapp_price_ending", category: "MARKETING", body: "Hi {{1}}, your SuperYou WhatsApp price code {{2}} expires on {{3}}. It works on one order, with free delivery from $100. Shop here: {{4}}\n\nReply STOP to unsubscribe.", example: ["Rana", "SY482913", "8 December", "https://superyoulb.com/shop/"] },
];

// ── Lists (segments) and campaigns ──────────────────────

export type Segment = {
  id: string;
  name: string;
  rules: {
    minSpent: number;
    minOrders: number;
    brands: string[]; // bought any of these brands
    categories: string[]; // bought in any of these categories
    services: string[]; // booked any of these services / events
    sources: string[]; // joined via
    tags: string[];
    boughtWithinDays: number; // 0 = any
    notBoughtForDays: number; // 0 = any (win-back lists)
  };
};

export type Campaign = {
  id: string;
  name: string;
  segmentId: string; // "" = everyone opted in
  template: string;
  language: string;
  params: string[]; // body variables; {{first_name}} is personalised
  headerImage: string; // for templates with an image header
  status: "draft" | "sending" | "sent";
  createdAt: string;
  sentAt?: string;
  stats: { targeted: number; sent: number; failed: number; delivered: number; read: number; replied: number };
  cursor: number; // progress while sending
};

export const emptyRules = (): Segment["rules"] => ({ minSpent: 0, minOrders: 0, brands: [], categories: [], services: [], sources: [], tags: [], boughtWithinDays: 0, notBoughtForDays: 0 });

export const segmentSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().min(1).max(80),
  rules: z.object({
    minSpent: z.number().min(0), minOrders: z.number().int().min(0), brands: z.array(z.string().max(80)).max(100), categories: z.array(z.string().max(80)).max(50),
    services: z.array(z.string().max(80)).max(50), sources: z.array(z.string().max(30)).max(10), tags: z.array(z.string().max(40)).max(50),
    boughtWithinDays: z.number().int().min(0).max(3650), notBoughtForDays: z.number().int().min(0).max(3650),
  }),
});

export function inSegment(c: Contact, r: Segment["rules"], now = Date.now()): boolean {
  if (c.spent < r.minSpent || c.orders < r.minOrders) return false;
  const any = (want: string[], have: string[]) => !want.length || want.some((w) => have.some((h) => h.toLowerCase() === w.toLowerCase()));
  if (!any(r.brands, c.brands) || !any(r.categories, c.categories) || !any(r.services, c.services) || !any(r.sources, c.sources) || !any(r.tags, c.tags)) return false;
  const last = c.lastOrderAt ? Date.parse(c.lastOrderAt) : 0;
  if (r.boughtWithinDays && (!last || now - last > r.boughtWithinDays * 86400_000)) return false;
  if (r.notBoughtForDays && last && now - last < r.notBoughtForDays * 86400_000) return false;
  return true;
}

export type LogEntry = {
  id: string; // WhatsApp message id (or local id in test mode)
  to: string;
  name: string;
  template: string;
  text: string; // preview of what was sent
  kind: string; // automation key, campaign id, test, reply
  status: "test" | "queued" | "sent" | "delivered" | "read" | "failed" | "received";
  error?: string;
  at: string;
};

/** Replace {{tokens}} in a parameter. */
export const fill = (s: string, vars: Record<string, string>) => s.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, k) => vars[k] ?? "");
