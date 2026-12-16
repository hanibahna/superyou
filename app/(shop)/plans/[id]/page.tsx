import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlanView } from "@/components/PlanView";
import { getPlan, planLabel } from "@/lib/plans";

// A saved routine (from email, WhatsApp or the "Open my saved routine" link). Private: not indexed.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const p = await getPlan((await params).id);
  return { title: p ? `${p.title} · ${planLabel(p)}` : "Routine", robots: { index: false, follow: false } };
}

export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getPlan(id);
  if (!p) notFound();
  const { createdAt, id: _id, ...plan } = p;
  void _id;
  return <PlanView plan={plan} id={id} created={createdAt} />;
}
