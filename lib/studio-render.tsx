import "server-only";

import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { art } from "@/lib/xmas-art";
import { FORMATS, type Format, type Slide, type Theme } from "@/lib/studio";

// Draws one Post studio slide as a JPEG in the SuperYou design direction. Every size comes from the format and the
// amount of text, so the admin only types; nothing here is free-form styling.

const fontFile = (f: string) => readFile(join(process.cwd(), "public/fonts/studio", f));
let fonts: Promise<{ name: string; data: Buffer; weight: 500 | 600 | 700; style: "normal" }[]> | null = null;
const loadFonts = () => (fonts ??= Promise.all([
  fontFile("CrimsonText-SemiBold.ttf").then((data) => ({ name: "Crimson", data, weight: 600 as const, style: "normal" as const })),
  fontFile("Inter-Medium.otf").then((data) => ({ name: "Inter", data, weight: 500 as const, style: "normal" as const })),
  fontFile("Inter-SemiBold.otf").then((data) => ({ name: "Inter", data, weight: 600 as const, style: "normal" as const })),
  fontFile("Inter-Bold.otf").then((data) => ({ name: "Inter", data, weight: 700 as const, style: "normal" as const })),
]));
// Arabic: the drawing engine can't lay out right-to-left text, so each Arabic line block is set by Pango (through
// sharp: full Arabic shaping, bidi, word wrap) in Cairo, and placed in the slide as a picture. Drawn at 2x, shown at 1x.
const fontPath = (f: string) => join(process.cwd(), "public/fonts/studio", f);
let arReady: Promise<void> | null = null;
const registerArabic = () => (arReady ??= (async () => {
  // Latin glyphs (brand names, numbers) come from Cairo's Latin file: register it first so Pango falls back to it.
  for (const [file, font] of [["Cairo-latin-700.ttf", "Cairo Bold 10"], ["Cairo-latin-500.ttf", "Cairo Medium 10"]])
    await sharp({ text: { text: "a", font, fontfile: fontPath(file) } }).png().toBuffer();
})());
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function pangoColor(c: string): string {
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (!m) return `foreground="${c}"`;
  const [r, g, b, a = "1"] = m[1].split(",").map((x) => x.trim());
  const hex = `#${[r, g, b].map((x) => Number(x).toString(16).padStart(2, "0")).join("")}`;
  return `foreground="${hex}" fgalpha="${Math.round(Number(a) * 100)}%"`;
}
type ArImg = { src: string; w: number; h: number };
async function arabic(text: string, o: { size: number; bold?: boolean; color: string; width: number; align: "right" | "centre" | "left"; lh?: number; tight?: number }): Promise<ArImg | null> {
  if (!text.trim()) return null;
  await registerArabic();
  const markup = `<span ${pangoColor(o.color)} line_height="${o.lh ?? 1.15}">\u200F${esc(text.trim())}</span>`;
  const buf = await sharp({ text: { text: markup, font: `${o.bold ? "Cairo Bold" : "Cairo Medium"} ${o.size}`, fontfile: fontPath(o.bold ? "Cairo-arabic-700.ttf" : "Cairo-arabic-500.ttf"), width: o.width * 2, align: o.align, rgba: true, dpi: 144, wrap: "word" } }).png().toBuffer();
  const m = await sharp(buf).metadata();
  return { src: `data:image/png;base64,${buf.toString("base64")}`, w: Math.round((m.width ?? 0) / 2), h: Math.round((m.height ?? 0) / 2) };
}

let logo: Promise<string> | null = null;
const loadLogo = () => (logo ??= readFile(join(process.cwd(), "public/brand/superyou-logo-white.svg")).then((b) => `data:image/svg+xml;base64,${b.toString("base64")}`));

