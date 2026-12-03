"use client";

// Admin → Marketing → Ad maker: draws Instagram / Facebook ads from a product with its live price,
// on a canvas (so the PNG downloads exactly as previewed). Feed 4:5 (1080×1350) or Story 9:16 (1080×1920).

import { useEffect, useRef, useState } from "react";

type P = { slug: string; brand: string; name: string; variant: string; category: string; price: number; was: number | null; image: string };
type Layout = "clean" | "bold" | "routine";
type Format = "feed" | "story";

const INK = "#141414", ROSE = "#9b2c50", PINK = "#f7c6d6", BLUSH = "#f6f1f3", MUTED = "#6b5a62";
const SIZE: Record<Format, [number, number]> = { feed: [1080, 1350], story: [1080, 1920] };
const money = (n: number) => `$${n.toFixed(2)}`;
const FONT = "Inter, -apple-system, 'Helvetica Neue', Arial, sans-serif";

/** A default headline that sells the shop, never a medical claim. */
function headlineFor(p?: P) {
  const n = `${p?.name ?? ""} ${p?.category ?? ""}`.toLowerCase();
  if (/spf|sun|anthelios|soleil|uv/.test(n)) return "SPF 50+, delivered.";
  if (/serum/.test(n)) return "Your serum, 100% original.";
  if (/shampoo|hair/.test(n)) return "Hair care, delivered.";
  if (/cleans|gel|wash/.test(n)) return "Start with a good cleanse.";
  if (/cream|balm|baume/.test(n)) return "The cream, delivered.";
  return "100% original, delivered.";
}

const imgCache = new Map<string, Promise<HTMLImageElement | null>>();
function loadImg(src: string) {
  if (!imgCache.has(src)) imgCache.set(src, new Promise((ok) => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => ok(im);
    im.onerror = () => ok(null);
    im.src = src;
  }));
  return imgCache.get(src)!;
}

