"use client";

// Arabic and French pages: a safety net for text that is still in English after the page is built
// (words typed in the admin, product descriptions, new features). It finds that text on screen, asks the
// server for the saved translation and swaps it in. Brand and product names, prices and codes are left alone.
import { useEffect } from "react";

const SKIP = "script,style,noscript,svg,code,pre,textarea,[data-notr],.notranslate,.pname,.pbrand,.pdp-title,.font-mono,[contenteditable],.sy-accent,.ltr-keep";
const EN = /\b(the|and|your|you|with|for|from|our|add|shop|free|all|new|off|order|orders|how|what|more|view|see|get|this|that|are|is|of|in|on|by|to|not|only|every|when|days?|use|skin|hair|products?|delivery|price|save|best|now)\b/i;
const FR = /[éèêàçùôîœ]|\b(le|la|les|des|et|pour|avec|votre|vos|nos|du|une|un|sur|dans|est|pas|plus|au|aux|en)\b/i;
const AR = /[؀-ۿ]/;

export function AutoTranslate({ lang }: { lang: "ar" | "fr" }) {
  useEffect(() => {
    if (location.pathname.startsWith("/admin")) return;
    const store = `sy:tr:${lang}`;
    let cache: Record<string, string> = {};
    try { cache = JSON.parse(localStorage.getItem(store) || "{}"); } catch {}
    const done = new WeakMap<Node, string>(); // node → the text we put there
    const asked = new Map<string, number>(); // template → times asked
    const wanted = (t: string) => {
      if (t.length < 2 || t.length > 1400 || !/[A-Za-z]{3}/.test(t)) return false;
      if (/^[\w.+-]+@[\w.-]+$|^https?:|^[@#]\S+$/.test(t)) return false;
      const words = t.split(/\s+/); if (words.filter((x) => x.startsWith("#")).length * 2 > words.length) return false; // hashtag captions
      if (lang === "ar") return !AR.test(t);
      return EN.test(t) && !FR.test(t);
    };
    // Numbers become placeholders so "Brand (491)" and "Brand (12)" share one translation.
    const split = (t: string) => { const nums: string[] = []; return { tpl: t.replace(/\d+(?:[.,:]\d+)*/g, (m) => (nums.push(m), `{${nums.length - 1}}`)), nums }; };
    const fill = (tpl: string, nums: string[]) => tpl.replace(/\{(\d+)\}/g, (_, i) => nums[+i] ?? "");
    type Job = { set: (v: string) => void; lead: string; trail: string; nums: string[]; tpl: string };
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;

    const collect = (): Job[] => {
      const jobs: Job[] = [];
      const push = (raw: string, set: (v: string) => void) => {
        const core = raw.replace(/\s+/g, " ").trim();
        if (!wanted(core)) return;
        const { tpl, nums } = split(core);
        if (!/[A-Za-z]{3}/.test(tpl)) return;
        jobs.push({ set, lead: /^\s/.test(raw) ? " " : "", trail: /\s$/.test(raw) ? " " : "", nums, tpl });
      };
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n: Node | null;
      while ((n = w.nextNode())) {
        const el = n.parentElement;
        const raw = n.nodeValue ?? "";
        if (!el || done.get(n) === raw || el.closest(SKIP)) continue;
        const node = n;
        push(raw, (v) => { node.nodeValue = v; done.set(node, v); });
      }
      document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input[placeholder],textarea[placeholder]").forEach((el) => {
        if (el.dataset.trp === el.placeholder || el.closest("[data-notr]")) return;
        push(el.placeholder, (v) => { el.placeholder = v.trim(); el.dataset.trp = el.placeholder; });
      });
      return jobs;
    };

    const run = async () => {
      if (busy) return;
      busy = true;
      try {
        const jobs = collect();
        const need = new Set<string>();
        for (const j of jobs) {
          const hit = cache[j.tpl];
          if (hit) { if (hit !== j.tpl) j.set(j.lead + fill(hit, j.nums) + j.trail); }
          else if ((asked.get(j.tpl) ?? 0) < 3) need.add(j.tpl);
        }
        const list = [...need].slice(0, 80);
        if (list.length) {
          list.forEach((t) => asked.set(t, (asked.get(t) ?? 0) + 1));
          const r = await fetch("/api/i18n/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lang, texts: list }) }).catch(() => null);
          const data = r?.ok ? ((await r.json().catch(() => null)) as { map?: Record<string, string>; pending?: number } | null) : null;
          const map = data?.map ?? {};
          let got = 0;
          for (const [k, v] of Object.entries(map)) {
            // A translation that lost a number placeholder is not used.
            if ((k.match(/\{\d+\}/g) ?? []).every((ph) => v.includes(ph))) { cache[k] = v; got++; }
          }
          if (got) {
            try { const keys = Object.keys(cache); if (keys.length > 5000) for (const k of keys.slice(0, 1000)) delete cache[k]; localStorage.setItem(store, JSON.stringify(cache)); } catch {}
            for (const j of collect()) { const hit = cache[j.tpl]; if (hit && hit !== j.tpl) j.set(j.lead + fill(hit, j.nums) + j.trail); }
          }
          // Texts being translated right now: look again shortly. More than 80 on screen: next batch.
          if ((data?.pending ?? 0) > 0 || need.size > list.length) schedule(need.size > list.length ? 600 : 7000);
        }
      } finally { busy = false; }
    };
    const schedule = (ms = 500) => { clearTimeout(timer); timer = setTimeout(run, ms); };
    schedule(300);
    const mo = new MutationObserver(() => schedule(600));
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => { mo.disconnect(); clearTimeout(timer); };
  }, [lang]);
  return null;
}
