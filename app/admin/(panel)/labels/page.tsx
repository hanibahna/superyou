import { LabelsEditor } from "@/components/admin/LabelsEditor";
import { getIndex, getTaxonomy } from "@/lib/catalog";
import { getLabels } from "@/lib/site-store";
import { TAGS } from "@/lib/data/catalog";
import { shopImg } from "@/lib/img-server";

export default async function LabelsPage() {
  const [labels, idx, tax] = await Promise.all([getLabels(), getIndex(), getTaxonomy()]);
  const active = idx.all.filter((p) => p.status === "active");
  const brands = [...new Set(active.map((p) => p.brand))].sort((a, b) => a.localeCompare(b));
  const collections = [...new Set(active.flatMap((p) => p.collections ?? []))].sort();
  const sample = active.find((p) => p.image && p.compareAt && p.compareAt > p.price) ?? active.find((p) => p.image);
  return (
    <LabelsEditor
      initial={labels}
      brands={brands}
      categories={tax.categories.map((c) => ({ slug: c.slug, name: c.name }))}
      collections={collections}
      tags={[...TAGS]}
      // Compact rows for the live "applies to N products" count and the product search.
      products={active.map((p) => [p.sku, p.slug, p.brand, p.name, p.category, p.tags.join(","), (p.collections ?? []).join("|")] as [string, string, string, string, string, string, string])}
      sample={sample ? { image: shopImg(sample.image)!, name: sample.name, brand: sample.brand } : null}
    />
  );
}
