import "server-only";

import ExcelJS from "exceljs";
import type { SavedPlan } from "@/lib/plans";
import { planLink } from "@/lib/plans";

// Tracking workbook for a saved routine: the plan, a log to fill in (sets and weights, or morning and evening
// steps ticked off), and a progress sheet. Opens in Excel, Numbers and Google Sheets, on a phone or computer.

const INK = "FF2E2229", ROSE = "FFA94468", SOFT = "FFFCF1F4", LINE = "FFEEE5EA", GREEN = "FFD9F2E4";
const WEEKS = 8;
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function head(ws: ExcelJS.Worksheet, row: number, values: string[]) {
  const r = ws.getRow(row);
  values.forEach((v, i) => {
    const c = r.getCell(i + 1);
    c.value = v;
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: INK } };
    c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });
  r.height = 30;
}
function title(ws: ExcelJS.Worksheet, text: string, sub?: string) {
  ws.getCell("A1").value = text;
  ws.getCell("A1").font = { bold: true, size: 16, color: { argb: INK } };
  if (sub) { ws.getCell("A2").value = sub; ws.getCell("A2").font = { italic: true, color: { argb: "FF6B5E66" } }; }
}
function inputs(ws: ExcelJS.Worksheet, from: number, to: number, cols: number[], tick = false) {
  for (let r = from; r <= to; r++) for (const c of cols) {
    const cell = ws.getRow(r).getCell(c);
    cell.border = { top: { style: "thin", color: { argb: LINE } }, bottom: { style: "thin", color: { argb: LINE } }, left: { style: "thin", color: { argb: LINE } }, right: { style: "thin", color: { argb: LINE } } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    if (tick) cell.dataValidation = { type: "list", allowBlank: true, formulae: ['"✓,✗"'], showErrorMessage: false };
  }
}
function greenTicks(ws: ExcelJS.Worksheet, ref: string) {
  ws.addConditionalFormatting({ ref, rules: [{ type: "containsText", operator: "containsText", text: "✓", priority: 1, style: { fill: { type: "pattern", pattern: "solid", bgColor: { argb: GREEN } } } }] });
}
const colName = (n: number) => { let s = ""; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };

export async function planWorkbook(p: SavedPlan): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "SuperYou";
  wb.created = new Date();

  // 1. The plan itself.
  const plan = wb.addWorksheet("My plan", { views: [{ showGridLines: false }] });
  title(plan, p.title, `Saved ${new Date(p.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} · superyoulb.com`);
  plan.getCell("A3").value = { text: "Open it online (with the animations)", hyperlink: planLink(p.id) };
  plan.getCell("A3").font = { color: { argb: ROSE }, underline: true };
  if (p.intro) { plan.getCell("A4").value = p.intro; plan.getCell("A4").alignment = { wrapText: true }; plan.mergeCells("A4:E4"); plan.getRow(4).height = 48; }
  head(plan, 6, ["Section", "What", "How / amount", "When", "Product"]);
  let r = 7;
  for (const s of p.sections) for (const it of s.items) {
    plan.getRow(r).values = [`${s.title}${s.tag ? ` (${s.tag})` : ""}`, `${it.name}${it.optional ? " (optional)" : ""}`, it.detail ?? "", it.when ?? "", it.product ? `${it.product.brand} ${it.product.name}` : ""];
    plan.getRow(r).alignment = { wrapText: true, vertical: "top" };
    if (r % 2 === 0) plan.getRow(r).fill = { type: "pattern", pattern: "solid", fgColor: { argb: SOFT } };
    r++;
  }
  plan.columns = [{ width: 22 }, { width: 34 }, { width: 46 }, { width: 22 }, { width: 40 }];
  plan.getRow(r + 1).getCell(1).value = p.kind === "workout" ? "General guidance for healthy adults, not medical advice. Check with your doctor before starting a new training programme or supplement." : "Beauty guidance, not a medical diagnosis. Patch-test new products and introduce one active at a time.";
  plan.getRow(r + 1).getCell(1).font = { italic: true, size: 9, color: { argb: "FF6B5E66" } };

  if (p.kind === "workout") {
    const days = p.sections.filter((s) => !/supplement/i.test(s.title));
    const supps = p.sections.find((s) => /supplement/i.test(s.title))?.items ?? [];

    // 2. Workout log: every training day for 8 weeks, a row per exercise, sets as "kg × reps".
    const log = wb.addWorksheet("Workout log", { views: [{ state: "frozen", ySplit: 3 }] });
    title(log, "Workout log", "Write each set as weight × reps, e.g. 40 × 10. When every set feels easy, add a little weight next week.");
    head(log, 3, ["Week", "Day", "Date", "Exercise", "Target", "Set 1", "Set 2", "Set 3", "Set 4", "Done", "Notes"]);
    let lr = 4;
    for (let w = 1; w <= WEEKS; w++) {
      for (const d of days) {
        for (const [i, it] of d.items.entries()) {
          log.getRow(lr).values = [i === 0 ? `Week ${w}` : "", i === 0 ? `${d.tag ?? ""} ${d.title}`.trim() : "", "", it.name, it.detail ?? ""];
          if (w % 2 === 0) for (let c = 1; c <= 5; c++) log.getRow(lr).getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: SOFT } };
          lr++;
        }
      }
    }
    inputs(log, 4, lr - 1, [3, 6, 7, 8, 9, 11]);
    inputs(log, 4, lr - 1, [10], true);
    greenTicks(log, `J4:J${lr - 1}`);
    log.columns = [{ width: 9 }, { width: 20 }, { width: 11 }, { width: 32 }, { width: 16 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 7 }, { width: 28 }];

    // 3. Supplements: tick each day.
    if (supps.length) {
      const sp = wb.addWorksheet("Supplements", { views: [{ state: "frozen", ySplit: 3, xSplit: 2 }] });
      title(sp, "Supplement checklist", "Tick ✓ each day you take it.");
      head(sp, 3, ["Supplement", "When", ...Array.from({ length: WEEKS }, (_, w) => DAYS.map((d) => `W${w + 1} ${d}`)).flat()]);
      supps.forEach((it, i) => { sp.getRow(4 + i).values = [it.name, it.when ?? ""]; });
      const last = 3 + supps.length, lastCol = 2 + WEEKS * 7;
      inputs(sp, 4, last, Array.from({ length: WEEKS * 7 }, (_, i) => i + 3), true);
      greenTicks(sp, `C4:${colName(lastCol)}${last}`);
      sp.columns = [{ width: 30 }, { width: 22 }, ...Array.from({ length: WEEKS * 7 }, () => ({ width: 7 }))];
    }

    // 4. Body progress.
    const bp = wb.addWorksheet("Progress", { views: [{ state: "frozen", ySplit: 3 }] });
    title(bp, "Progress", "Measure once a week, same day and time (morning, before breakfast).");
    head(bp, 3, ["Week", "Date", "Weight (kg)", "Change (kg)", "Waist (cm)", "Chest (cm)", "Arm (cm)", "Thigh (cm)", "Energy (1–5)", "Sleep (h)", "Notes"]);
    for (let w = 0; w <= 12; w++) {
      const row = 4 + w;
      bp.getRow(row).values = [w === 0 ? "Start" : `Week ${w}`];
      bp.getRow(row).getCell(4).value = w === 0 ? "" : { formula: `IF(C${row}="","",C${row}-$C$4)` };
    }
    inputs(bp, 4, 16, [2, 3, 5, 6, 7, 8, 9, 10, 11]);
    bp.columns = [{ width: 9 }, { width: 11 }, { width: 12 }, { width: 12 }, { width: 11 }, { width: 11 }, { width: 10 }, { width: 11 }, { width: 12 }, { width: 10 }, { width: 30 }];
  } else {
    const am = p.sections.find((s) => /morning|am\b/i.test(s.title))?.items ?? [];
    const pm = p.sections.find((s) => /evening|night|pm\b/i.test(s.title))?.items ?? [];
    const steps = [...am.map((i) => `AM: ${i.name}`), ...pm.map((i) => `PM: ${i.name}`)];

    // 2. Daily routine: 8 weeks, tick each step morning and evening.
    const dr = wb.addWorksheet("Daily routine", { views: [{ state: "frozen", ySplit: 3, xSplit: 2 }] });
    title(dr, "Daily routine", "Tick ✓ each step you did. Consistency matters more than the number of products.");
    head(dr, 3, ["Day", "Date", ...steps, "Notes"]);
    for (let d = 0; d < WEEKS * 7; d++) {
      dr.getRow(4 + d).values = [`W${Math.floor(d / 7) + 1} ${DAYS[d % 7]}`];
      if (Math.floor(d / 7) % 2 === 1) dr.getRow(4 + d).getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: SOFT } };
    }
    const last = 3 + WEEKS * 7;
    inputs(dr, 4, last, [2, steps.length + 3]);
    inputs(dr, 4, last, steps.map((_, i) => i + 3), true);
    greenTicks(dr, `C4:${colName(steps.length + 2)}${last}`);
    dr.columns = [{ width: 10 }, { width: 11 }, ...steps.map(() => ({ width: 16 })), { width: 30 }];

    // 3. Skin progress every two weeks.
    const sp = wb.addWorksheet("Skin progress", { views: [{ state: "frozen", ySplit: 3 }] });
    title(sp, "Skin progress", "Every 2 weeks, in daylight, no make-up. Score 1 (low) to 5 (high). Take a photo in the same place each time.");
    head(sp, 3, ["Week", "Date", "Hydration (1–5)", "Oiliness (1–5)", "Breakouts (count)", "Redness (1–5)", "Dark spots (1–5)", "Photo taken", "Notes"]);
    [0, 2, 4, 6, 8, 10, 12].forEach((w, i) => { sp.getRow(4 + i).values = [w === 0 ? "Start" : `Week ${w}`]; });
    inputs(sp, 4, 10, [2, 3, 4, 5, 6, 7, 9]);
    inputs(sp, 4, 10, [8], true);
    sp.columns = [{ width: 9 }, { width: 11 }, { width: 14 }, { width: 14 }, { width: 15 }, { width: 13 }, { width: 15 }, { width: 12 }, { width: 34 }];

    // 4. Products: when opened, when to replace.
    const pr = wb.addWorksheet("Products", { views: [{ state: "frozen", ySplit: 3 }] });
    title(pr, "My products", "Most opened skincare keeps 6 to 12 months (see the open-jar symbol on the pack).");
    head(pr, 3, ["Step", "Product", "Opened on", "Use within (months)", "Replace by", "Finished on", "Buy again?"]);
    const prods = [...am, ...pm].filter((i, k, all) => all.findIndex((x) => x.name === i.name && x.product?.slug === i.product?.slug) === k);
    prods.forEach((it, i) => {
      const row = 4 + i;
      pr.getRow(row).values = [it.name, it.product ? `${it.product.brand} ${it.product.name}` : ""];
      pr.getRow(row).getCell(4).value = 12;
      pr.getRow(row).getCell(5).value = { formula: `IF(C${row}="","",EDATE(C${row},D${row}))` };
      pr.getRow(row).getCell(5).numFmt = "dd mmm yyyy";
      pr.getRow(row).getCell(3).numFmt = "dd mmm yyyy";
    });
    if (prods.length) { inputs(pr, 4, 3 + prods.length, [3, 4, 6]); inputs(pr, 4, 3 + prods.length, [7], true); }
    pr.columns = [{ width: 18 }, { width: 44 }, { width: 13 }, { width: 18 }, { width: 13 }, { width: 13 }, { width: 11 }];
  }
  // Printable: landscape, one page wide.
  for (const ws of wb.worksheets) ws.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 };
  return Buffer.from(await wb.xlsx.writeBuffer());
}