const PALETTE: Record<Theme, { bg: string; frame: string; accent: string; soft: string; text: string; sub: string; panel: string; cta: string; ctaText: string; glow: string }> = {
  christmas: { bg: "radial-gradient(120% 85% at 50% 0%, #2e6049 0%, #163c2e 48%, #0b2018 100%)", frame: "rgba(232,192,106,0.55)", accent: "#e8c06a", soft: "#f7dc95", text: "#fbf2df", sub: "rgba(251,242,223,0.82)", panel: "#fbf2df", cta: "linear-gradient(135deg,#f7dc95,#e8c06a 55%,#c99a3e)", ctaText: "#1b2a22", glow: "rgba(232,192,106,0.18)" },
  everyday: { bg: "radial-gradient(120% 85% at 50% 0%, #4a2a38 0%, #2a1a22 50%, #1d171a 100%)", frame: "rgba(217,122,155,0.55)", accent: "#e9a3bd", soft: "#f3c6d6", text: "#faf6f8", sub: "rgba(250,246,248,0.8)", panel: "#faf6f8", cta: "linear-gradient(135deg,#d97a9b,#c0587a 60%,#a8456a)", ctaText: "#ffffff", glow: "rgba(217,122,155,0.18)" },
};

/** Any picture (WebP, AVIF, big JPEG) → a PNG data URL the drawing engine can read, at most 1600 px. */
async function toPng(url: string): Promise<string> {
  const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`The picture couldn't be loaded (${r.status})`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > 20 * 1024 * 1024) throw new Error("The picture is too big");
  const png = await sharp(buf).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).png().toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}

/** One of the show's Christmas drawings as a picture, `px` tall. */
const drawing = (k: string, px: number) => {
  const svg = art(k).replace(/width="[\d.]+em"/, `width="${px}"`).replace(/height="1em"/, `height="${px}"`).replace(/style="[^"]*"/, "");
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
};

/** Largest size from `sizes` at which `text` fits `lines` lines of `width` px (Inter/Crimson average glyph ≈ 0.5em). */
function fit(text: string, width: number, maxH: number, sizes: number[], em = 0.5, lh = 1.12) {
  const words = text.trim().split(/\s+/);
  for (const s of sizes) {
    const perLine = Math.floor(width / (s * em));
    let lines = 1, cur = 0;
    for (const w of words) {
      if (w.length > perLine) { lines = 99; break; }
      if (cur && cur + 1 + w.length > perLine) { lines++; cur = w.length; } else cur += (cur ? 1 : 0) + w.length;
    }
    if (lines * s * lh <= maxH) return s;
  }
  return sizes[sizes.length - 1];
}

