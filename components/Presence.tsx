"use client";

// Tells Admin → Visitors which page this shopper is on (and keeps them "online" while the tab is open).
// Anonymous: a random id on this device; no cookies. The name shows only if they gave it in the website chat.

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useShop } from "@/lib/store";

const VID = "sy:vid";
const SESSION = "sy:vis"; // per-tab: where this visit came from (sent on the first page only)

function vid() {
  try {
    let v = localStorage.getItem(VID);
    if (!v || !/^[a-z0-9]{12,40}$/.test(v)) {
      v = (crypto.randomUUID?.() ?? `${Math.random()}${Date.now()}`).replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 24).padEnd(16, "0");
      localStorage.setItem(VID, v);
    }
    return v;
  } catch { return ""; }
}

export function Presence() {
  const path = usePathname() ?? "/";
  const { count, subtotal } = useShop();
  const bag = useRef({ n: 0, v: 0 });
  bag.current = { n: count, v: subtotal };
  const last = useRef("");

  useEffect(() => {
    const id = vid();
    if (!id) return;
    const send = (extra: Record<string, unknown> = {}) => {
      let name: string | undefined, chat: string | undefined;
      try { const c = JSON.parse(localStorage.getItem("sy-wachat") || "null"); name = c?.name || undefined; chat = c?.sid || undefined; } catch { /* none */ }
      let first: Record<string, string> = {};
      try {
        if (!sessionStorage.getItem(SESSION)) {
          const q = new URLSearchParams(location.search);
          const ref = document.referrer && !document.referrer.startsWith(location.origin) ? document.referrer : "";
          first = { ...(ref ? { ref } : {}), ...(q.get("utm_source") ? { utm: q.get("utm_source")! } : {}) };
          sessionStorage.setItem(SESSION, "1");
        }
      } catch { /* private mode */ }
      const body = JSON.stringify({ vid: id, path: location.pathname, title: document.title, bag: bag.current, name, chat, lang: document.documentElement.lang || undefined, ...first, ...extra });
      try {
        if (extra.leave && navigator.sendBeacon) navigator.sendBeacon("/api/v/", new Blob([body], { type: "text/plain" }));
        else void fetch("/api/v/", { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(() => {});
      } catch { /* never break the shop */ }
    };
    // New page: wait a moment so the title is the new page's.
    if (last.current !== path) {
      last.current = path;
      const t = setTimeout(() => send(), 600);
      return () => clearTimeout(t);
    }
  }, [path]);

  // Heartbeat while the tab is visible; "left" when it's hidden or closed.
  useEffect(() => {
    const beat = () => {
      if (document.visibilityState !== "visible") return;
      const id = vid();
      if (!id) return;
      let name: string | undefined, chat: string | undefined;
      try { const c = JSON.parse(localStorage.getItem("sy-wachat") || "null"); name = c?.name || undefined; chat = c?.sid || undefined; } catch { /* none */ }
      void fetch("/api/v/", { method: "POST", body: JSON.stringify({ vid: id, path: location.pathname, title: document.title, bag: bag.current, name, chat }), keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(() => {});
    };
    const iv = setInterval(beat, 40_000);
    const vis = () => {
      const id = vid();
      if (!id) return;
      if (document.visibilityState === "hidden") { try { navigator.sendBeacon?.("/api/v/", new Blob([JSON.stringify({ vid: id, path: location.pathname, leave: true })], { type: "text/plain" })); } catch { /* none */ } }
      else beat();
    };
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("pagehide", vis);
    return () => { clearInterval(iv); document.removeEventListener("visibilitychange", vis); window.removeEventListener("pagehide", vis); };
  }, []);

  return null;
}
