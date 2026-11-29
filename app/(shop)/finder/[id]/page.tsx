import { notFound } from "next/navigation";
import { finderById, finders } from "@/lib/finders";
import { FinderView } from "./FinderView";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const f = finderById(id);
  return f ? { title: f.title, description: f.intro, ...(await (await import("@/lib/seo")).canonical(`/finder/${id}/`)) } : {};
}

export default async function FinderPage({ params }: { params: Promise<{ id: string }> }) {
  const f = finderById((await params).id);
  if (!f) notFound();
  return <FinderView finder={f} others={finders.filter((x) => x.id !== f.id).map((x) => ({ id: x.id, title: x.title }))} />;
}
