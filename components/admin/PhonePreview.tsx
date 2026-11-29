"use client";

// The shop inside a life-size iPhone Pro Max frame, for team review on a computer.
// It shows the live mobile website (same shop, prices and checkout as the app); the native app's own screens only run on a phone.
import { useEffect, useRef, useState } from "react";

const W = 440, H = 956, BAR = 54, HOME = 30, BEZEL = 14; // Pro Max screen in points
const PAGES: { label: string; path: string }[] = [
  { label: "Home", path: "/" },
  { label: "Shop", path: "/shop/" },
  { label: "Offers", path: "/shop/?sale=1" },
  { label: "SuperScan", path: "/skin-scan/" },
  { label: "Bag", path: "/cart/" },
  { label: "Checkout", path: "/checkout/" },
  { label: "Rewards", path: "/rewards/" },
  { label: "Account", path: "/account/" },
  { label: "Arabic", path: "/ar/" },
  { label: "French", path: "/fr/" },
];

export function PhonePreview() {
  const [path, setPath] = useState("/");
  const [n, setN] = useState(0);
  const [scale, setScale] = useState(1);
  const [time, setTime] = useState("9:41");
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fit = () => {
      const room = window.innerHeight - (wrap.current?.getBoundingClientRect().top ?? 0) - 24;
      setScale(Math.max(0.45, Math.min(1, room / (H + BEZEL * 2))));
    };
    fit();
    window.addEventListener("resize", fit);
    const tick = () => setTime(new Date().toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" }));
    tick();
    const id = setInterval(tick, 30000);
    return () => { window.removeEventListener("resize", fit); clearInterval(id); };
  }, []);
  const go = (p: string) => { setPath(p); setN((x) => x + 1); };
  const fw = W + BEZEL * 2, fh = H + BEZEL * 2;
  return (
    <div className="flex flex-wrap items-start gap-8">
      <div ref={wrap} style={{ width: fw * scale, height: fh * scale }} className="shrink-0">
        <div style={{ width: fw, height: fh, transform: `scale(${scale})`, transformOrigin: "top left", borderRadius: 76, padding: BEZEL, background: "linear-gradient(145deg,#3a3a3d,#111113 40%,#2b2b2e)", boxShadow: "0 0 0 2px #55555a inset, 0 30px 60px rgba(0,0,0,.35)" }}>
          <div style={{ width: W, height: H, borderRadius: 62, overflow: "hidden", background: "#fff", position: "relative" }}>
            <div style={{ height: BAR, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 34px 0", fontWeight: 600, fontSize: 17, color: "#000", background: "#fff", fontFamily: "-apple-system, system-ui, sans-serif" }}>
              <span>{time}</span>
              <span style={{ display: "flex", alignItems: "center", gap: 6 }} aria-hidden>
                <svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" /><rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
                <svg width="17" height="12" viewBox="0 0 17 12"><path d="M8.5 2.2c2.3 0 4.4.9 6 2.4l1.1-1.2C13.7 1.6 11.2.5 8.5.5S3.3 1.6 1.4 3.4l1.1 1.2c1.600-1.500 3.700-2.400 6-2.400zm0 3.600c1.300 0 2.500.5 3.400 1.300l1.100-1.200C11.800 4.800 10.200 4.100 8.500 4.100S5.200 4.800 4 5.900l1.100 1.200c.9-.8 2.100-1.300 3.400-1.300zm0 3.500c-.7 0-1.300.3-1.700.7L8.500 11.900l1.700-1.900c-.4-.4-1-.7-1.700-.7z" /></svg>
                <svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="22" height="12" rx="3.5" fill="none" stroke="#000" strokeOpacity=".4" /><rect x="2" y="2" width="19" height="9" rx="2" /><rect x="24" y="4" width="2" height="5" rx="1" fillOpacity=".4" /></svg>
              </span>
            </div>
            <div aria-hidden style={{ position: "absolute", top: 13, left: "50%", transform: "translateX(-50%)", width: 124, height: 36, borderRadius: 20, background: "#000" }} />
            <iframe key={`${path}#${n}`} src={path} title="SuperYou on iPhone" style={{ width: W, height: H - BAR - HOME, border: 0, display: "block" }} />
            <div style={{ height: HOME, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}><span style={{ width: 144, height: 5, borderRadius: 3, background: "#000" }} /></div>
          </div>
        </div>
      </div>
      <div className="min-w-[220px] max-w-sm flex-1 space-y-4 text-sm">
        <div>
          <p className="font-semibold">Jump to a screen</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {PAGES.map((p) => (
              <button key={p.path} onClick={() => go(p.path)} className={`rounded-full border px-3 py-1.5 ${path === p.path ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>{p.label}</button>
            ))}
          </div>
        </div>
        <p className="text-muted">The phone is live: scroll, tap, add to bag and go through checkout inside it. Screen size: iPhone Pro Max, 440 × 956 points{scale < 1 ? `, shown at ${Math.round(scale * 100)}% to fit this window` : ""}.</p>
        <p className="text-muted">This is the mobile website, with the same shop, prices and checkout as the app. The native iPhone app has its own screens, which only run on a phone (see Test the app).</p>
        <p className="text-muted">Orders placed here are real orders.</p>
      </div>
    </div>
  );
}