function wrap(g: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number) {
  const words = text.split(/\s+/), lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (g.measureText(t).width <= maxW) cur = t;
    else { if (cur) lines.push(cur); cur = w; }
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && cur) lines.push(cur);
  if (lines.length === maxLines && words.join(" ") !== lines.join(" ")) {
    let last = lines[maxLines - 1];
    while (g.measureText(`${last}…`).width > maxW && last.length) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last}…`;
  }
  return lines;
}

function rounded(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

function pill(g: CanvasRenderingContext2D, x: number, y: number, text: string, bg: string, fg: string, size = 30) {
  g.font = `600 ${size}px ${FONT}`;
  const w = g.measureText(text).width + size * 1.6, h = size * 2;
  rounded(g, x, y, w, h, h / 2); g.fillStyle = bg; g.fill();
  g.fillStyle = fg; g.textBaseline = "middle"; g.fillText(text, x + size * 0.8, y + h / 2); g.textBaseline = "alphabetic";
  return w;
}

function contain(g: CanvasRenderingContext2D, im: HTMLImageElement | null, x: number, y: number, w: number, h: number) {
  if (!im) { g.fillStyle = "#e9e2e5"; g.fillRect(x, y, w, h); return; }
  const k = Math.min(w / im.naturalWidth, h / im.naturalHeight);
  const dw = im.naturalWidth * k, dh = im.naturalHeight * k;
  g.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function logo(g: CanvasRenderingContext2D, x: number, y: number, color: string) {
  g.fillStyle = color; g.font = `700 40px ${FONT}`;
  // Spaced capitals like the shop's wordmark.
  let cx = x;
  for (const ch of "SUPERYOU") { g.fillText(ch, cx, y); cx += g.measureText(ch).width + 7; }
}

async function draw(c: HTMLCanvasElement, layout: Layout, format: Format, items: P[], headline: string, showWas: boolean) {
  const [W, H] = SIZE[format];
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const p = items[0];
  const imgs = await Promise.all(items.map((x) => loadImg(x.image)));
  const story = format === "story";
  const pad = 88;
  const footer = "100% original · Pay on delivery · Free delivery from $100";

  if (layout === "bold" && p) {
    g.fillStyle = ROSE; g.fillRect(0, 0, W, H);
    logo(g, pad, pad + 30, "#fff");
    g.fillStyle = PINK; g.font = `700 30px ${FONT}`; g.textAlign = "right"; g.fillText("superyoulb.com", W - pad, pad + 26); g.textAlign = "left";
    g.fillStyle = "#fff"; g.font = `700 ${story ? 120 : 96}px ${FONT}`;
    const hl = wrap(g, headline, W - pad * 2, story ? 3 : 2);
    let y = pad + (story ? 260 : 190);
    hl.forEach((l) => { g.fillText(l, pad, y); y += story ? 124 : 100; });
    const d = story ? 760 : 480, cx = W / 2, cy = y + d / 2 + 20;
    g.beginPath(); g.arc(cx, cy, d / 2, 0, Math.PI * 2); g.fillStyle = "#fff"; g.fill();
    contain(g, imgs[0], cx - d * 0.34, cy - d * 0.34, d * 0.68, d * 0.68);
    let by = cy + d / 2 + 70;
    g.fillStyle = PINK; g.font = `600 30px ${FONT}`; g.fillText(p.brand.toUpperCase(), pad, by);
    g.fillStyle = "#fff"; g.font = `700 44px ${FONT}`;
    wrap(g, `${p.name}${p.variant ? ` · ${p.variant}` : ""}`, W - pad * 2 - 300, 2).forEach((l, i) => g.fillText(l, pad, by + 58 + i * 52));
    g.font = `800 72px ${FONT}`; g.textAlign = "right"; g.fillStyle = "#fff"; g.fillText(money(p.price), W - pad, by + 70);
    if (showWas && p.was) { g.font = `500 34px ${FONT}`; g.fillStyle = PINK; const t = money(p.was); g.fillText(t, W - pad, by + 120); const tw = g.measureText(t).width; g.fillRect(W - pad - tw, by + 108, tw, 3); }
    g.textAlign = "left";
    g.fillStyle = PINK; g.font = `600 28px ${FONT}`; g.fillText(footer, pad, H - pad + 20);
    return;
  }

  if (layout === "routine") {
    const three = items.slice(0, 3);
    g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
    logo(g, pad, pad + 30, INK);
    g.fillStyle = ROSE; g.font = `700 30px ${FONT}`; g.textAlign = "right"; g.fillText("superyoulb.com", W - pad, pad + 26); g.textAlign = "left";
    g.fillStyle = ROSE; g.font = `700 28px ${FONT}`; g.fillText("A 3-STEP ROUTINE", pad, pad + (story ? 230 : 170));
    g.fillStyle = INK; g.font = `700 ${story ? 108 : 92}px ${FONT}`;
    let y = pad + (story ? 350 : 270);
    wrap(g, headline, W - pad * 2, 2).forEach((l) => { g.fillText(l, pad, y); y += story ? 112 : 96; });
    const steps = ["Cleanse", "Treat", "Protect"];
    const colW = (W - pad * 2 - 40) / 3, boxH = story ? 760 : 560, top = y + 20;
    three.forEach((x, i) => {
      const bx = pad + i * (colW + 20);
      rounded(g, bx, top, colW, boxH, 28); g.fillStyle = BLUSH; g.fill();
      g.fillStyle = ROSE; g.font = `800 44px ${FONT}`; g.fillText(String(i + 1), bx + 26, top + 62);
      g.fillStyle = INK; g.font = `700 32px ${FONT}`; g.fillText(steps[i] ?? "", bx + 70, top + 60);
      const imgH = story ? 400 : 240;
      contain(g, imgs[i], bx + 20, top + 90, colW - 40, imgH);
      const ty = top + 90 + imgH + 40;
      g.fillStyle = MUTED; g.font = `600 22px ${FONT}`; g.fillText(x.brand.toUpperCase(), bx + 24, ty);
      g.fillStyle = INK; g.font = `600 26px ${FONT}`;
      // Two lines of name at most, so the price below never overlaps it.
      wrap(g, x.name, colW - 48, 2).forEach((l, j) => g.fillText(l, bx + 24, ty + 38 + j * 32));
      g.font = `800 36px ${FONT}`; g.fillText(money(x.price), bx + 24, top + boxH - 30);
    });
    const total = three.reduce((s, x) => s + x.price, 0);
    y = top + boxH + 90;
    g.fillStyle = INK; g.font = `800 56px ${FONT}`; g.fillText(`All ${three.length} for ${money(total)}`, pad, y);
    g.fillStyle = MUTED; g.font = `600 26px ${FONT}`; g.fillText(footer, pad, y + 56);
    return;
  }

  // Clean: product on a soft background, the price big.
  if (!p) return;
  g.fillStyle = BLUSH; g.fillRect(0, 0, W, H);
  logo(g, pad, pad + 30, INK);
  g.fillStyle = ROSE; g.font = `700 30px ${FONT}`; g.textAlign = "right"; g.fillText("superyoulb.com", W - pad, pad + 26); g.textAlign = "left";
  const card = story ? 900 : 560, top = pad + (story ? 150 : 110);
  rounded(g, pad, top, W - pad * 2, card, 40); g.fillStyle = "#fff"; g.fill();
  contain(g, imgs[0], pad + 60, top + 50, W - pad * 2 - 120, card - 100);
  let y = top + card + 80;
  g.fillStyle = ROSE; g.font = `700 30px ${FONT}`; g.fillText(p.brand.toUpperCase(), pad, y);
  g.fillStyle = INK; g.font = `700 ${story ? 64 : 56}px ${FONT}`;
  const lh = story ? 72 : 64;
  const names = wrap(g, `${p.name}${p.variant ? ` · ${p.variant}` : ""}`, W - pad * 2, 2);
  names.forEach((l, i) => g.fillText(l, pad, y + 70 + i * lh));
  // The price sits under the last line of the name, however many lines it took.
  y += 70 + (names.length - 1) * lh + (story ? 130 : 112);
  g.font = `800 ${story ? 110 : 96}px ${FONT}`; g.fillStyle = INK; g.fillText(money(p.price), pad, y);
  const pw = g.measureText(money(p.price)).width;
  if (showWas && p.was) { g.font = `500 44px ${FONT}`; g.fillStyle = MUTED; const t = money(p.was); g.fillText(t, pad + pw + 30, y - 8); g.fillRect(pad + pw + 30, y - 24, g.measureText(t).width, 4); }
  g.fillStyle = MUTED; g.font = `600 34px ${FONT}`; g.fillText(headline, pad, y + 70);
  let x = pad;
  const yy = H - pad - 60;
  x += pill(g, x, yy, "100% original", "#fff", INK) + 14;
  x += pill(g, x, yy, "Pay on delivery", INK, "#fff") + 14;
  pill(g, x, yy, "Free delivery $100+", "#fff", INK);
}

export function AdMaker() {
  const [list, setList] = useState<P[]>([]);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<P[]>([]);
  const [layout, setLayout] = useState<Layout>("clean");
  const [format, setFormat] = useState<Format>("feed");
  const [headline, setHeadline] = useState("");
  const [showWas, setShowWas] = useState(false);
  const [err, setErr] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      fetch(`/api/admin/ad-maker/${q ? `?q=${encodeURIComponent(q)}` : ""}`, { cache: "no-store" }).then((r) => r.json())
        .then((d) => { setList(d.products ?? []); if (!q && !picked.length && d.products?.[0]) { setPicked([d.products[0]]); setHeadline(headlineFor(d.products[0])); } })
        .catch(() => setErr("Couldn't load products"));
    }, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (canvas.current) void draw(canvas.current, layout, format, picked, headline, showWas); }, [layout, format, picked, headline, showWas]);

  const pick = (p: P) => {
    if (layout === "routine") setPicked((x) => (x.some((y) => y.slug === p.slug) ? x.filter((y) => y.slug !== p.slug) : [...x, p].slice(-3)));
    else { setPicked([p]); setHeadline(headlineFor(p)); }
  };
  const download = () => {
    const c = canvas.current; if (!c) return;
    try {
      c.toBlob((b) => {
        if (!b) return setErr("This product's photo can't be exported: pick another or upload it in Ads Manager");
        const a = document.createElement("a"); a.href = URL.createObjectURL(b);
        a.download = `superyou-ad-${layout}-${format}-${picked.map((x) => x.slug).join("+").slice(0, 60)}.png`; a.click();
      }, "image/png");
    } catch { setErr("This product's photo can't be exported: pick another or upload it in Ads Manager"); }
  };

  const ctrl = (on: boolean) => `rounded-full border px-3 py-1.5 text-sm font-semibold ${on ? "border-ink bg-ink text-white" : "border-line"}`;
  return (
    <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_420px]">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {([["clean", "Product"], ["bold", "Bold"], ["routine", "3-step routine"]] as const).map(([k, l]) => <button key={k} onClick={() => { setLayout(k); if (k !== "routine") setPicked((x) => x.slice(0, 1)); if (k === "routine") setHeadline("Cleanse, treat, protect."); }} className={ctrl(layout === k)}>{l}</button>)}
          <span className="w-3" />
          {([["feed", "Feed 4:5"], ["story", "Story / Reel 9:16"]] as const).map(([k, l]) => <button key={k} onClick={() => setFormat(k)} className={ctrl(format === k)}>{l}</button>)}
        </div>
        <label className="block text-sm font-semibold">Line on the ad
          <input value={headline} onChange={(e) => setHeadline(e.target.value)} maxLength={60} className="mt-1 w-full rounded-xl border border-line px-3 py-2 font-normal" />
        </label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showWas} onChange={(e) => setShowWas(e.target.checked)} /> Show the crossed-out regular price (only if the product is really on sale on the site)</label>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search any product… (empty = best sellers)" className="w-full rounded-xl border border-line px-3 py-2 text-sm" />
        {layout === "routine" && <p className="text-xs text-muted">Pick 3 products in order: cleanser, treatment, protection. Picked: {picked.length}/3</p>}
        <div className="grid max-h-[520px] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
          {list.map((p) => {
            const on = picked.some((x) => x.slug === p.slug);
            return (
              <button key={p.slug} onClick={() => pick(p)} className={`flex gap-2 rounded-xl border p-2 text-start text-xs ${on ? "border-ink bg-[#f6f1f3]" : "border-line hover:border-brand-500"}`}>
                <img src={p.image} alt="" className="h-14 w-14 shrink-0 rounded-lg bg-white object-contain" />
                <span><b className="block">{p.brand}</b>{p.name}<span className="mt-0.5 block font-bold">${p.price.toFixed(2)}</span></span>
              </button>
            );
          })}
        </div>
        {err && <p className="text-sm text-sale">{err}</p>}
      </div>
      <div className="lg:sticky lg:top-4 lg:self-start">
        <canvas ref={canvas} className="w-full rounded-xl shadow-md" />
        <button onClick={download} className="tap mt-3 w-full rounded-full bg-ink text-sm font-semibold text-white">Download PNG ({SIZE[format].join("×")})</button>
        <p className="mt-2 text-xs text-muted">The price is today&apos;s live shop price. Prices change: for always-current prices in ads, use catalog ads from the product feed in Ads Manager.</p>
        {picked[0] && <SendToMeta canvas={canvas} product={picked[0]} label={`${layout === "routine" ? "Routine" : picked[0].brand + " " + picked[0].name} (${format})`} />}
      </div>
    </div>
  );
}

type AdsStatus = { connected: boolean; missing: string[]; canConnect: boolean; account: { id: string; name: string; currency: string; active: boolean; hasPayment: boolean } | null; page: { name?: string; error?: string } | null; error?: string };

/** Sends the ad on the canvas to Meta Ads Manager as a PAUSED campaign (Facebook + Instagram, Lebanon). */
function SendToMeta({ canvas, product, label }: { canvas: React.RefObject<HTMLCanvasElement | null>; product: P; label: string }) {
  const [st, setSt] = useState<AdsStatus | null>(null);
  const [daily, setDaily] = useState(5);
  const [days, setDays] = useState(7);
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ link?: string; error?: string; hasPayment?: boolean } | null>(null);

  useEffect(() => { fetch("/api/admin/meta-ads/", { cache: "no-store" }).then((r) => r.json()).then(setSt).catch(() => setSt(null)); }, []);
  useEffect(() => {
    setTitle(`${product.brand} ${product.name}`.slice(0, 80));
    setText(`${product.brand} ${product.name}${product.variant ? ` (${product.variant})` : ""}: 100% original and sealed. Delivered across Lebanon, pay when it arrives. Free delivery over $100.`);
    setRes(null);
  }, [product.slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async () => {
    const c = canvas.current; if (!c) return;
    let png = "";
    try { png = c.toDataURL("image/png"); } catch { return setRes({ error: "This product's photo can't be exported: pick another product" }); }
    setBusy(true); setRes(null);
    const link = `https://www.superyoulb.com/products/${product.slug}/?utm_source=meta&utm_medium=paid&utm_campaign=${encodeURIComponent(product.slug)}`;
    const r = await fetch("/api/admin/meta-ads/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ png, link, name: label, headline: title, text, dailyUsd: daily, days }) })
      .then((x) => x.json()).catch(() => ({ error: "Network error" }));
    setBusy(false); setRes(r);
  };

  const box = "mt-5 rounded-xl border border-line p-4 text-sm";
  if (!st) return <div className={box}><b>Send to Ads Manager</b><p className="mt-1 text-xs text-muted">Checking the Meta connection…</p></div>;
  if (!st.connected) return (
    <div className={box}>
      <b>Send to Ads Manager</b>
      <p className="mt-1 text-xs text-muted">Meta ads aren&apos;t connected yet. Connect once with the superyoulb business portfolio and tick the SuperYou Page, the superyoulb ad account and @superyoulb.</p>
      {st.canConnect ? <a href="/api/admin/instagram/connect/?for=ads" className="tap mt-2 inline-flex rounded-full bg-ink px-4 text-white">Connect Meta ads</a> : <p className="mt-1 text-xs text-muted">The ads login configuration isn&apos;t set up in the Meta app yet.</p>}
    </div>
  );
  const num = "mt-1 w-full rounded-xl border border-line px-3 py-2 font-normal";
  return (
    <div className={box}>
      <b>Send to Ads Manager</b>
      <p className="mt-1 text-xs text-muted">{st.account ? `${st.account.name} (${st.account.currency})` : "No ad account"}{st.page?.name ? ` · Page: ${st.page.name}` : ""} · Facebook + Instagram, Lebanon, 18–65. Created <b>paused</b>: nothing spends until you switch it on in Ads Manager.</p>
      {st.account && !st.account.hasPayment && <p className="mt-1 text-xs text-sale">No payment method on the ad account yet: add one in Ads Manager before switching ads on.</p>}
      <label className="mt-3 block font-semibold">Headline<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} className={num} /></label>
      <label className="mt-2 block font-semibold">Text above the picture<textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={600} className={num} /></label>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label className="font-semibold">Daily budget ($)<input type="number" min={1} max={200} value={daily} onChange={(e) => setDaily(Number(e.target.value))} className={num} /></label>
        <label className="font-semibold">Days<input type="number" min={1} max={60} value={days} onChange={(e) => setDays(Number(e.target.value))} className={num} /></label>
      </div>
      <p className="mt-1 text-xs text-muted">Up to ${(daily * days).toFixed(0)} in total once switched on. No medical claims, no other shop names, &quot;match or cheaper&quot; never &quot;lowest&quot;.</p>
      <button disabled={busy} onClick={send} className="tap mt-3 w-full rounded-full bg-brand-500 font-semibold text-white disabled:opacity-60">{busy ? "Creating…" : "Create paused ad"}</button>
      {res?.error && <p className="mt-2 text-xs text-sale">{res.error}</p>}
      {res?.link && <p className="mt-2 text-xs">Created (paused). <a href={res.link} target="_blank" rel="noreferrer" className="font-semibold underline">Review and switch it on in Ads Manager</a></p>}
    </div>
  );
}
