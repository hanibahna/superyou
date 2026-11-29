"use client";

// Arabic and French pages: a safety net for text that is still in English after the page is built
// (words typed in the admin, product descriptions, new features). It finds that text on screen, asks the
// server for the saved translation and swaps it in. Brand and product names, prices and codes are left alone.
//
// Whole sentences are translated together, so the target language can use its own word order: a sentence
// that the page builds from several pieces ("Earn", a number, "points on this order", a bold word) is sent
// as one text, with numbers as {0} and emphasised words as <1>…</1>.
import { useEffect } from "react";

const SKIP = "script,style,noscript,svg,code,pre,textarea,[data-notr],.notranslate,.pname,.pbrand,.pdp-title,.font-mono,[contenteditable],.sy-accent,.ltr-keep";
const INLINE = new Set(["B", "STRONG", "EM", "I", "U", "SPAN", "SMALL", "MARK", "A"]);
const EN = /\b(the|and|your|you|with|for|from|our|add|shop|free|all|new|off|order|orders|how|what|more|view|see|get|this|that|are|is|of|in|on|by|to|not|only|every|when|days?|use|skin|hair|products?|delivery|price|save|best|now|join|earn|points)\b/i;
const FR = /[éèêàçùôîœ]|\b(le|la|les|des|et|pour|avec|votre|vos|nos|du|une|un|sur|dans|est|pas|plus|au|aux|en)\b/i;
const AR = /[؀-ۿ]/;
const DAY = 86_400_000;

type Slot = { nodes: Text[] }; // the text nodes between two inline elements
type Unit = { key: string; nums: string[]; lead: string; trail: string; apply: (translated: string) => boolean };

