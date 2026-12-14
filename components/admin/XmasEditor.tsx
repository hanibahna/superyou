"use client";

import { Fragment, useEffect, useState } from "react";
import { HUNT_SPOTS, beirutDay, type Xmas } from "@/lib/xmas";
import { Card, Header, Num, Select, Text, Area, Toggle, useSaver } from "./fields";

export function XmasEditor({ initial, stats }: { initial: Xmas; stats: { claims: number; finds: Record<string, number> } }) {
  const [x, setX] = useState<Xmas>(initial);
  const saver = useSaver("/api/admin/xmas/");
  const set = (patch: Partial<Xmas>) => { saver.touch(); setX({ ...x, ...patch }); };
  const ended = !!x.endsAt && beirutDay() > x.endsAt;
  const live = x.enabled && !ended;
  return (
    <div>
      <Header title="Christmas mode" sub="One switch dresses the whole shop for Christmas. Each part can be turned on or off below." saver={saver} onSave={() => saver.save(x)} />
      <div className="space-y-6">
        <section className={`flex flex-wrap items-center justify-between gap-4 rounded-xl p-5 text-white shadow-sm ${live ? "" : "bg-[#3a3a3a]"}`} style={live ? { background: "linear-gradient(120deg,#123528,#1d4a37 55%,#7d1522)" } : undefined}>
          <div>
            <p className="text-lg font-semibold">{live ? "🎄 Christmas mode is ON" : ended ? "Christmas mode has ended (past the last day)" : "Christmas mode is OFF"}</p>
            <p className="text-sm text-white/75">{live ? `Live on the shop until ${x.endsAt || "you turn it off"}. After that the shop goes back to normal by itself.` : "Turn it on and save to dress the shop."}</p>
          </div>
          <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold">
            <span>{x.enabled ? "On" : "Off"}</span>
            <button type="button" role="switch" aria-checked={x.enabled} onClick={() => set({ enabled: !x.enabled })} className={`relative h-8 w-14 rounded-full transition ${x.enabled ? "bg-[#e8c06a]" : "bg-white/30"}`}>
              <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${x.enabled ? "left-7" : "left-1"}`} />
            </button>
          </label>
        </section>

        <Card title="Dates">
          <div className="grid gap-4 md:grid-cols-3">
            <Text label="Last day (Beirut)" type="date" value={x.endsAt} onChange={(endsAt) => set({ endsAt })} hint="The theme switches itself off after this day. Leave empty to keep it until you turn it off." />
          </div>
        </Card>

        <Card title="Look & feel" sub="Snow, lights and colours across every page of the shop. Checkout stays calm: no snow while people pay.">
          <div className="grid gap-4 md:grid-cols-2">
            <Toggle label="Falling snow" hint="Soft warm-white flakes in three depths with golden lights behind." checked={x.snow.enabled} onChange={(enabled) => set({ snow: { ...x.snow, enabled } })} />
            <Select label="How much snow" value={x.snow.amount} onChange={(amount) => set({ snow: { ...x.snow, amount } })} options={[["light", "Light"], ["medium", "Medium"], ["heavy", "Heavy"]]} />
            <Toggle label="Snow reacts to the mouse, scrolling and touch" hint="Flakes part around the cursor and drift with it; scrolling rushes them past; on phones a finger pushes them and tilting blows them." checked={x.snow.interactive} onChange={(interactive) => set({ snow: { ...x.snow, interactive } })} />
            <Toggle label="Warm golden glow" hint="Soft gold lights floating behind the snow, and a lantern glow around the mouse." checked={x.snow.glow} onChange={(glow) => set({ snow: { ...x.snow, glow } })} />
            <Toggle label="Decorations" hint="Santa hat on the logo and warm fairy lights under the header." checked={x.decor} onChange={(decor) => set({ decor })} />
            <Select label="Add to bag buttons" value={x.buttons ?? "cranberry"} onChange={(buttons) => set({ buttons })} options={[["cranberry", "Cranberry red with snow"], ["pine", "Pine green with snow"], ["dark", "Usual colour with snow"], ["plain", "Usual buttons, no snow"]]} />
            <Toggle label="Christmas colours" hint="Cranberry and warm ivory while it runs. Your saved theme in Themes & colours comes back after." checked={x.colours} onChange={(colours) => set({ colours })} />
            <Toggle label="Sparkle on Add to bag" hint="Snowflakes and gold sparkles burst from the button." checked={x.cartBurst} onChange={(cartBurst) => set({ cartBurst })} />
            <Select label="Background Christmas music" hint="Gentle instrumental carols (Jingle Bells, Silent Night, Deck the Halls…), soft volume. Browsers only allow sound after a first tap. Shoppers can always turn it off with ♪ in the strip." value={x.music} onChange={(music) => set({ music })} options={[["auto", "Starts on the shopper's first tap (soft)"], ["button", "Only when they press ♪"], ["off", "Off"]]} />
            <Toggle label="Christmas sounds" hint="Sleigh bells on Add to bag, chimes in the gift hunt. Only after a shopper taps; shoppers can mute with 🔔 in the strip." checked={x.sound} onChange={(sound) => set({ sound })} />
          </div>
        </Card>

        <Card title="Christmas strip & countdown" sub="Replaces the announcement bar at the top of the site while Christmas mode runs.">
          <div className="grid gap-4 md:grid-cols-2">
            <Toggle label="Show the Christmas strip" checked={x.strip.enabled} onChange={(enabled) => set({ strip: { ...x.strip, enabled } })} />
            <Toggle label="Live countdown to Christmas" hint="In the strip, as a band on the homepage, and big on /christmas/." checked={x.countdown} onChange={(countdown) => set({ countdown })} />
            <Text label="Greeting" value={x.strip.text} onChange={(text) => set({ strip: { ...x.strip, text } })} className="md:col-span-2" hint="Shown in turn with the gift hunt and today's advent door." />
          </div>
        </Card>

        <Card title="Gift hunt (game)" sub={`${HUNT_SPOTS.length} little gift boxes hide on: ${HUNT_SPOTS.map((s) => s.label).join(", ")}. Shoppers who find all of them enter their WhatsApp number and get a one-off code (one per person; works on sale items too, never below your minimum-margin prices).`}>
          <div className="grid gap-4 md:grid-cols-4">
            <Toggle label="Gift hunt is on" checked={x.hunt.enabled} onChange={(enabled) => set({ hunt: { ...x.hunt, enabled } })} />
            <label className="block text-sm"><span className="font-medium">Reward</span>
              <select value={x.hunt.reward ?? "samples"} onChange={(e) => set({ hunt: { ...x.hunt, reward: e.target.value as "samples" | "percent" } })} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2">
                <option value="samples">Free samples: one per product bought</option>
                <option value="percent">% off</option>
              </select>
            </label>
            {(x.hunt.reward ?? "samples") === "percent" && <Num label="Reward: % off" value={x.hunt.percent} min={1} onChange={(percent) => set({ hunt: { ...x.hunt, percent } })} />}
            {(x.hunt.reward ?? "samples") === "percent" && <Num label="Minimum order ($)" value={x.hunt.minSubtotal} onChange={(minSubtotal) => set({ hunt: { ...x.hunt, minSubtotal } })} />}
            <Num label="Code valid (days)" value={x.hunt.validDays} min={1} onChange={(validDays) => set({ hunt: { ...x.hunt, validDays } })} hint="Never past the last day above." />
          </div>
          <div className="mt-4 rounded-lg bg-[#f6f7f6] p-3 text-sm">
            <b>This season so far:</b> {stats.claims} {stats.claims === 1 ? "code" : "codes"} unwrapped · gifts found: {HUNT_SPOTS.map((s) => `${s.label} ${stats.finds[s.id] ?? 0}`).join(" · ")}
          </div>
        </Card>

        <Card title="Games & pages">
          <div className="grid gap-4 md:grid-cols-2">
            <Toggle label="Christmas spin wheel" hint="The spin-to-win pop-up (Growth › Sign-up pop-up) in cranberry, pine and gold. Same prizes and odds." checked={x.wheel} onChange={(wheel) => set({ wheel })} />
            <Toggle label="Fill empty advent doors with real offers" hint="Doors you left empty in Growth › Advent calendar show a product already on sale, a different brand each day." checked={x.adventAuto} onChange={(adventAuto) => set({ adventAuto })} />
            <Select label="Homepage main banner (1–24 Dec)" value={x.heroAdvent ?? true ? "advent" : "hero"} onChange={(v) => set({ heroAdvent: v === "advent" })} options={[["advent", "Advent calendar (doors, today glowing)"], ["hero", "Usual Christmas banner"]]} />
            <Select label="Advent banner doors" value={x.adventLayout ?? "tree"} onChange={(adventLayout) => set({ adventLayout })} options={[["tree", "Christmas tree (star on top)"], ["grid", "Grid, like the calendar page"]]} />
            <Text label="Advent banner heading" value={x.adventTitle ?? "Unwrap the super in you, one door a day"} onChange={(adventTitle) => set({ adventTitle })} hint="The line under it shows today's door by itself. From 25 December the usual banner comes back." />
          </div>
        </Card>

        <Card title="Make it dance & Christmas cards" sub="Homepage button and pop-up: the page dances to a Christmas jingle, a different dance and tune on every tap. Shoppers can then send it as a dancing Christmas card link by WhatsApp or email.">
          <div className="grid gap-4 md:grid-cols-2">
            <Toggle label="“Make it dance” button" checked={x.dance.enabled} onChange={(enabled) => set({ dance: { ...x.dance, enabled } })} />
            <Toggle label="Daily bell contest" hint="Shoppers join with a WhatsApp code and a scoreboard name; 3 tries a day on the carol of the day; top 10 board; the day's winner picks one of the ornaments below. Runs until 24 December." checked={x.contest?.enabled ?? true} onChange={(enabled) => set({ contest: { ...x.contest, enabled } })} />
            <Toggle label="Contest morning WhatsApp" hint="At 10:00 each day, players who ticked 'remind me' get: your 3 tries are back, today's carol, link. Needs the bell_contest_daily template approved (Admin → WhatsApp templates). Off until you switch it on." checked={!!x.contest?.reminder} onChange={(reminder) => set({ contest: { enabled: x.contest?.enabled ?? true, reminder } })} />
            <Toggle label="Pop-up on the homepage" hint="Off for now: the menu only opens from the Christmas button." checked={x.dance.popup} onChange={(popup) => set({ dance: { ...x.dance, popup } })} />
          </div>
          <div className="mt-4">
            <Area label="Ornaments on the show's tree" rows={5} value={(x.ornaments ?? []).join("\n")} onChange={(v) => set({ ornaments: v.split("\n").slice(0, 15) })} placeholder={"One product per line: paste its link or its slug\nhttps://www.superyoulb.com/products/hyaluron-filler-moisture-booster/"} hint="Up to 15 products. Each bell a shopper rings hangs the next one on the tree, and the end of the show links to them. Leave empty to use the products on whatever page the shopper is on." />
          </div>
          <ContestWinners />
          <div className="mt-4 grid gap-4 md:grid-cols-4">
            <Toggle label="Promo code on the cards" checked={x.card.enabled} onChange={(enabled) => set({ card: { ...x.card, enabled } })} />
            <Text label="Code" value={x.card.code} onChange={(code) => set({ card: { ...x.card, code: code.toUpperCase().replace(/[^A-Z0-9-]/g, "") } })} />
            <label className="block text-sm"><span className="font-medium">Reward</span>
              <select value={x.card.reward ?? "samples"} onChange={(e) => set({ card: { ...x.card, reward: e.target.value as "samples" | "percent" } })} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2">
                <option value="samples">Christmas freebies: one free sample per product bought</option>
                <option value="percent">% off</option>
              </select>
            </label>
            {(x.card.reward ?? "samples") === "percent" && <Num label="% off" value={x.card.percent} min={1} onChange={(percent) => set({ card: { ...x.card, percent } })} />}
            <Num label="Minimum order ($)" value={x.card.minSubtotal} onChange={(minSubtotal) => set({ card: { ...x.card, minSubtotal } })} />
          </div>
          <p className="mt-2 text-xs text-muted">The code works in the cart while Christmas mode runs (until the last day above), can be used by anyone who receives a card, once per WhatsApp number. Freebies: nothing comes off the prices; the order gets one free sample per product bought (the team picks them). % off: works on sale items too (each item's discount still stops at its minimum-margin price, Admin → Margins).</p>
          <a href="/card/?to=Rana&from=SuperYou&m=0&d=0" target="_blank" className="mt-3 inline-block text-sm font-semibold text-brand-600 underline">Preview a card ↗</a>
        </Card>

        <Card title="Christmas page (/christmas/)" sub="Countdown, the gift hunt, the advent calendar and gift ideas. Only live while Christmas mode is on.">
          <div className="grid gap-4 md:grid-cols-2">
            <Text label="Title" value={x.page.title} onChange={(title) => set({ page: { ...x.page, title } })} />
            <Text label="Gift ideas collection (slug)" value={x.page.collection} onChange={(collection) => set({ page: { ...x.page, collection } })} hint="Leave empty to show products already on sale." />
            <Area label="Intro" value={x.page.intro} onChange={(intro) => set({ page: { ...x.page, intro } })} className="md:col-span-2" />
          </div>
          <a href="/christmas/" target="_blank" className="mt-4 inline-block text-sm font-semibold text-brand-600 underline">Open the Christmas page ↗</a>
        </Card>
      </div>
    </div>
  );
}

type ContestDay = { day: string; winner: { name: string; phone: string; bells: number; pick?: { href: string; alt: string; at: string; contact?: string } } | null; top: { name: string; phone: string; bells: number }[] };

/** The bell contest's days: winner (with WhatsApp number, admin only), their prize pick, and the day's top 10. */
function ContestWinners() {
  const [d, setD] = useState<{ on: boolean; today: string; carol: string; days: ContestDay[] } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { fetch("/api/admin/xmas/contest/", { cache: "no-store" }).then((r) => r.json()).then(setD).catch(() => setD(null)); }, []);
  if (!d) return null;
  return (
    <div className="mt-4 rounded-xl border border-line p-3 text-sm">
      <p className="font-semibold">Bell contest {d.on ? "· running" : "· off"} · today's carol: {d.carol}</p>
      {!d.days.length ? <p className="mt-1 text-muted">No scores yet.</p> : (
        <table className="mt-2 w-full text-left text-xs">
          <thead><tr className="text-muted"><th className="py-1">Day</th><th>Winner</th><th>WhatsApp</th><th>Bells</th><th>Prize picked</th></tr></thead>
          <tbody>
            {d.days.map((r) => (
              <Fragment key={r.day}>
                <tr className="cursor-pointer border-t border-line" onClick={() => setOpen(open === r.day ? null : r.day)}>
                  <td className="py-1.5">{r.day}{r.day === d.today ? " (today, live)" : ""}</td>
                  <td>{r.winner?.name ?? (r.day === d.today ? "—" : "no eligible player")}</td>
                  <td>{r.winner ? (r.winner.phone.startsWith("mail:") ? <span><a href={`mailto:${r.winner.phone.slice(5)}`} className="underline">{r.winner.phone.slice(5)}</a>{r.winner.pick?.contact ? <> · <a href={`https://wa.me/${r.winner.pick.contact}`} target="_blank" rel="noreferrer" className="underline">+{r.winner.pick.contact}</a></> : null}</span> : <a href={`https://wa.me/${r.winner.phone}`} target="_blank" rel="noreferrer" className="underline">+{r.winner.phone}</a>) : ""}</td>
                  <td>{r.winner?.bells ?? ""}</td>
                  <td>{r.winner?.pick ? <a href={r.winner.pick.href} target="_blank" rel="noreferrer" className="underline">{r.winner.pick.alt}</a> : r.winner ? "not yet" : ""}</td>
                </tr>
                {open === r.day && (
                  <tr><td colSpan={5} className="pb-2 text-muted">Top 10: {r.top.map((x, i) => `${i + 1}. ${x.name} (${x.bells}, ${x.phone.startsWith("mail:") ? x.phone.slice(5) : `+${x.phone}`})`).join(" · ")}</td></tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
