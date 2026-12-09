import { NextResponse, after, type NextRequest } from "next/server";

// Nightly price check (Vercel Cron, see vercel.json). Each call answers at once and does its
// work afterwards: one shop (or the final "apply" step), then it calls itself for the next one.
// Answering first means no call waits on the next, so each gets its own full time limit.
export const maxDuration = 300;

export async function GET(req: NextRequest) {
  // Call ourselves on the address this request came in on: going through superyoulb.com would
  // redirect to www and the redirect drops the Authorization header, so the next step was refused.
  const self = new URL(req.url).origin;
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("Unauthorized", { status: 401 });
  if (req.nextUrl.searchParams.has("top")) {
    // Every 3 hours: best-sellers and SuperPrice products only.
    after(async () => { await (await import("@/lib/price-match")).refreshTop().catch((e) => console.error("[price-match top]", e)); });
    return NextResponse.json({ ok: true, top: true });
  }
  const hop = Number(req.nextUrl.searchParams.get("hop") ?? "0");
  after(async () => {
    const pm = await import("@/lib/price-match");
    if (!hop) {
      const { running } = await pm.getReport();
      const resume = req.nextUrl.searchParams.has("resume");
      if (running && !pm.stalled(running)) return; // still going: leave it
      // A stalled run (a call was cut off) carries on from the shop and page it stopped at,
      // unless it is from an earlier day; "resume" calls never start a new run.
      const fresh = running && Date.now() - Date.parse(running.startedAt) < 16 * 3600_000;
      if (!fresh) { if (resume) return; await pm.startRun(); }
      else console.log(`[price-match] resuming run from ${running!.startedAt} at shop ${running!.site}, page ${running!.page}`);
    }
    const { more } = await pm.step().catch((e) => (console.error("[price-match step]", e), { more: false }));
    if (more && hop < 300) // 39 shops, big ones take several steps
      await fetch(`${self}/api/cron/price-match/?hop=${hop + 1}`, { headers: secret ? { authorization: `Bearer ${secret}` } : {}, cache: "no-store" }).catch((e) => console.error("[price-match chain]", e));
  });
  return NextResponse.json({ ok: true, hop });
}
