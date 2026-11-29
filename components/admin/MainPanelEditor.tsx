"use client";

// Admin › Main panel: the big panel at the top of the home page. Keep several saved, choose which one is live,
// edit its words, button and products, or start from a ready-made idea.
import { useState } from "react";
import { TAGS, tagLabels } from "@/lib/data/catalog";
import { emptyTile, newId, type Landing, type Section } from "@/lib/site";
import { PANEL_IDEAS, type Panel } from "@/lib/main-panel";
import { Area, Card, Header, Num, ProductPicker, Select, Text, Toggle, useSaver } from "./fields";

type Facts = Parameters<(typeof PANEL_IDEAS)[number]["make"]>[0];
const isPanel = (s: Section): s is Panel => s.type === "bfhero";

export function MainPanelEditor({ initial, facts }: { initial: Landing; facts: Facts }) {
  const [l, setL] = useState<Landing>(initial);
  const saver = useSaver("/api/admin/landing/");
  const panels = l.sections.filter(isPanel);
  const live = panels.find((p) => p.enabled);
  const [open, setOpen] = useState<string | null>(live?.id ?? panels[0]?.id ?? null);
  const put = (sections: Section[]) => (saver.touch(), setL({ sections }));
  const patch = (id: string, p: Partial<Panel>) => put(l.sections.map((s) => (s.id === id && isPanel(s) ? { ...s, ...p } : s)));
  // One live panel at most: it is switched on and moved to the top; the others are kept, switched off.
  const makeLive = (id: string | null) => {
    const others = l.sections.filter((s) => s.id !== id).map((s) => (isPanel(s) ? { ...s, enabled: false } : s));
    const chosen = l.sections.find((s) => s.id === id);
    put(chosen && isPanel(chosen) ? [{ ...chosen, enabled: true }, ...others] : others);
  };
  const add = (key: string) => {
    const idea = PANEL_IDEAS.find((i) => i.key === key)!;
    const p: Panel = { id: newId(), type: "bfhero", enabled: false, cta2: "", href2: "", images: [emptyTile(), emptyTile(), emptyTile(), emptyTile()], ...idea.make(facts) };
    put([...l.sections, p]);
    setOpen(p.id);
  };
  const remove = (id: string) => put(l.sections.filter((s) => s.id !== id));
  const ended = (p: Panel) => !!p.endsAt && Date.parse(p.endsAt) < Date.now();

  return (
    <div>
      <Header title="Main panel" sub="The big panel at the top of the home page. Keep several saved and choose which one is live." saver={saver} onSave={() => saver.save(l)} extra={<a href="/" target="_blank" className="text-sm text-brand-600 hover:underline">Preview ↗</a>} />
      <div className="space-y-6">
        <Card title="Saved panels" sub="One panel is live at a time. The others stay saved, so a campaign can be switched back on later.">
          {panels.length === 0 && <p className="text-sm text-muted">No panel saved yet. Add one from the ideas below.</p>}
          <ul className="space-y-2">
            {panels.map((p) => (
              <li key={p.id} className={`rounded-lg border ${p.enabled ? "border-ink" : "border-line"} bg-white`}>
                <div className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                    <input type="radio" name="live-panel" checked={p.enabled} onChange={() => makeLive(p.id)} />
                    {p.enabled ? "Live" : "Make live"}
                  </label>
                  <button onClick={() => setOpen(open === p.id ? null : p.id)} className="min-w-0 flex-1 text-left text-sm">
                    <b>{p.title.replace(/\*/g, "") || "Untitled"}</b> <span className="text-muted">· {p.eyebrow || "no label"}</span>
                    {p.enabled && ended(p) && <span className="ml-2 text-sale">countdown ended: the home page skips it</span>}
                  </button>
                  <button onClick={() => setOpen(open === p.id ? null : p.id)} className="text-sm underline">{open === p.id ? "Close" : "Edit"}</button>
                  {!p.enabled && <button onClick={() => remove(p.id)} className="text-sm text-sale underline">Delete</button>}
                </div>
                {open === p.id && (
                  <div className="space-y-4 border-t border-line p-4">
                    <div className="grid gap-4 md:grid-cols-2">
                      <Text label="Small label" value={p.eyebrow} onChange={(eyebrow) => patch(p.id, { eyebrow })} />
                      <Text label="Headline" hint="Keep it under 5 words. Put *stars* around a word to show it in your rose colour." value={p.title} onChange={(title) => patch(p.id, { title })} />
                      <Area label="Text" hint="One or two short sentences. Only promise what is true today." value={p.text} onChange={(text) => patch(p.id, { text })} />
                      <Text label="Scrolling line under the panel (optional)" value={p.badge} onChange={(badge) => patch(p.id, { badge })} />
                      <Text label="Button" hint="One button. Say where it goes: Shop best sellers, Scan my skin." value={p.cta} onChange={(cta) => patch(p.id, { cta })} />
                      <Text label="Button link" value={p.href} onChange={(href) => patch(p.id, { href })} placeholder="/shop/" />
                      <Text type="datetime-local" label="Countdown ends (campaigns only)" hint="Leave empty on ordinary days. After this time the home page stops showing the panel." value={p.endsAt ? p.endsAt.slice(0, 16) : ""} onChange={(v) => patch(p.id, { endsAt: v ? new Date(v).toISOString() : "" })} />
                    </div>
                    <div className="rounded-lg border border-line p-3">
                      <Toggle label="Show products beside the words" hint="Real products with price and Add to bag, sliding by on their own." checked={!!p.slider?.enabled} onChange={(enabled) => patch(p.id, { slider: { source: { kind: "tag", value: "favorite" }, limit: 12, interval: 3.5, ...p.slider, enabled } })} />
                      {p.slider?.enabled && (
                        <div className="mt-3 grid gap-4 md:grid-cols-2">
                          <Select label="Which products" value={p.slider.source.kind} onChange={(kind) => patch(p.id, { slider: { ...p.slider!, source: { kind, value: kind === "tag" ? "favorite" : "" } } })} options={[["tag", "By badge (best sellers, new…)"], ["sale", "Biggest offers"], ["newest", "Newest arrivals"], ["category", "A category"], ["brand", "Brands"], ["collection", "A collection"], ["skus", "Hand-picked products"]]} />
                          {p.slider.source.kind === "tag" && <Select label="Badge" value={p.slider.source.value} onChange={(value) => patch(p.id, { slider: { ...p.slider!, source: { ...p.slider!.source, value } } })} options={TAGS.map((t) => [t, tagLabels[t]])} />}
                          {["collection", "brand", "category"].includes(p.slider.source.kind) && <Text label={p.slider.source.kind === "collection" ? "Collection address" : p.slider.source.kind === "brand" ? "Brands (comma separated)" : "Category (e.g. skincare)"} value={p.slider.source.value} onChange={(value) => patch(p.id, { slider: { ...p.slider!, source: { ...p.slider!.source, value } } })} />}
                          {p.slider.source.kind === "skus" && <ProductPicker label="Products (in this order)" by="slug" value={p.slider.source.value.split(",").filter(Boolean)} onChange={(v) => patch(p.id, { slider: { ...p.slider!, source: { ...p.slider!.source, value: v.join(",") } } })} />}
                          <Num label="How many products" value={p.slider.limit} onChange={(limit) => patch(p.id, { slider: { ...p.slider!, limit } })} />
                          <Num label="Seconds per slide" value={p.slider.interval} step={0.5} onChange={(interval) => patch(p.id, { slider: { ...p.slider!, interval } })} />
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-muted">Background video and the picture collage are edited in Homepage, in this same panel.</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm">
            <input type="radio" name="live-panel" checked={!live} onChange={() => makeLive(null)} />
            No main panel (the home page starts with the next section)
          </label>
        </Card>

        <Card title="Ideas for ordinary days" sub="Each one adds a saved panel you can edit, then make live. Change it every week or two so returning visitors see something new.">
          <ul className="grid gap-3 md:grid-cols-2">
            {PANEL_IDEAS.map((i) => {
              const x = i.make(facts);
              return (
                <li key={i.key} className="flex flex-col rounded-lg border border-line bg-white p-3 text-sm">
                  <p className="font-semibold">{i.name}</p>
                  <p className="mt-1 text-muted">{i.when}</p>
                  <p className="mt-2 rounded bg-[#f5f6f5] p-2"><b>{x.title.replace(/\*/g, "")}</b><br />{x.text}<br /><span className="text-muted">Button: {x.cta}</span></p>
                  <button onClick={() => add(i.key)} className="mt-3 self-start rounded-full border border-ink px-3 py-1.5 font-semibold">Add this panel</button>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card title="What works on a top panel" sub="Common practice on large beauty and pharmacy shops.">
          <ul className="list-disc space-y-1 ps-5 text-sm">
            <li>One message and one button. A second button splits attention.</li>
            <li>Say what is sold and why to trust the shop within a few words; show real products with prices beside it.</li>
            <li>Keep the panel short enough that the next row peeks above the fold, on phones and computers.</li>
            <li>Countdowns only for offers that really end. On ordinary days leave the countdown empty.</li>
            <li>Refresh it every week or two: new arrivals, a season, an offer, a tool.</li>
            <li>Every claim must be true on the day: delivery time, free delivery amount, prices.</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
