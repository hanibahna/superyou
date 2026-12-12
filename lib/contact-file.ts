// Reads contact files for Admin → WhatsApp → Contacts → Import, in the browser.
// Accepts a CSV (from Excel or Google Contacts) or a vCard (.vcf, e.g. an iPhone / iCloud export).

export type ContactRow = { phone: string; name?: string; email?: string };

/** One CSV line into cells, keeping commas inside "quoted, values". Also handles ; and tab separators. */
function csvCells(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

export function parseCsv(text: string): ContactRow[] {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const first = lines[0];
  const sep = [",", ";", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const head = csvCells(first, sep).map((h) => h.toLowerCase());
  // Google Contacts CSV: "Phone 1 - Value"; Outlook: "Mobile Phone"; plain files: "phone".
  const pi = head.findIndex((h) => /phone|mobile|whatsapp|number|tel/.test(h) && !/type|label/.test(h));
  const ni = head.findIndex((h) => h === "name" || h === "full name" || /^name\b/.test(h));
  const fi = head.findIndex((h) => /first name|given name/.test(h));
  const li = head.findIndex((h) => /last name|family name/.test(h));
  const ei = head.findIndex((h) => /mail/.test(h) && !/type|label/.test(h));
  const hasHead = pi >= 0;
  return lines.slice(hasHead ? 1 : 0).map((l) => {
    const c = csvCells(l, sep);
    const raw = c[hasHead ? pi : 0] ?? "";
    const phone = raw.split(":::")[0].trim(); // Google joins several numbers with " ::: "
    const name = (ni >= 0 ? c[ni] : [fi >= 0 ? c[fi] : "", li >= 0 ? c[li] : ""].join(" ")).trim();
    return { phone, name: name || undefined, email: ei >= 0 ? c[ei] || undefined : undefined };
  }).filter((r) => r.phone);
}

const unescape = (s: string) => s.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();

/** vCard 2.1 / 3.0 / 4.0. One row per contact, using the mobile number when there are several. */
export function parseVcf(text: string): ContactRow[] {
  const unfolded = text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, ""); // folded lines continue with a space
  const cards = unfolded.split(/BEGIN:VCARD/i).slice(1);
  const rows: ContactRow[] = [];
  for (const card of cards) {
    let fn = "", n = "", email = "";
    const tels: { v: string; mobile: boolean }[] = [];
    for (const line of card.split("\n")) {
      const at = line.indexOf(":");
      if (at < 0) continue;
      const key = line.slice(0, at).toUpperCase();
      const val = line.slice(at + 1);
      const prop = key.split(";")[0].replace(/^ITEM\d+\./, "");
      if (prop === "FN") fn = unescape(val);
      else if (prop === "N" && !n) { const [last = "", first = ""] = val.split(";"); n = unescape(`${first} ${last}`); }
      else if (prop === "TEL") tels.push({ v: val.replace(/^tel:/i, "").trim(), mobile: /CELL|IPHONE|MOBILE/.test(key) });
      else if (prop === "EMAIL" && !email) email = val.trim();
    }
    const tel = (tels.find((t) => t.mobile) ?? tels[0])?.v;
    if (tel) rows.push({ phone: tel, name: fn || n || undefined, email: email || undefined });
  }
  return rows;
}

export function parseContactFile(name: string, text: string): ContactRow[] {
  return /\.vcf$/i.test(name) || /BEGIN:VCARD/i.test(text.slice(0, 200)) ? parseVcf(text) : parseCsv(text);
}
