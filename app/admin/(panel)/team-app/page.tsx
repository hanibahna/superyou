import Link from "next/link";
import { getGrowth } from "@/lib/growth-store";
import { barcodeSvg } from "@/lib/barcode";
import { siteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

// Team testing: how staff get the app on their phone before it is in the stores.
// The links are set in Admin › Growth › Apps › Team testing.
const DEFAULT_CHECKS = [
  "Home loads with the same blocks as the website and the menu opens every category",
  "Search finds a product you know, with the right price",
  "Add to bag, change quantity, remove",
  "Checkout: area, address, delivery fee and total are right (do not place a real order unless asked)",
  "SuperScan opens the camera",
  "Arabic and French: switch language and check a product page",
];

const qr = async (url: string) => (url ? await barcodeSvg(url, "qrcode", { scale: 4 }).catch(() => "") : "");

function Qr({ svg, label }: { svg: string; label: string }) {
  if (!svg) return null;
  return (
    <div className="shrink-0 text-center">
      <div className="h-36 w-36 rounded-lg border border-line bg-white p-2 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="mt-1 text-xs text-muted">{label}</p>
    </div>
  );
}

export default async function TeamAppPage() {
  const g = await getGrowth();
  const a = g.apps;
  const site = `${siteUrl()}/?utm_source=team_test`;
  const [qIos, qAndroid, qSite] = await Promise.all([qr(a.testIos ?? ""), qr(a.testAndroid ?? ""), qr(site)]);
  const checks = (a.testNotes ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const list = checks.length ? checks : DEFAULT_CHECKS;
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Test the app</h1>
        <p className="text-sm text-muted">For the team: get SuperYou on your phone before it is in the stores.{a.testBuild ? <> Build being tested: <b>{a.testBuild}</b>.</> : null}</p>
      </div>

      <section className="rounded-xl border border-line bg-white p-5">
        <h2 className="font-semibold">On your computer: iPhone preview</h2>
        <p className="mt-1 text-sm">See and use the shop inside a life-size iPhone Pro Max frame, without a phone. <Link className="font-semibold underline" href="/admin/team-app/preview/">Open the iPhone preview</Link></p>
      </section>

      <section className="rounded-xl border border-line bg-white p-5">
        <h2 className="font-semibold">iPhone app (TestFlight)</h2>
        {a.testIos ? (
          <div className="mt-3 flex flex-wrap items-start gap-5">
            <Qr svg={qIos} label="Scan with the iPhone camera" />
            <ol className="min-w-0 flex-1 list-decimal space-y-1 ps-5 text-sm">
              <li>Install Apple&apos;s free <b>TestFlight</b> app from the App Store.</li>
              <li>Scan the code, or open this link on the iPhone: <a className="break-all underline" href={a.testIos} target="_blank" rel="noreferrer">{a.testIos}</a></li>
              <li>Tap <b>Accept</b>, then <b>Install</b>. New builds update by themselves.</li>
            </ol>
          </div>
        ) : (
          <div className="mt-2 space-y-2 text-sm">
            <p>{a.testBuild ? <>Build <b>{a.testBuild}</b> is</> : <>The latest build is</>} on TestFlight for the <b>SuperYou team</b> group (internal testing, no Apple review needed).</p>
            <ol className="list-decimal space-y-1 ps-5">
              <li>Install Apple&apos;s free <b>TestFlight</b> app from the App Store.</li>
              <li>Open the TestFlight email invite from Apple on the iPhone and tap <b>View in TestFlight</b>, then <b>Accept</b> and <b>Install</b>. New builds update by themselves.</li>
            </ol>
            <p className="text-muted">To add a team member: App Store Connect › Users and Access › add them (role Customer Support or App Manager), then TestFlight › SuperYou team › Testers ›&nbsp;+. A public join link (paste it in <Link className="underline" href="/admin/growth/">Growth › Apps › Team testing</Link> to show a QR code here) needs an external group and a short Apple beta review.</p>
          </div>
        )}
      </section>

      {a.testAndroid ? (
        <section className="rounded-xl border border-line bg-white p-5">
          <h2 className="font-semibold">Android app</h2>
          <div className="mt-3 flex flex-wrap items-start gap-5">
            <Qr svg={qAndroid} label="Scan with the phone camera" />
            <p className="min-w-0 flex-1 text-sm">Scan the code, or open this link on the Android phone and follow the steps: <a className="break-all underline" href={a.testAndroid} target="_blank" rel="noreferrer">{a.testAndroid}</a></p>
          </div>
        </section>
      ) : null}

      <section className="rounded-xl border border-line bg-white p-5">
        <h2 className="font-semibold">Available now: the website as an app icon</h2>
        <p className="mt-1 text-sm text-muted">This is the website, not the native app, but it tests the same shop, prices and checkout.</p>
        <div className="mt-3 flex flex-wrap items-start gap-5">
          <Qr svg={qSite} label="Opens the shop" />
          <div className="min-w-0 flex-1 space-y-3 text-sm">
            <div>
              <p className="font-semibold">iPhone (Safari)</p>
              <ol className="list-decimal space-y-1 ps-5"><li>Scan the code and open the shop in Safari.</li><li>Tap the Share button, then <b>Add to Home Screen</b>.</li><li>Open SuperYou from the new icon.</li></ol>
            </div>
            <div>
              <p className="font-semibold">Android (Chrome)</p>
              <ol className="list-decimal space-y-1 ps-5"><li>Scan the code and open the shop in Chrome.</li><li>Tap the three dots, then <b>Add to Home screen</b> or <b>Install app</b>.</li><li>Open SuperYou from the new icon.</li></ol>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-line bg-white p-5">
        <h2 className="font-semibold">What to check</h2>
        <ul className="mt-2 list-disc space-y-1 ps-5 text-sm">{list.map((c, i) => <li key={i}>{c}</li>)}</ul>
        <p className="mt-3 text-sm text-muted">Found a problem? Take a screenshot and note the phone model, what you tapped and what happened.</p>
      </section>
    </div>
  );
}