export function AutoTranslate({ lang }: { lang: "ar" | "fr" }) {
  useEffect(() => {
    if (location.pathname.startsWith("/admin")) return;
    const store = `sy:tr3:${lang}`;
    let cache: Record<string, string> = {};
    try {
      const saved = JSON.parse(localStorage.getItem(store) || "{}") as { at?: number; map?: Record<string, string> };
      if (saved.map && Date.now() - (saved.at ?? 0) < DAY) cache = saved.map; // refreshed daily so corrections arrive
    } catch {}
    let cacheAt = Date.now();
    const orig = new WeakMap<Text, string>(); // the English a node held
    const put = new WeakMap<Text, string>(); // what we wrote into it
    const asked = new Map<string, number>();
    const src = (n: Text) => { const v = n.nodeValue ?? ""; if (put.get(n) === v && orig.has(n)) return orig.get(n)!; orig.set(n, v); put.delete(n); return v; };
    const write = (n: Text, v: string) => { if (n.nodeValue !== v) n.nodeValue = v; put.set(n, v); };
    const wanted = (t: string) => {
      if (t.length < 2 || t.length > 1400 || !/[A-Za-z]{3}/.test(t)) return false;
      if (/^[\w.+-]+@[\w.-]+$|^https?:|^[@#]\S+$/.test(t)) return false;
      const words = t.split(/\s+/);
      if (words.filter((x) => x.startsWith("#")).length * 2 > words.length) return false; // hashtag captions
      if (lang === "ar") return !AR.test(t);
      return EN.test(t) && !FR.test(t);
    };
    // Numbers become {0}, {1}… so one translation serves every value. Whole numbers up to 10 stay as they are,
    // because Arabic and French change the noun with them (1 month, 2 months, 3 months).
    const numbered = (t: string, nums: string[]) => t.replace(/\d+(?:[.,:]\d+)*/g, (m) => (/^\d+$/.test(m) && +m <= 10 ? m : (nums.push(m), `{${nums.length - 1}}`)));
    const fill = (tpl: string, nums: string[]) => tpl.replace(/\{(\d+)\}/g, (_, i) => nums[+i] ?? "");
    const tokens = (s: string) => (s.match(/\{\d+\}|<\d+\/?>|<\/\d+>/g) ?? []).sort().join("");
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;

    // One text node on its own.
    const single = (n: Text): Unit | null => {
      const raw = src(n);
      const core = raw.replace(/\s+/g, " ").trim();
      if (!wanted(core)) return null;
      const nums: string[] = [];
      const key = numbered(core, nums);
      if (!/[A-Za-z]{3}/.test(key)) return null;
      const lead = /^\s/.test(raw) ? " " : "", trail = /\s$/.test(raw) ? " " : "";
      return { key, nums, lead, trail, apply: (tr) => (write(n, lead + fill(tr, nums) + trail), true) };
    };

    // A sentence made of several pieces inside one element: text, numbers the page inserts, and simple
    // emphasised words. Returns null when the element is not that simple (then its pieces go one by one).
    const sentence = (el: Element): Unit | null => {
      const slots: Slot[] = [{ nodes: [] }];
      const inl: { el: Element; nodes: Text[] | null }[] = [];
      for (const c of Array.from(el.childNodes)) {
        if (c.nodeType === 3) slots[slots.length - 1].nodes.push(c as Text);
        else if (c.nodeType === 8) continue;
        else if (c.nodeType === 1 && INLINE.has((c as Element).tagName)) {
          const e = c as Element;
          const kids = Array.from(e.childNodes).filter((k) => k.nodeType !== 8);
          const opaque = e.matches(SKIP) || e.getAttribute("dir") === "ltr";
          if (!opaque && !(kids.length >= 1 && kids.every((k) => k.nodeType === 3))) return null;
          inl.push({ el: e, nodes: opaque ? null : (kids as Text[]) });
          slots.push({ nodes: [] });
        } else return null;
      }
      const texts = slots.reduce((a, s) => a + s.nodes.filter((n) => (n.nodeValue ?? "").trim()).length, 0);
      if (texts + inl.length < 2) return null;
      const nums: string[] = [];
      let raw = "";
      slots.forEach((s, i) => {
        raw += numbered(s.nodes.map(src).join(""), nums);
        const x = inl[i];
        if (x) raw += x.nodes ? `<${i + 1}>${numbered(x.nodes.map(src).join(""), nums)}</${i + 1}>` : `<${i + 1}/>`;
      });
      const key = raw.replace(/\s+/g, " ").trim();
      const plain = fill(key.replace(/<\/?\d+\/?>/g, " "), nums).replace(/\s+/g, " ").trim();
      if (!wanted(plain)) return null;
      return {
        key, nums, lead: "", trail: "",
        apply: (tr) => {
          // The emphasised parts must come back in the same order as on the page; otherwise leave the English.
          const parts = tr.split(/(<\d+>[\s\S]*?<\/\d+>|<\d+\/>)/);
          const outSlots: string[] = [];
          const inner: (string | null)[] = [];
          let k = 0;
          for (const part of parts) {
            const m = /^<(\d+)>([\s\S]*)<\/\1>$/.exec(part) ?? /^<(\d+)\/>$/.exec(part);
            if (m) { if (+m[1] !== k + 1) return false; inner.push(m[2] ?? null); k++; }
            else outSlots[k] = (outSlots[k] ?? "") + part;
          }
          if (k !== inl.length) return false;
          for (let i = 0; i < slots.length; i++) if ((outSlots[i] ?? "").trim() && !slots[i].nodes.length) return false;
          slots.forEach((s, i) => s.nodes.forEach((n, j) => write(n, j === 0 ? fill(outSlots[i] ?? "", nums) : "")));
          inl.forEach((x, i) => { if (x.nodes && inner[i] != null) x.nodes.forEach((n, j) => write(n, j === 0 ? fill(inner[i]!, nums) : "")); });
          return true;
        },
      };
    };

    const collect = (): Unit[] => {
      const units: Unit[] = [];
      const seen = new Set<Element>();
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n: Node | null;
      while ((n = w.nextNode())) {
        const t = n as Text;
        const p = t.parentElement;
        if (!p || !(t.nodeValue ?? "").trim() || p.closest(SKIP)) continue;
        // The sentence is the parent, or the grandparent when this text sits inside an emphasised word.
        const host = INLINE.has(p.tagName) && p.parentElement && Array.from(p.childNodes).every((k) => k.nodeType !== 1) ? p.parentElement : p;
        if (seen.has(host)) continue;
        const s = sentence(host) ?? (host !== p ? sentence(p) : null);
        if (s) { seen.add(host); seen.add(p); units.push(s); continue; }
        const one = single(t);
        if (one) units.push(one);
      }
      document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input[placeholder],textarea[placeholder]").forEach((el) => {
        if (el.closest("[data-notr]")) return;
        const raw = el.dataset.tro && el.dataset.trp === el.placeholder ? el.dataset.tro : el.placeholder;
        if (!wanted(raw.trim())) return;
        const nums: string[] = [];
        units.push({ key: numbered(raw.trim(), nums), nums, lead: "", trail: "", apply: (tr) => { el.dataset.tro = raw; el.placeholder = fill(tr, nums); el.dataset.trp = el.placeholder; return true; } });
      });
      return units;
    };

    const paint = (units: Unit[]) => { for (const u of units) { const hit = cache[u.key]; if (hit && hit !== u.key) u.apply(hit); } };
    const run = async () => {
      if (busy) return;
      busy = true;
      try {
        const units = collect();
        paint(units);
        const need = [...new Set(units.filter((u) => !cache[u.key] && (asked.get(u.key) ?? 0) < 3).map((u) => u.key))];
        const list = need.slice(0, 80);
        if (list.length) {
          list.forEach((t) => asked.set(t, (asked.get(t) ?? 0) + 1));
          const r = await fetch("/api/i18n/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lang, texts: list }) }).catch(() => null);
          const data = r?.ok ? ((await r.json().catch(() => null)) as { map?: Record<string, string>; pending?: number } | null) : null;
          let got = 0;
          for (const [k, v] of Object.entries(data?.map ?? {})) if (tokens(k) === tokens(v)) { cache[k] = v; got++; } // numbers and emphasis must all survive
          if (got) {
            try {
              const keys = Object.keys(cache);
              if (keys.length > 5000) for (const k of keys.slice(0, 1000)) delete cache[k];
              localStorage.setItem(store, JSON.stringify({ at: cacheAt, map: cache }));
            } catch {}
            paint(collect());
          }
          // Texts being translated right now: look again shortly. More than 80 on screen: next batch.
          if ((data?.pending ?? 0) > 0 || need.length > list.length) schedule(need.length > list.length ? 600 : 7000);
        }
      } finally { busy = false; }
    };
    const schedule = (ms = 500) => { clearTimeout(timer); timer = setTimeout(run, ms); };
    schedule(300);
    const mo = new MutationObserver(() => schedule(600));
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => { mo.disconnect(); clearTimeout(timer); cacheAt = 0; };
  }, [lang]);
  return null;
}
