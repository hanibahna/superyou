"use client";

import { useEffect, useState } from "react";
import { BADGES, defaultWaPrice, type Growth, type WaPrice } from "@/lib/growth";
import { PriceMatchReport } from "./PriceMatchReport";
import { Area, Card, Header, ListInput, MediaField, Num, ProductPicker, Select, Text, Toggle, useSaver } from "./fields";

const TABS = ["SuperPrime", "Price match", "Subscribe & bulk", "Gamification", "Sign-up pop-up", "Samples & cart", "Reviews", "Club", "Pharmacist & trust", "Advent calendar", "Tools", "Look, motion & duplicates"] as const;

export function GrowthEditor({ initial, aiReady, emailReady, only }: { initial: Growth; aiReady: boolean; emailReady: boolean; only?: (typeof TABS)[number] }) {
  const [g, setG] = useState(initial);
  // SuperPrice (Price match) now lives under Pricing → SuperPrice; Growth shows the other tabs.
  // Pricing parts (SuperPrice, SuperPrime, Subscribe & save, bulk buy) live under Pricing; Growth shows the rest.
  const PRICING = ["Price match", "SuperPrime", "Subscribe & bulk"] as const;
  const shown = only ? [only] : TABS.filter((t) => !(PRICING as readonly string[]).includes(t));
  const [tab, setTab] = useState<(typeof TABS)[number]>(shown[0]);
  const saver = useSaver("/api/admin/growth/");
  const up = <K extends keyof Growth>(k: K, patch: Partial<Growth[K]>) => (saver.touch(), setG((x) => ({ ...x, [k]: { ...(x[k] as object), ...patch } })));

  return (
    <div>
      {only ? <Header title={only === "Price match" ? "SuperPrice" : only === "Subscribe & bulk" ? "Subscribe & save and bulk buy" : only} sub={only === "Price match" ? "Price check against other shops, the guarantee shoppers see, and the comparison report." : only === "SuperPrime" ? "The membership: price, free delivery threshold and free trial." : only === "Subscribe & bulk" ? "Repeat-delivery discount and the discount for 2 or more of the same product." : ""} saver={saver} onSave={() => saver.save(g)} />
        : <Header title="Growth & loyalty" sub="Sign-up offers, free samples, reviews, the loyalty club, pharmacist chat, routine bundles, reminders and more." saver={saver} onSave={() => saver.save(g)} />}
      <div className={`mb-5 flex flex-wrap gap-2 ${only ? "hidden" : ""}`}>
        {shown.map((t) => <button key={t} onClick={() => setTab(t)} className={`rounded-full px-4 py-1.5 text-sm ${tab === t ? "bg-ink text-white" : "bg-white"}`}>{t}</button>)}
      </div>

      {tab === "Sign-up pop-up" && (
        <div className="space-y-5">
          <WaPriceCard g={g} up={(patch) => up("waPrice", { ...defaultWaPrice, ...g.waPrice, ...patch })} />
          <Card title="Welcome offer" sub="New visitors get a personal one-time code for their email or WhatsApp number. Each person can only get one welcome code.">
            <div className="grid gap-4 md:grid-cols-2">
              <Toggle label="Show the pop-up" checked={g.popup.enabled} onChange={(enabled) => up("popup", { enabled })} />
              <Select label="Style" value={g.popup.mode} onChange={(mode) => up("popup", { mode })} options={[["classic", "Classic: fixed % off"], ["wheel", "Spin-to-win wheel (good for Black Friday)"]]} />
              <Text label="Title" value={g.popup.title} onChange={(title) => up("popup", { title })} />
              <Num label="Discount % (classic)" value={g.popup.percent} onChange={(percent) => up("popup", { percent })} />
              <Area label="Text" value={g.popup.text} onChange={(text) => up("popup", { text })} className="md:col-span-2" />
              <MediaField label="Image (left side, optional)" value={g.popup.image} onChange={(image) => up("popup", { image })} />
              <div className="grid grid-cols-2 gap-3">
                <Num label="Show after (seconds)" value={g.popup.delaySeconds} onChange={(delaySeconds) => up("popup", { delaySeconds })} />
                <Num label="…or after scrolling (%)" value={g.popup.scrollPercent} onChange={(scrollPercent) => up("popup", { scrollPercent })} />
                <Num label="Code valid for (days)" value={g.popup.validDays} onChange={(validDays) => up("popup", { validDays })} />
                <Num label="Minimum order ($)" value={g.popup.minSubtotal} onChange={(minSubtotal) => up("popup", { minSubtotal })} />
              </div>
              <Toggle label="Permanent tab on the side of the screen" hint="Visitors who closed the pop-up can open it again — these convert best." checked={g.popup.tab} onChange={(tab) => up("popup", { tab })} />
              <Text label="Tab label" value={g.popup.tabLabel} onChange={(tabLabel) => up("popup", { tabLabel })} />
            </div>
            <p className="mt-3 text-xs text-muted">Shown at most once a week, never to people who already signed up, never on checkout. Codes are sent on WhatsApp (automation "Welcome discount code") and by email when email sending is set up {emailReady ? "(email is on)" : "(set RESEND_API_KEY and EMAIL_FROM in Vercel to send emails)"}.</p>
          </Card>
          {g.popup.mode === "wheel" && (
            <Card title="Wheel slices" sub="Every spin wins. Chance = weight ÷ total of all weights. The server picks the result.">
              {g.popup.wheel.map((w, i) => (
                <div key={i} className="mb-2 grid grid-cols-[1fr_100px_100px_40px] items-end gap-2">
                  <Text label={i ? "" : "Label"} value={w.label} onChange={(label) => up("popup", { wheel: g.popup.wheel.map((x, j) => (j === i ? { ...x, label } : x)) })} />
                  <Num label={i ? "" : "% off"} value={w.percent} onChange={(percent) => up("popup", { wheel: g.popup.wheel.map((x, j) => (j === i ? { ...x, percent } : x)) })} />
                  <Num label={i ? "" : "Weight"} value={w.weight} onChange={(weight) => up("popup", { wheel: g.popup.wheel.map((x, j) => (j === i ? { ...x, weight } : x)) })} />
                  <button onClick={() => up("popup", { wheel: g.popup.wheel.filter((_, j) => j !== i) })} className="pb-2 text-sale" aria-label="Remove">✕</button>
                </div>
              ))}
              <button onClick={() => up("popup", { wheel: [...g.popup.wheel, { label: "5% off", percent: 5, weight: 10 }] })} className="mt-2 text-sm font-semibold text-brand-600">+ Add slice</button>
            </Card>
          )}
          <Card title="Leaving with items in the bag" sub="On computers, when the mouse heads for the close button with items in the bag (once per visit).">
            <div className="grid gap-4 md:grid-cols-2">
              <Toggle label="Show the cart-exit offer" checked={g.popup.cartExit} onChange={(cartExit) => up("popup", { cartExit })} />
              <Num label="Extra % off (0 = use the welcome %)" value={g.popup.cartExitPercent} onChange={(cartExitPercent) => up("popup", { cartExitPercent })} />
              <Text label="Headline" value={g.popup.cartExitText} onChange={(cartExitText) => up("popup", { cartExitText })} className="md:col-span-2" />
            </div>
          </Card>
        </div>
      )}

      {tab === "Samples & cart" && (
        <div className="space-y-5">
          <Card title="Free samples" sub="Customers choose samples in the cart. Pick the sample products (minis, sachets).">
            <div className="grid gap-4 md:grid-cols-3">
              <Toggle label="Offer free samples" checked={g.samples.enabled} onChange={(enabled) => up("samples", { enabled })} />
              <Text label="Title" value={g.samples.title} onChange={(title) => up("samples", { title })} />
              <div className="grid grid-cols-2 gap-3">
                <Num label="How many" value={g.samples.pick} onChange={(pick) => up("samples", { pick })} />
                <Num label="From order of ($)" value={g.samples.minSubtotal} onChange={(minSubtotal) => up("samples", { minSubtotal })} />
              </div>
            </div>
            <div className="mt-4"><ProductPicker label="Sample products" value={g.samples.skus} onChange={(skus) => up("samples", { skus })} max={40} /></div>
            {g.samples.skus.length === 0 && <p className="mt-2 text-xs text-sale">Add at least a few sample products, otherwise nothing is shown.</p>}
          </Card>
          <Card title="Cart">
            <div className="grid gap-4 md:grid-cols-2">
              <Toggle label="Free-delivery progress bar" hint="“$8.50 away from free delivery” on the cart page." checked={g.freeDeliveryBar} onChange={(freeDeliveryBar) => (saver.touch(), setG({ ...g, freeDeliveryBar }))} />
              <div />
              <Toggle label="Routine set discount" hint="Items from several routine steps (cleanser, serum, SPF…) in one order get an extra discount." checked={g.bundles.enabled} onChange={(enabled) => up("bundles", { enabled })} />
              <div className="grid grid-cols-2 gap-3">
                <Num label="Steps needed" value={g.bundles.minSteps} onChange={(minSteps) => up("bundles", { minSteps })} />
                <Num label="% off those items" value={g.bundles.percent} onChange={(percent) => up("bundles", { percent })} />
              </div>
            </div>
          </Card>
          <Card title="Restock reminders" sub="After an order is delivered, a WhatsApp message (automation “Time to restock”) reminds the customer when the product is likely running out. Only to customers who accepted offers.">
            <div className="grid gap-4 md:grid-cols-2">
              <Toggle label="Send restock reminders" checked={g.reorder.enabled} onChange={(enabled) => up("reorder", { enabled })} />
              <Num label="Default: days after delivery" value={g.reorder.defaultDays} onChange={(defaultDays) => up("reorder", { defaultDays })} />
            </div>
            <div className="mt-3 grid gap-2 md:grid-cols-2">
              {g.reorder.days.map((d, i) => (
                <div key={i} className="grid grid-cols-[1fr_110px_30px] items-end gap-2">
                  <Text label={i ? "" : "Category slug"} value={d.category} onChange={(category) => up("reorder", { days: g.reorder.days.map((x, j) => (j === i ? { ...x, category } : x)) })} />
                  <Num label={i ? "" : "Days"} value={d.days} onChange={(days) => up("reorder", { days: g.reorder.days.map((x, j) => (j === i ? { ...x, days } : x)) })} />
                  <button onClick={() => up("reorder", { days: g.reorder.days.filter((_, j) => j !== i) })} className="pb-2 text-sale">✕</button>
                </div>
              ))}
            </div>
            <button onClick={() => up("reorder", { days: [...g.reorder.days, { category: "", days: 60 }] })} className="mt-2 text-sm font-semibold text-brand-600">+ Add category</button>
          </Card>
        </div>
      )}

      {tab === "Reviews" && (
        <Card title="Ratings & reviews" sub="Moderate reviews in Marketing → Reviews.">
          <div className="grid gap-4 md:grid-cols-2">
            <Toggle label="Reviews on product pages" checked={g.reviews.enabled} onChange={(enabled) => up("reviews", { enabled })} />
            <Toggle label="Stars on product cards" checked={g.reviews.showOnCards} onChange={(showOnCards) => up("reviews", { showOnCards })} />
            <Toggle label="Publish without checking" hint="Off = you approve each review first (recommended)." checked={g.reviews.autoApprove} onChange={(autoApprove) => up("reviews", { autoApprove })} />
            <Toggle label="Ask for a review on WhatsApp a day after delivery" hint="Uses the “Review request” automation. Reviews from that link are marked Verified buyer." checked={g.reviews.askAfterDelivery} onChange={(askAfterDelivery) => up("reviews", { askAfterDelivery })} />
          </div>
        </Card>
      )}

      {tab === "Club" && (
        <div className="space-y-5">
          <Card title="Loyalty club" sub="Points on delivered orders. Every block of points becomes a voucher code sent on WhatsApp — no passwords, no app.">
            <div className="grid gap-4 md:grid-cols-3">
              <Toggle label="Club is open" checked={g.club.enabled} onChange={(enabled) => up("club", { enabled })} />
              <Text label="Club name" value={g.club.name} onChange={(name) => up("club", { name })} />
              <Num label="Points per $1" value={g.club.pointsPerDollar} step={0.5} onChange={(pointsPerDollar) => up("club", { pointsPerDollar })} />
              <Num label="Points for a voucher" value={g.club.rewardPoints} onChange={(rewardPoints) => up("club", { rewardPoints })} />
              <Num label="Voucher value ($)" value={g.club.rewardValue} onChange={(rewardValue) => up("club", { rewardValue })} />
              <Num label="Birthday % off (0 = off)" value={g.club.birthdayPercent} onChange={(birthdayPercent) => up("club", { birthdayPercent })} />
            </div>
            <p className="mt-3 text-xs text-muted">Example: {g.club.pointsPerDollar} pt per $1 and a ${g.club.rewardValue} voucher every {g.club.rewardPoints} points = {((g.club.rewardValue / Math.max(1, g.club.rewardPoints)) * g.club.pointsPerDollar * 100).toFixed(1)}% back.</p>
          </Card>
          <Card title="Bonus points" sub="One-off extras on top of points for orders. Reviews count only when they come from an order link and you approve them.">
            <div className="grid gap-4 md:grid-cols-4">
              <Num label="Joining" value={g.club.bonus.join} onChange={(join) => up("club", { bonus: { ...g.club.bonus, join } })} />
              <Num label="First order" value={g.club.bonus.firstOrder} onChange={(firstOrder) => up("club", { bonus: { ...g.club.bonus, firstOrder } })} />
              <Num label="Review" value={g.club.bonus.review} onChange={(review) => up("club", { bonus: { ...g.club.bonus, review } })} />
              <Num label="Review with photo" value={g.club.bonus.photoReview} onChange={(photoReview) => up("club", { bonus: { ...g.club.bonus, photoReview } })} />
              <Num label="Points expire after (months without an order, 0 = never)" value={g.club.expiryMonths} onChange={(expiryMonths) => up("club", { expiryMonths })} />
            </div>
          </Card>
          <Card title="Refer a friend" sub="Each member gets a code like REF-RANA7K and a link to share. The friend gets money off their first order; the member gets points once it's delivered.">
            <div className="grid gap-4 md:grid-cols-4">
              <Toggle label="Referrals on" checked={g.club.referral.enabled} onChange={(enabled) => up("club", { referral: { ...g.club.referral, enabled } })} />
              <Num label="Friend gets ($ off)" value={g.club.referral.friendAmount} onChange={(friendAmount) => up("club", { referral: { ...g.club.referral, friendAmount } })} />
              <Num label="…on orders from ($)" value={g.club.referral.friendMinSubtotal} onChange={(friendMinSubtotal) => up("club", { referral: { ...g.club.referral, friendMinSubtotal } })} />
              <Num label="Member gets a $ code (Give $X, get $X; 0 = off)" value={g.club.referral.referrerAmount ?? 0} onChange={(referrerAmount) => up("club", { referral: { ...g.club.referral, referrerAmount } })} />
              <Num label="Member also earns (points, 0 = none)" value={g.club.referral.referrerPoints} onChange={(referrerPoints) => up("club", { referral: { ...g.club.referral, referrerPoints } })} />
            </div>
          </Card>
          <Card title="Member prices" sub="Members get an extra % off at checkout, recognised by their phone number.">
            <div className="grid gap-4 md:grid-cols-3">
              <Toggle label="Member prices on" checked={g.club.memberPrice.enabled} onChange={(enabled) => up("club", { memberPrice: { ...g.club.memberPrice, enabled } })} />
              <Num label="% off" value={g.club.memberPrice.percent} onChange={(percent) => up("club", { memberPrice: { ...g.club.memberPrice, percent } })} />
              <Text label="Only this collection (empty = everything)" value={g.club.memberPrice.collection} onChange={(collection) => up("club", { memberPrice: { ...g.club.memberPrice, collection: collection.replace(/^\/?collections\//, "").replace(/\/$/, "") } })} placeholder="e.g. value-deals" />
            </div>
          </Card>
          <Card title="Early access to sales" sub="Members at or above the chosen tier get every scheduled sale (Discounts & codes or Black Friday, no code needed) this many hours before it starts. The sale price shows in their order summary when they check out with their Club phone number.">
            <div className="grid gap-4 md:grid-cols-3">
              <Toggle label="Early access on" checked={g.club.early?.enabled ?? false} onChange={(enabled) => up("club", { early: { ...g.club.early, enabled } })} />
              <Num label="Hours before the sale starts" value={g.club.early?.hours ?? 24} onChange={(hours) => up("club", { early: { ...g.club.early, hours: Math.max(1, Math.round(hours)) } })} />
              <label className="block text-sm"><span className="mb-1 block font-medium">From tier</span>
                <select value={g.club.early?.minTier ?? 1} onChange={(e) => up("club", { early: { ...g.club.early, minTier: Number(e.target.value) } })} className="w-full rounded-lg border border-line px-3 py-2">
                  {[...g.club.tiers].sort((x, y) => x.minSpend - y.minSpend).map((t, i) => <option key={t.name} value={i}>{t.name}{i === 0 ? " (every member)" : " and above"}</option>)}
                </select>
              </label>
            </div>
          </Card>
          <Card title="Tiers" sub="By spend over the last 12 months. The multiplier boosts points.">
            {g.club.tiers.map((t, i) => (
              <div key={i} className="mb-3 grid gap-2 md:grid-cols-[140px_120px_100px_1fr_30px] md:items-end">
                <Text label={i ? "" : "Name"} value={t.name} onChange={(name) => up("club", { tiers: g.club.tiers.map((x, j) => (j === i ? { ...x, name } : x)) })} />
                <Num label={i ? "" : "From $ / year"} value={t.minSpend} onChange={(minSpend) => up("club", { tiers: g.club.tiers.map((x, j) => (j === i ? { ...x, minSpend } : x)) })} />
                <Num label={i ? "" : "Points ×"} value={t.multiplier} step={0.05} onChange={(multiplier) => up("club", { tiers: g.club.tiers.map((x, j) => (j === i ? { ...x, multiplier } : x)) })} />
                <Text label={i ? "" : "Perks (separate with ·)"} value={t.perks} onChange={(perks) => up("club", { tiers: g.club.tiers.map((x, j) => (j === i ? { ...x, perks } : x)) })} />
                <button onClick={() => up("club", { tiers: g.club.tiers.filter((_, j) => j !== i) })} className="pb-2 text-sale">✕</button>
              </div>
            ))}
            <button onClick={() => up("club", { tiers: [...g.club.tiers, { name: "New tier", minSpend: 1500, multiplier: 2, perks: "" }] })} className="text-sm font-semibold text-brand-600">+ Add tier</button>
          </Card>
        </div>
      )}

      {tab === "Pharmacist & trust" && (
        <div className="space-y-5">
          <Card title="Ask a pharmacist" sub="WhatsApp button on every product page, the routine finder and the skin scan, pre-filled with the product name.">
            <div className="grid gap-4 md:grid-cols-2">
              <Toggle label="Show the button" checked={g.pharmacist.enabled} onChange={(enabled) => up("pharmacist", { enabled })} />
              <Text label="Button label" value={g.pharmacist.label} onChange={(label) => up("pharmacist", { label })} />
              <Text label="Pharmacist WhatsApp number" hint="Empty = the shop's WhatsApp number (Settings)." value={g.pharmacist.whatsapp} onChange={(whatsapp) => up("pharmacist", { whatsapp })} placeholder="961…" />
              <Text label="Hours" value={g.pharmacist.hours} onChange={(hours) => up("pharmacist", { hours })} />
            </div>
          </Card>
          <Card title="Trust next to the buy button">
            <ListInput label="Lines (one per line)" rows={4} value={g.trust.lines} onChange={(lines) => up("trust", { lines })} />
            <div className="mt-4"><Area label="Returns in one sentence" value={g.trust.returnsSummary} onChange={(returnsSummary) => up("trust", { returnsSummary })} /></div>
          </Card>
        </div>
      )}

      {tab === "Advent calendar" && (
        <Card title="Advent calendar" sub="Page /advent/: one door opens each day of December (Beirut time). Future doors stay secret until their day.">
          <div className="grid gap-4 md:grid-cols-3">
            <Toggle label="Calendar is live" checked={g.advent.enabled} onChange={(enabled) => up("advent", { enabled })} />
            <Num label="Year" value={g.advent.year} onChange={(year) => up("advent", { year })} />
            <Text label="Title" value={g.advent.title} onChange={(title) => up("advent", { title })} />
            <Area label="Intro" value={g.advent.intro} onChange={(intro) => up("advent", { intro })} className="md:col-span-3" />
          </div>
          <div className="mt-5 space-y-3">
            {g.advent.doors.map((d, i) => (
              <details key={d.day} className="rounded-lg border border-line p-3">
                <summary className="cursor-pointer text-sm font-semibold">Day {d.day} · {d.title || "—"} {d.code ? `· code ${d.code}` : ""}</summary>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <Text label="Title" value={d.title} onChange={(title) => up("advent", { doors: g.advent.doors.map((x, j) => (j === i ? { ...x, title } : x)) })} />
                  <Text label="Code (create it in Discounts)" value={d.code} onChange={(code) => up("advent", { doors: g.advent.doors.map((x, j) => (j === i ? { ...x, code: code.toUpperCase() } : x)) })} />
                  <Text label="Link" value={d.href} onChange={(href) => up("advent", { doors: g.advent.doors.map((x, j) => (j === i ? { ...x, href } : x)) })} />
                  <MediaField label="Image" value={d.image} onChange={(image) => up("advent", { doors: g.advent.doors.map((x, j) => (j === i ? { ...x, image } : x)) })} />
                  <Area label="Text" value={d.text} onChange={(text) => up("advent", { doors: g.advent.doors.map((x, j) => (j === i ? { ...x, text } : x)) })} className="md:col-span-2" />
                </div>
              </details>
            ))}
          </div>
        </Card>
      )}

      {tab === "Tools" && (
        <div className="space-y-5">
          <Card title="SuperScan (3D AI skin scan)" sub="Page /skin-scan/: a guided 3D face scan (front and both sides, camera only, no uploads) is read by an AI vision model and a routine is built from stock. Photos are not stored.">
            <Toggle label="Skin scan page is on" checked={g.skinScan.enabled} onChange={(enabled) => up("skinScan", { enabled })} />
            <Toggle label="Show the 3D face mesh (points and lines) during the scan. Off = clean camera picture, like Face ID setup" checked={g.skinScan.mesh !== false} onChange={(mesh) => up("skinScan", { mesh })} />
            <div className="mt-3"><Area label="Intro" value={g.skinScan.intro} onChange={(intro) => up("skinScan", { intro })} /></div>
            <div className="mt-4 rounded-xl bg-brand-50 p-3">
              <Toggle label="Free samples offer: after the scan, a personal code for free samples on the first order, sent to WhatsApp with the results" checked={g.skinScan.samples !== false} onChange={(samples) => up("skinScan", { samples })} />
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <Num label="Code valid for (days)" value={g.skinScan.samplesDays ?? 30} onChange={(samplesDays) => up("skinScan", { samplesDays: Math.max(1, Math.round(samplesDays)) })} />
                <Num label="Show the public scan counter from (0 = never)" value={g.skinScan.showCount ?? 100} onChange={(showCount) => up("skinScan", { showCount: Math.max(0, Math.round(showCount)) })} />
              </div>
              <ScanCounter />
            </div>
            <p className={`mt-3 text-sm ${aiReady ? "text-green-700" : "text-sale"}`}>{aiReady ? "✓ AI key found — the scan works." : "Not connected: paste a Claude API key in Admin → Sections & AI. Until then the page offers the quiz."}</p>
          </Card>
          <Card title="Mobile apps" sub="Paste the App Store and Google Play links when the apps are live: 'Get the app' buttons then show in the footer and the account page. Empty = hidden.">
            <div className="grid gap-4 md:grid-cols-2">
              <Text label="App Store link (iPhone)" value={g.apps.ios} onChange={(ios) => up("apps", { ios })} placeholder="https://apps.apple.com/app/…" />
              <Text label="Google Play link (Android)" value={g.apps.android} onChange={(android) => up("apps", { android })} placeholder="https://play.google.com/store/apps/details?id=…" />
              <Text label="Line under the buttons (e.g. the app offer)" value={g.apps.note} onChange={(note) => up("apps", { note })} placeholder="10% off your first order in the app" />
              <Num label="App welcome: % off the first app order (automatic, 0 = off)" value={g.apps.firstPct} onChange={(firstPct) => up("apps", { firstPct })} />
              <Toggle label="Double Club points on every app order" checked={g.apps.doublePoints} onChange={(doublePoints) => up("apps", { doublePoints })} />
            </div>
          </Card>
          <Card title="Team testing (before the stores)" sub="Links for the team only. They show on Admin › Team › Test the app with a QR code, never to shoppers.">
            <div className="grid gap-4 md:grid-cols-2">
              <Text label="iPhone: TestFlight link" value={g.apps.testIos ?? ""} onChange={(testIos) => up("apps", { testIos })} placeholder="https://testflight.apple.com/join/…" />
              <Text label="Android: test link (Play testing or file link)" value={g.apps.testAndroid ?? ""} onChange={(testAndroid) => up("apps", { testAndroid })} placeholder="https://play.google.com/apps/testing/…" />
              <Text label="Build being tested" value={g.apps.testBuild ?? ""} onChange={(testBuild) => up("apps", { testBuild })} placeholder="1.0 (2)" />
            </div>
            <div className="mt-3"><Area label="What to check in this build (one per line)" value={g.apps.testNotes ?? ""} onChange={(testNotes) => up("apps", { testNotes })} /></div>
          </Card>
          <Card title="Foundation shade finder" sub="Page /shade-finder/: 5 questions → shade range, undertone letters and matching foundations in stock.">
            <Toggle label="Shade finder page is on" checked={g.shadeFinder.enabled} onChange={(enabled) => up("shadeFinder", { enabled })} />
          </Card>
        </div>
      )}

      {tab === "Subscribe & bulk" && (
        <div className="space-y-5">
          <Card title="Bulk buy" sub="Buy 2 or more of the same product in one order, paid now, and get the same % as Subscribe & save (or your own %). Never below cost + your minimum margin. SuperPrice and subscribed items are excluded.">
            <div className="grid gap-4 md:grid-cols-3">
              <Toggle label="Bulk buy discount" checked={g.bulk.enabled} onChange={(enabled) => up("bulk", { enabled })} />
              <Toggle label="Wholesale page, form and menu link (/wholesale/)" checked={g.bulk.wholesale} onChange={(wholesale) => up("bulk", { wholesale })} />
              <Num label="Discount % (0 = same as Subscribe & save)" value={g.bulk.pct} onChange={(pct) => up("bulk", { pct })} />
              <Num label="Discounted units per product, per customer a day" value={g.bulk.maxUnits} onChange={(maxUnits) => up("bulk", { maxUnits })} />
            </div>
          </Card>
          <Card title="Subscribe & save" sub="Customers choose delivery every 1, 2, 3, 4 or 6 months on the product page (the product's most common frequency is marked) and get the same discount whichever they pick. Orders are placed automatically (cash on delivery) and they can skip, change or cancel from their link. Manage them in Admin → Subscriptions.">
            <Toggle label="Offer subscriptions" checked={g.subscribe.enabled} onChange={(enabled) => up("subscribe", { enabled })} />
            <Toggle label="Products that run out open with Subscribe chosen (one tap for one-time)" checked={g.subscribe.preselect !== false} onChange={(preselect) => up("subscribe", { preselect })} />
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <Num label="Discount % (any frequency)" value={Math.max(g.subscribe.monthly, g.subscribe.quarterly)} onChange={(v) => up("subscribe", { monthly: v, quarterly: v })} />
              <div />
              <Num label="Monthly plans: discount unlocks after N delivered orders" value={g.subscribe.unlockMonthly} onChange={(unlockMonthly) => up("subscribe", { unlockMonthly })} />
              <Num label="Every 2+ months: discount unlocks after N delivered orders" value={g.subscribe.unlockQuarterly} onChange={(unlockQuarterly) => up("subscribe", { unlockQuarterly })} />
              <label className="flex items-center gap-2 text-sm font-semibold md:col-span-2"><input type="checkbox" checked={!!g.subscribe.promo?.enabled} onChange={(e) => up("subscribe", { promo: { ...g.subscribe.promo, endsAt: g.subscribe.promo?.endsAt ?? "", enabled: e.target.checked } })} /> Campaign: a % off the first order, the full discount from the 2nd order, free delivery</label>
              <Num label="Campaign: % off the first order" value={g.subscribe.promo?.firstPct ?? 5} onChange={(firstPct) => up("subscribe", { promo: { enabled: !!g.subscribe.promo?.enabled, endsAt: g.subscribe.promo?.endsAt ?? "", ...g.subscribe.promo, firstPct } })} />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={g.subscribe.promo?.freeDelivery ?? true} onChange={(e) => up("subscribe", { promo: { enabled: !!g.subscribe.promo?.enabled, endsAt: g.subscribe.promo?.endsAt ?? "", ...g.subscribe.promo, freeDelivery: e.target.checked } })} /> Campaign: free delivery on every subscription order</label>
              <Text label="Campaign ends on (YYYY-MM-DD, empty = no end)" value={g.subscribe.promo?.endsAt ?? ""} onChange={(endsAt) => up("subscribe", { promo: { ...g.subscribe.promo, enabled: !!g.subscribe.promo?.enabled, endsAt } })} placeholder="2026-12-31" />
              <Num label="Max rebate used per order ($)" value={g.subscribe.maxRebate} onChange={(maxRebate) => up("subscribe", { maxRebate })} />
              <Num label="No rebate if re-subscribing within (days)" value={g.subscribe.cooldownDays} onChange={(cooldownDays) => up("subscribe", { cooldownDays })} />
              <Text label="Only for this collection (empty = every product)" value={g.subscribe.collection} onChange={(collection) => up("subscribe", { collection })} placeholder="collection slug" />
              <Text label="Note under the options" value={g.subscribe.note} onChange={(note) => up("subscribe", { note })} />
            </div>
          </Card>
        </div>
      )}

      {tab === "SuperPrime" && (
        <div className="space-y-5">
          <Card title="SuperPrime membership" sub="Free delivery on every order, and SuperPrice with no daily limit. Paid with an order (cash on delivery works): each payment covers 30 days and is renewed at checkout, never charged by itself. One free trial per phone number.">
            <Toggle label="SuperPrime on" checked={g.prime.enabled} onChange={(enabled) => up("prime", { enabled })} />
            <div className="grid gap-4 md:grid-cols-3">
              <Text label="Name" value={g.prime.name} onChange={(name) => up("prime", { name })} />
              <Num label="Price per month ($)" step={0.01} value={g.prime.monthlyPrice} onChange={(monthlyPrice) => up("prime", { monthlyPrice })} />
              <Num label="Price per year ($)" hint="Paid once with an order, covers 365 days. 0 = no yearly plan." step={0.01} value={g.prime.yearlyPrice ?? 0} onChange={(yearlyPrice) => up("prime", { yearlyPrice })} />
              <Num label="Free trial (months)" hint="0 = no trial" value={g.prime.trialMonths} onChange={(trialMonths) => up("prime", { trialMonths })} />
              <Num label="Trial needs a first order of at least ($)" value={g.prime.trialMinOrder} onChange={(trialMinOrder) => up("prime", { trialMinOrder })} />
              <Num label="Free delivery for members from ($)" hint="Stops $2 orders costing a $4 delivery. 0 = every order." value={g.prime.freeMin} onChange={(freeMin) => up("prime", { freeMin })} />
            </div>
            <Toggle label="Members get SuperPrice with no daily limit" checked={g.prime.unlimitedSuperPrice} onChange={(unlimitedSuperPrice) => up("prime", { unlimitedSuperPrice })} />
          </Card>
          <Card title="Free-trial campaign" sub="Switch on to give the free trial to everyone, with no minimum order (for example during Black Friday). Still one trial per phone number.">
            <Toggle label="Campaign on: free trial with any order" checked={g.prime.promo.enabled} onChange={(enabled) => up("prime", { promo: { ...g.prime.promo, enabled } })} />
            <Text label="Ends on (optional)" type="date" value={g.prime.promo.endsAt.slice(0, 10)} onChange={(d) => up("prime", { promo: { ...g.prime.promo, endsAt: d ? `${d}T23:59:59+02:00` : "" } })} />
          </Card>
        </div>
      )}

      {tab === "Price match" && (
        <div className="space-y-5">
          <Card title="SuperPrice Guaranteed" sub="Every night at 3 am we read the shops below and find our products there (same item, or brand + name + size). When a shop sells an item for less, the website and app sell it below their price, never under cost + your margin. When they go back up, our own price comes back by itself.">
            <Toggle label="SuperPrice on" checked={g.priceMatch.enabled} onChange={(enabled) => up("priceMatch", { enabled })} />
            <Toggle label="Show SuperPrice to shoppers" hint="Badge and comparison on the product page, the reveal in the bag and the guarantee at checkout. Off: prices still drop, quietly." checked={g.priceMatch.badge} onChange={(badge) => up("priceMatch", { badge })} />
            <div className="grid gap-4 md:grid-cols-3">
              <Num label="Shop is cheaper: go below them by (%)" hint="0 = match their price" value={g.priceMatch.beatPct} onChange={(beatPct) => up("priceMatch", { beatPct })} />
              <Num label="Shop has the same price: go below them by (%)" hint="0 = leave it" value={g.priceMatch.tieBeatPct} onChange={(tieBeatPct) => up("priceMatch", { tieBeatPct })} />
              <Num label="Never under cost + (%)" hint="Imported items use the landed cost (freight, duty and VAT)." value={g.priceMatch.marginPct} onChange={(marginPct) => up("priceMatch", { marginPct })} />
              <Num label="Never more than (%) off our price" value={g.priceMatch.maxOffPct} onChange={(maxOffPct) => up("priceMatch", { maxOffPct })} />
              <Num label="No cost on file: assume a margin of (%)" hint="Trial setting until supplier costs are added. 0 = never SuperPrice items without a cost." value={g.priceMatch.assumeMarginPct} onChange={(assumeMarginPct) => up("priceMatch", { assumeMarginPct })} />
              <Num label="SuperPrice units per item per order" value={g.priceMatch.maxUnits} onChange={(maxUnits) => up("priceMatch", { maxUnits })} />
              <Num label="Found it cheaper: gift Club points" hint="We match their price and add these points (no extra discount). 0 = no points." value={g.priceMatch.gift?.points ?? 50} onChange={(points) => up("priceMatch", { gift: { ...(g.priceMatch.gift ?? { points: 50, samples: 3 }), points } })} />
              <Num label="Found it cheaper: free samples in the gift pack" hint="0 = no sample pack." value={g.priceMatch.gift?.samples ?? 3} onChange={(samples) => up("priceMatch", { gift: { ...(g.priceMatch.gift ?? { points: 50, samples: 3 }), samples } })} />
            </div>
            <Toggle label="Don't compare a product with the shop we buy it from" hint="Products imported from NeoVitale (our active supplier) are not cut below that same shop's price (we'd be selling under our own buying price)." checked={g.priceMatch.skipOwnSource} onChange={(skipOwnSource) => up("priceMatch", { skipOwnSource })} />
            <Toggle label="One SuperPrice order per customer a day" hint="By phone number. A second order the same day pays the regular price (the customer is told first). Coupons, wheel prizes and member prices never apply on top of a SuperPrice." checked={g.priceMatch.oncePerDay} onChange={(oncePerDay) => up("priceMatch", { oncePerDay })} />
          </Card>
          <Card title="Shops we compare with" sub="Shopify shops with a public product feed, priced in US dollars. Turn off “Show name” to say “cheaper than other shops” without naming the shop. “Everyday code %”: a code the shop always runs; we go below their price after that code.">
            <div className="space-y-3">
              {g.priceMatch.sites.map((s, i) => {
                const set = (patch: Partial<typeof s>) => up("priceMatch", { sites: g.priceMatch.sites.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                return (
                  <div key={i} className="grid items-end gap-3 md:grid-cols-[1fr_1fr_110px_auto_auto_auto]">
                    <Text label={i ? "" : "Web address"} value={s.domain} placeholder="shop.com" onChange={(domain) => set({ domain: domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "") })} />
                    <Text label={i ? "" : "Name shown"} value={s.label} onChange={(label) => set({ label })} />
                    <label className="block text-sm">
                      {!i && <span className="mb-1 block text-xs font-semibold text-muted" title="A discount code this shop always runs (e.g. 10% off everything). Counted when we decide how low to go; their shelf price is still what customers see.">Everyday code %</span>}
                      <input type="number" min={0} max={50} step={1} value={s.codePct ?? ""} placeholder="0" onChange={(e) => set({ codePct: e.target.value === "" ? undefined : Math.max(0, Math.min(50, Number(e.target.value))) })} className="w-full rounded-lg border border-line px-3 py-2" />
                    </label>
                    <Toggle label="On" checked={s.enabled} onChange={(enabled) => set({ enabled })} />
                    <Toggle label="Show name" checked={s.showName} onChange={(showName) => set({ showName })} />
                    <button type="button" onClick={() => up("priceMatch", { sites: g.priceMatch.sites.filter((_, j) => j !== i) })} className="pb-2 text-sale" aria-label="Remove">✕</button>
                  </div>
                );
              })}
              <button type="button" onClick={() => up("priceMatch", { sites: [...g.priceMatch.sites, { domain: "", label: "", enabled: true, showName: true }] })} className="text-sm font-semibold text-brand-600">+ Add shop</button>
            </div>
          </Card>
          <Card title="Last check" sub="Save your changes first, then check now, or wait for tonight's check.">
            <PriceMatchReport />
          </Card>
        </div>
      )}

      {tab === "Gamification" && (
        <div className="space-y-5">
          <Card title="Gamification" sub="Goals, badges, streaks and quests that reward shoppers with Club points. Points only: no prizes of chance. The spin-to-win wheel is in the Sign-up pop-up tab (every spin wins).">
            <Toggle label="Gamification on" checked={g.game.enabled} onChange={(enabled) => up("game", { enabled })} />
            <Toggle label="Celebrations (confetti and phone vibration on reached goals)" hint="Always off for visitors who turn on reduce motion." checked={g.game.celebrate} onChange={(celebrate) => up("game", { celebrate })} />
          </Card>
          <Card title="Reward ladder in the bag" sub="One bar with milestones: free delivery, gift and sample tiers (from Promotions and Samples), and double Club points.">
            <Toggle label="Double points step on" checked={g.game.ladder.enabled} onChange={(enabled) => up("game", { ladder: { ...g.game.ladder, enabled } })} />
            <Num label="Orders of at least ($) earn double Club points (0 = off)" value={g.game.ladder.doublePointsAt} onChange={(doublePointsAt) => up("game", { ladder: { ...g.game.ladder, doublePointsAt } })} />
          </Card>
          <Card title="Double points week" sub="Every order a Club member places in the first days after their first order earns double points (never more than ×2 with the other doubles). A WhatsApp nudge goes out before it ends (template: double_points_week, in WhatsApp → Automations).">
            <div className="grid gap-4 md:grid-cols-3">
              <Toggle label="Double points week on" checked={g.game.welcome?.enabled ?? false} onChange={(enabled) => up("game", { welcome: { ...g.game.welcome, enabled } })} />
              <Num label="Days after the first order" value={g.game.welcome?.days ?? 7} onChange={(days) => up("game", { welcome: { ...g.game.welcome, days: Math.max(1, Math.round(days)) } })} />
              <Num label="WhatsApp nudge on day (0 = none)" value={g.game.welcome?.nudgeDay ?? 5} onChange={(nudgeDay) => up("game", { welcome: { ...g.game.welcome, nudgeDay: Math.max(0, Math.round(nudgeDay)) } })} />
            </div>
          </Card>
          <Card title="Badges" sub="Earned once each and shown in the customer's account. Points are paid the first time the account is opened after earning it.">
            <Toggle label="Badges on" checked={g.game.badges.enabled} onChange={(enabled) => up("game", { badges: { ...g.game.badges, enabled } })} />
            <div className="grid gap-4 md:grid-cols-4">
              {BADGES.map((b) => <Num key={b.id} label={`${b.name} (points)`} hint={b.text} value={g.game.badges.points[b.id] ?? 0} onChange={(v) => up("game", { badges: { ...g.game.badges, points: { ...g.game.badges.points, [b.id]: v } } })} />)}
            </div>
          </Card>
          <Card title="Review quest" sub="Review N products you bought (verified reviews from the WhatsApp link).">
            <Toggle label="Quest on" checked={g.game.quest.enabled} onChange={(enabled) => up("game", { quest: { ...g.game.quest, enabled } })} />
            <div className="grid gap-4 md:grid-cols-2">
              <Num label="Reviews needed" value={g.game.quest.reviews} onChange={(reviews) => up("game", { quest: { ...g.game.quest, reviews } })} />
              <Num label="Points when complete" value={g.game.quest.points} onChange={(points) => up("game", { quest: { ...g.game.quest, points } })} />
            </div>
          </Card>
          <Card title="Refill streak" sub="Subscribe & save customers earn bonus points on every Nth delivered refill.">
            <Toggle label="Refill streak on" checked={g.game.streak.enabled} onChange={(enabled) => up("game", { streak: { ...g.game.streak, enabled } })} />
            <div className="grid gap-4 md:grid-cols-2">
              <Num label="Every N delivered refills" value={g.game.streak.every} onChange={(every) => up("game", { streak: { ...g.game.streak, every } })} />
              <Num label="Bonus points" value={g.game.streak.points} onChange={(points) => up("game", { streak: { ...g.game.streak, points } })} />
            </div>
          </Card>
          <Card title="Daily tip check-in (app)" sub="A pharmacist tip a day on the app home. Opening it N days in a row earns points (Club members).">
            <Toggle label="Check-in on" checked={g.game.checkin.enabled} onChange={(enabled) => up("game", { checkin: { ...g.game.checkin, enabled } })} />
            <div className="grid gap-4 md:grid-cols-2">
              <Num label="Days in a row" value={g.game.checkin.days} onChange={(days) => up("game", { checkin: { ...g.game.checkin, days } })} />
              <Num label="Points for a full streak" value={g.game.checkin.points} onChange={(points) => up("game", { checkin: { ...g.game.checkin, points } })} />
            </div>
            <Area label="Tips (one per line, shown in order, one a day)" hint={`${g.game.checkin.tips.filter((x) => x.trim()).length} tips · leave empty to use the built-in list`} rows={10} value={g.game.checkin.tips.join("\n")} onChange={(v) => up("game", { checkin: { ...g.game.checkin, tips: v.split("\n") } })} />
          </Card>
          <Card title="Referral race" sub="Bonus points when a member's link brings 3, 5, 10… friends (on top of the points per friend).">
            <Toggle label="Referral race on" checked={g.game.race.enabled} onChange={(enabled) => up("game", { race: { ...g.game.race, enabled } })} />
            <div className="grid gap-4 md:grid-cols-3">
              {g.game.race.steps.map((st, i) => (
                <div key={i} className="grid grid-cols-2 gap-2">
                  <Num label="Friends" value={st.friends} onChange={(friends) => up("game", { race: { ...g.game.race, steps: g.game.race.steps.map((x, j) => (j === i ? { ...x, friends } : x)) } })} />
                  <Num label="Points" value={st.points} onChange={(points) => up("game", { race: { ...g.game.race, steps: g.game.race.steps.map((x, j) => (j === i ? { ...x, points } : x)) } })} />
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === "Look, motion & duplicates" && (
        <div className="space-y-5">
          <Card title="Animations" sub="Sections rising in on scroll, cards lifting, the bag bouncing, the glowing Routine finder link. Always off for visitors who turn on “reduce motion”.">
            <Toggle label="Animations on" checked={g.motion !== false} onChange={(motion) => (saver.touch(), setG({ ...g, motion }))} />
          </Card>
          <Card title="Uniform product photos" sub="Every photo sits in the same frame. White photo backgrounds blend into it, so mixed photos look like one set.">
            <div className="grid gap-4 md:grid-cols-2">
              <Select label="Frame colour" value={g.images.frame} onChange={(frame) => up("images", { frame })} options={[["grey", "Light grey (Sephora style)"], ["white", "White"]]} />
              <Num label="Margin around the product (%)" value={g.images.padding} onChange={(padding) => up("images", { padding })} />
            </div>
          </Card>
          <Card title="Same product in both catalogs" sub="When Neovitale and Skin Society sell the same item (same brand, name and size), show it once.">
            <div className="grid gap-4 md:grid-cols-2">
              <Toggle label="Show each product once" checked={g.dedupe.enabled} onChange={(enabled) => up("dedupe", { enabled })} />
              <Select label="Which listing to keep" value={g.dedupe.prefer} onChange={(prefer) => up("dedupe", { prefer })} options={[["cheapest", "The cheapest in stock"], ["neovitale.com", "Neovitale's"], ["skinsociety.me", "Skin Society's"]]} />
            </div>
            <p className="mt-2 text-xs text-muted">The hidden listing's page redirects to the one kept. Nothing is deleted — switch this off to show both again.</p>
          </Card>
        </div>
      )}
    </div>
  );
}

/** WhatsApp price launch offer: settings, the code template, and how it is doing. */
function WaPriceCard({ g, up }: { g: Growth; up: (p: Partial<WaPrice>) => void }) {
  const w = { ...defaultWaPrice, ...g.waPrice };
  const [st, setSt] = useState<{ stats: Record<string, number>; upTo: number; recent: { code: string; name: string; phone: string; email: string; consent: boolean; createdAt: string; sentVia?: string; verifiedAt?: string; usedAt?: string; orderId?: string }[] } | null>(null);
  const [msg, setMsg] = useState("");
  const load = () => fetch("/api/admin/waprice/").then((r) => r.json()).then(setSt).catch(() => {});
  useEffect(() => void load(), []);
  const act = async (action: string) => { setMsg(""); const r = await fetch("/api/admin/waprice/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }); const d = await r.json().catch(() => ({})); setMsg(r.ok ? (action === "template" ? "✓ Code template sent to Meta for approval (usually minutes)." : `✓ Headline now “up to ${d.upTo}% off”.`) : `⚠️ ${d.error}`); load(); };
  const s = st?.stats ?? {};
  return (
    <Card title="WhatsApp price (launch offer)" sub="First order at cost + your margin on every product, one order per client, code sent to WhatsApp. It is part of the pricing scenario “WhatsApp price launch”: switching to another scenario (Pricing → Scenarios) turns it and its pop-up off.">
      <div className="grid gap-4 md:grid-cols-2">
        <Toggle label="Offer on (launch pop-up, checkout strip, code at checkout)" checked={w.enabled} onChange={(enabled) => up({ enabled })} />
        <Toggle label="Email the customer the offer details and every order update" checked={w.emailUpdates} onChange={(emailUpdates) => up({ emailUpdates })} />
        <Num label="Our margin on every product (%)" value={w.marginPct} onChange={(marginPct) => up({ marginPct })} />
        <Num label="Code valid for (days)" value={w.validDays} onChange={(validDays) => up({ validDays })} />
        <Text label="Title" value={w.title} onChange={(title) => up({ title })} />
        <Text label="Tab label" value={w.tabLabel} onChange={(tabLabel) => up({ tabLabel })} />
        <Area label="Text" value={w.text} onChange={(text) => up({ text })} className="md:col-span-2" />
        <Num label="Open the launch pop-up after (seconds)" value={w.delaySeconds} onChange={(delaySeconds) => up({ delaySeconds })} />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 text-center text-sm md:grid-cols-5">
        {[["Sign-ups", s.signups], ["Codes sent", s.sent], ["Unlocked", s.verified], ["Orders", s.orders], ["Revenue", s.revenue !== undefined ? `$${Math.round(s.revenue)}` : undefined]].map(([l, v]) => (
          <div key={l as string} className="rounded-lg bg-brand-50 p-3"><p className="text-xl font-bold">{v ?? 0}</p><p className="text-xs text-muted">{l}</p></div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">Pop-up headline: up to {st?.upTo ?? "…"}% off</span>
        <button onClick={() => act("refresh")} className="rounded-lg border border-line px-3 py-1.5">Recalculate</button>
        <button onClick={() => act("template")} className="rounded-lg border border-line px-3 py-1.5">Create the WhatsApp code template</button>
        {msg && <span>{msg}</span>}
      </div>
      {!!st?.recent.length && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-muted"><tr><th className="p-1">Code</th><th className="p-1">Name</th><th className="p-1">WhatsApp</th><th className="p-1">Email</th><th className="p-1">Offers</th><th className="p-1">Sent</th><th className="p-1">Unlocked</th><th className="p-1">Order</th></tr></thead>
            <tbody>{st.recent.map((r) => <tr key={r.code} className="border-t border-line"><td className="p-1 font-mono">{r.code}</td><td className="p-1">{r.name}</td><td className="p-1">+{r.phone}</td><td className="p-1">{r.email}</td><td className="p-1">{r.consent ? "yes" : "no"}</td><td className="p-1">{r.sentVia ?? "—"}</td><td className="p-1">{r.verifiedAt ? "✓" : ""}</td><td className="p-1">{r.orderId ?? ""}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/** SuperScan numbers: scans so far and free-samples codes handed out (last 30 days). */
function ScanCounter() {
  const [d, setD] = useState<{ total: number; claims: number; today: number; last30: number; days: { day: string; scans: number; claims: number }[] } | null>(null);
  useEffect(() => { fetch("/api/admin/scan-stats/", { cache: "no-store" }).then((r) => r.json()).then(setD).catch(() => {}); }, []);
  if (!d) return <p className="mt-3 text-sm text-muted">Loading scan numbers…</p>;
  const max = Math.max(1, ...d.days.map((x) => x.scans));
  return (
    <div className="mt-3 text-sm">
      <p><b>{d.total.toLocaleString("en-US")}</b> scans so far · <b>{d.today}</b> today · <b>{d.last30}</b> in 30 days · <b>{d.claims}</b> free-samples codes</p>
      <div className="mt-2 flex h-16 items-end gap-[3px]" aria-label="Scans per day, last 30 days">
        {d.days.map((x) => <div key={x.day} title={`${x.day}: ${x.scans} scans, ${x.claims} codes`} className="flex-1 rounded-t bg-brand-500" style={{ height: `${Math.max(2, (x.scans / max) * 100)}%` }} />)}
      </div>
    </div>
  );
}