export async function renderSlide(o: { slide: Slide; format: Format; theme: Theme; n: number; of: number; lang?: "en" | "ar" }): Promise<Buffer> {
  const [W, H] = FORMATS[o.format];
  const p = PALETTE[o.theme];
  const s = o.slide;
  // "full": a finished design, posted exactly as it is (cropped to the format), with no frame, logo or text added.
  if (s.layout === "full" && s.image) {
    const r = await fetch(s.image, { cache: "no-store", signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`The picture couldn't be loaded (${r.status})`);
    return sharp(Buffer.from(await r.arrayBuffer())).rotate().resize(W, H, { fit: "cover" }).flatten({ background: "#ffffff" }).jpeg({ quality: 90 }).toBuffer();
  }
  const story = o.format === "story";
  const pad = 84;
  const inner = W - pad * 2;
  const top = story ? 210 : 130; // stories keep clear of the profile bar
  const bottom = story ? 260 : 120; // and of the reply bar
  const hasImg = !!s.image;
  const imgH = s.layout === "image" ? Math.round((H - top - bottom) * (story ? 0.58 : 0.6)) : hasImg ? Math.round((H - top - bottom) * 0.38) : 0;
  const textH = H - top - bottom - imgH - (s.cta ? 120 : 0) - (s.kicker ? 70 : 0) - 40;
  const items = s.layout === "steps" ? s.items.filter(Boolean) : [];
  const titleShare = s.layout === "cover" ? 0.62 : items.length ? 0.28 : 0.5;
  const titleSize = s.title ? fit(s.title, inner, textH * titleShare, s.layout === "cover" ? [132, 118, 104, 92, 82, 72, 64, 56] : [100, 90, 80, 72, 64, 56, 50, 44], 0.46) : 0;
  const bodySize = s.body ? fit(s.body, inner, textH * (items.length ? 0.2 : 0.5) - 20, [46, 42, 38, 35, 32, 30, 28, 26, 24], 0.52, 1.35) : 0;
  const itemSize = items.length ? fit(items.reduce((a, b) => (a.length > b.length ? a : b)), inner - 90, (textH * 0.62) / items.length / 1.25, [46, 42, 39, 36, 33, 30, 28, 26, 24], 0.52, 1.3) : 0;
  const [fontList, logoSrc, picture] = await Promise.all([loadFonts(), loadLogo(), hasImg ? toPng(s.image) : Promise.resolve("")]);
  // Arabic version: right-aligned (centred on the cover), text set as pictures; Arabic runs a little larger.
  const ar = o.lang === "ar";
  const cover = s.layout === "cover";
  const align = cover ? "centre" : "right";
  const A = ar ? {
    kicker: s.kicker ? await arabic(s.kicker, { size: 32, bold: true, color: p.accent, width: inner, align }) : null,
    title: s.title ? await arabic(s.title, { size: Math.round(titleSize * 0.82), bold: true, color: p.text, width: inner, align, lh: 1.05 }) : null,
    body: s.body ? await arabic(s.body, { size: Math.round(bodySize * 0.95), color: p.sub, width: inner, align, lh: 1.25 }) : null,
    items: await Promise.all(items.map((it) => arabic(it, { size: Math.round(itemSize * 0.95), bold: true, color: p.text, width: inner - 92, align: "right", lh: 1.2 }))),
    cta: s.cta ? await arabic(s.cta, { size: 32, bold: true, color: p.ctaText.startsWith("#") ? p.ctaText : "#ffffff", width: inner, align: "centre" }) : null,
  } : null;
  const pic = (x: ArImg | null, extra: Record<string, unknown> = {}) =>
    // eslint-disable-next-line @next/next/no-img-element
    x ? <img src={x.src} alt="" width={x.w} height={x.h} style={{ ...extra }} /> : null;
  const side = ar ? "flex-end" : "flex-start";

  const png = new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: p.bg, color: p.text, fontFamily: "Inter", position: "relative" }}>
        <div style={{ position: "absolute", left: -200, top: -260, width: 760, height: 760, borderRadius: 760, background: `radial-gradient(circle, ${p.glow}, transparent 70%)` }} />
        <div style={{ position: "absolute", left: 34, top: 34, right: 34, bottom: 34, border: `2px solid ${p.frame}`, borderRadius: 34 }} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoSrc} alt="" width={300} height={33} style={{ position: "absolute", left: (W - 300) / 2, top: story ? 120 : 74 }} />
        <div style={{ display: "flex", flexDirection: "column", position: "absolute", left: pad, right: pad, top: top, bottom: bottom, alignItems: s.layout === "cover" ? "center" : side, textAlign: s.layout === "cover" ? "center" : ar ? "right" : "left" }}>
          {hasImg && (
            <div style={{ display: "flex", width: inner, height: imgH, borderRadius: 28, overflow: "hidden", background: s.fit === "contain" ? p.panel : "transparent", border: `2px solid ${p.frame}`, marginBottom: 40, alignItems: "center", justifyContent: "center" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={picture} alt="" width={s.fit === "contain" ? inner - 80 : inner} height={s.fit === "contain" ? imgH - 80 : imgH} style={{ objectFit: s.fit }} />
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: hasImg ? "flex-start" : "center", alignItems: s.layout === "cover" ? "center" : side, paddingTop: hasImg ? 0 : 30, width: inner }}>
          {s.layout === "cover" && o.theme === "christmas" && !hasImg && (
            <div style={{ display: "flex", gap: 26, alignItems: "flex-end", marginBottom: 34 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={drawing("holly", 70)} alt="" width={70} height={70} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={drawing("bell", 104)} alt="" width={104} height={104} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={drawing("holly", 70)} alt="" width={70} height={70} style={{ transform: "scaleX(-1)" }} />
            </div>
          )}
          {A ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: cover ? "center" : "flex-end", width: inner }}>
              {A.kicker && <div style={{ display: "flex", marginBottom: 22 }}>{pic(A.kicker)}</div>}
              {A.title && <div style={{ display: "flex" }}>{pic(A.title)}</div>}
              {A.body && <div style={{ display: "flex", marginTop: 26 }}>{pic(A.body)}</div>}
              {A.items.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", marginTop: 40, gap: Math.round(itemSize * 0.6), width: inner }}>
                  {A.items.map((it, i) => (
                    <div key={i} style={{ display: "flex", flexDirection: "row-reverse", alignItems: "center", gap: 28 }}>
                      <div style={{ display: "flex", width: 64, height: 64, flexShrink: 0, borderRadius: 64, alignItems: "center", justifyContent: "center", background: p.cta, color: p.ctaText, fontSize: 30, fontWeight: 700 }}>{i + 1}</div>
                      <div style={{ display: "flex", flex: 1, justifyContent: "flex-end" }}>{pic(it)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
          <div style={{ display: "flex", flexDirection: "column", alignItems: cover ? "center" : "flex-start", textAlign: cover ? "center" : "left", width: inner }}>
          {s.kicker && <div style={{ display: "flex", fontSize: 26, fontWeight: 700, letterSpacing: 6, textTransform: "uppercase", color: p.accent, marginBottom: 26 }}>{s.kicker}</div>}
          {s.title && <div style={{ display: "flex", fontFamily: "Crimson", fontWeight: 600, fontSize: titleSize, lineHeight: 1.06, color: p.text }}>{s.title}</div>}
          {s.body && <div style={{ display: "flex", fontSize: bodySize, lineHeight: 1.35, fontWeight: 500, color: p.sub, marginTop: 28, maxWidth: inner }}>{s.body}</div>}
          {items.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", marginTop: 40, gap: Math.round(itemSize * 0.7), width: inner }}>
              {items.map((it, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 28 }}>
                  <div style={{ display: "flex", width: 64, height: 64, flexShrink: 0, borderRadius: 64, alignItems: "center", justifyContent: "center", background: p.cta, color: p.ctaText, fontSize: 30, fontWeight: 700 }}>{i + 1}</div>
                  <div style={{ display: "flex", fontSize: itemSize, lineHeight: 1.3, fontWeight: 600, color: p.text, flex: 1 }}>{it}</div>
                </div>
              ))}
            </div>
          )}
          </div>
          )}
          </div>
          {s.cta && (
            <div style={{ display: "flex", marginTop: 30, alignSelf: s.layout === "cover" ? "center" : side, padding: A?.cta ? "18px 48px" : "22px 48px", borderRadius: 999, background: p.cta, color: p.ctaText, fontSize: 34, fontWeight: 700 }}>{A?.cta ? pic(A.cta) : s.cta}</div>
          )}
        </div>
        <div style={{ position: "absolute", left: pad, right: pad, bottom: story ? 150 : 62, display: "flex", flexDirection: ar ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "center", fontSize: 22, fontWeight: 600, color: p.sub, letterSpacing: 2 }}>
          <span>superyoulb.com</span>
          {o.of > 1 ? (
            <div style={{ display: "flex", gap: 10 }}>
              {Array.from({ length: o.of }, (_, i) => <div key={i} style={{ width: i === o.n - 1 ? 30 : 10, height: 10, borderRadius: 10, background: i === o.n - 1 ? p.accent : p.frame }} />)}
            </div>
          ) : <span>{o.theme === "christmas" ? "Merry Christmas" : "Originals only"}</span>}
        </div>
      </div>
    ),
    { width: W, height: H, fonts: fontList },
  );
  const buf = Buffer.from(await png.arrayBuffer());
  return sharp(buf).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
}
