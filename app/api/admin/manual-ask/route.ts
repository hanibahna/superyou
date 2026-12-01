import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { currentAdmin } from "@/lib/admin-auth";
import { limited } from "@/lib/ratelimit";
import { anthropicKey } from "@/lib/extras";
import { manualMd } from "@/content/admin-manual";
import { parseManual } from "@/lib/manual";

export const maxDuration = 60;

// Admin → Manual → Ask AI: answers a question from the admin manual only (read-only, changes nothing).
const sections = parseManual(manualMd);
const manualText = sections.map((s) => `<section id="${s.id}" title="${s.title.replace(/"/g, "'")}">\n${s.text}\n</section>`).join("\n\n");

const system = `You answer questions from the SuperYou team about how to use their shop's admin panel (superyoulb.com/admin).
Use ONLY the admin manual below. If the manual does not cover the question, say so plainly in one sentence and suggest the closest section if there is one. Never invent pages, buttons or steps.
Answer in the language of the question (English, Arabic or French). Be short and practical: one line of answer, then numbered steps when there are steps. Name the admin page and tab exactly as the manual does. Use **bold** for button and page names. No headings.
Reply with ONLY JSON: {"answer": "<markdown text>", "sections": ["<id of each section you used, most relevant first, max 3>"]}

<manual>
${manualText}
</manual>`;

const body = z.object({ question: z.string().trim().min(2).max(500) });

export async function POST(req: NextRequest) {
  const me = await currentAdmin();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const tooMany = await limited(req, "manualask", 120);
  if (tooMany) return tooMany;
  const b = body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Type a question" }, { status: 400 });
  const key = await anthropicKey();
  if (!key) return NextResponse.json({ error: "AI isn't set up: add the Claude key in Admin → Sections & AI." }, { status: 503 });

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MANUAL_MODEL || "claude-sonnet-5-5",
      max_tokens: 1200,
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: b.data.question }],
    }),
    signal: AbortSignal.timeout(45_000),
  }).catch(() => null);
  if (!r?.ok) return NextResponse.json({ error: "The AI didn't answer. Try again in a moment." }, { status: 502 });
  const j = (await r.json().catch(() => ({}))) as { content?: { type: string; text?: string }[] };
  const text = (j.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
  let answer = text.trim();
  let ids: string[] = [];
  try {
    const p = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as { answer?: unknown; sections?: unknown };
    if (typeof p.answer === "string") answer = p.answer.trim();
    if (Array.isArray(p.sections)) ids = p.sections.map(String);
  } catch { /* plain text answer */ }
  const known = new Map(sections.map((s) => [s.id, s.title]));
  const refs = ids.filter((id) => known.has(id)).slice(0, 3).map((id) => ({ id, title: known.get(id)! }));
  return NextResponse.json({ answer: answer.slice(0, 4000), sections: refs });
}
