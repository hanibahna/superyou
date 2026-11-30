// Admin manual: turns the manual's markdown (content/admin-manual.ts, exported from the
// "SuperYou Admin Manual" doc) into searchable sections of HTML. Our own trusted text only.

export type ManualSection = { id: string; title: string; html: string; text: string };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function inline(s: string): string {
  let t = esc(s.replace(/\\([$*_[\]()#|>`~-])/g, "$1"));
  t = t.replace(/`([^`]+)`/g, "<code>$1</code>");
  t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\)/g, (_m, label, url) => `<a href="${url}"${url.startsWith("http") ? ' target="_blank" rel="noreferrer"' : ""}>${label}</a>`);
  return t;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function blocksToHtml(lines: string[]): string {
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    // Picture (pandoc writes <img …/> over several lines).
    if (line.trim().startsWith("<img")) {
      let tag = line;
      while (!tag.includes("/>") && i + 1 < lines.length) tag += " " + lines[++i];
      i++;
      const src = /src="([^"]+)"/.exec(tag)?.[1] ?? "";
      const alt = /alt="([^"]*)"/.exec(tag)?.[1] ?? "";
      if (src.startsWith("/admin-manual/")) out.push(`<figure><img src="${esc(src)}" alt="${esc(alt)}" loading="lazy"/></figure>`);
      // pandoc repeats the alt text as a caption paragraph right after the picture
      while (i < lines.length && !lines[i].trim()) i++;
      if (i < lines.length && lines[i].trim() === alt.trim()) { out.push(`<p class="caption">${inline(alt)}</p>`); i++; }
      continue;
    }
    // Table
    if (line.trim().startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const cells = lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells);
        i++;
      }
      const [head, ...body] = rows;
      out.push(`<div class="tbl"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    // Lists (bullets, tasks, numbers), items may wrap onto indented lines
    const isItem = (l: string) => /^(\s*)([-*]|\d+\.)\s+/.test(l);
    if (isItem(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (i < lines.length && (isItem(lines[i]) || (lines[i].startsWith(" ") && lines[i].trim()) || (!lines[i].trim() && i + 1 < lines.length && isItem(lines[i + 1])))) {
        if (isItem(lines[i])) items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ""));
        else if (lines[i].trim()) items[items.length - 1] += " " + lines[i].trim();
        i++;
      }
      const li = items.map((t) => {
        const task = /^\[( |x)\]\s+/.exec(t);
        return task ? `<li class="task"><span class="box">${task[1] === "x" ? "✓" : ""}</span>${inline(t.slice(task[0].length))}</li>` : `<li>${inline(t)}</li>`;
      });
      out.push(ordered ? `<ol>${li.join("")}</ol>` : `<ul>${li.join("")}</ul>`);
      continue;
    }
    // Paragraph
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !isItem(lines[i]) && !lines[i].trim().startsWith("|") && !lines[i].trim().startsWith("<img") && !lines[i].startsWith("#")) para.push(lines[i++].trim());
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
    else i++;
  }
  return out.join("\n");
}

const plain = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();

export function parseManual(md: string): ManualSection[] {
  const lines = md.replace(/\r/g, "").split("\n");
  const sections: ManualSection[] = [];
  let cur: { title: string; lines: string[] } | null = null;
  const flush = () => {
    if (!cur) return;
    const html = blocksToHtml(cur.lines);
    sections.push({ id: slug(cur.title), title: cur.title, html, text: `${cur.title} ${plain(html)}` });
  };
  for (const l of lines) {
    const h2 = /^##\s+(.+)$/.exec(l);
    if (h2) { flush(); cur = { title: h2[1].trim(), lines: [] }; continue; }
    if (/^#\s/.test(l)) continue; // document title
    if (cur) cur.lines.push(l);
  }
  flush();
  return sections;
}
