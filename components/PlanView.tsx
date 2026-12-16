"use client";

import Link from "next/link";
import { PlanAnim } from "@/components/anim/HowToAnim";
import { PlanTools } from "@/components/PlanTools";
import { PLAN_KIND_LABEL, type Plan } from "@/lib/plan-types";
import { useT } from "@/lib/site-context";

/** A saved routine with its animations: what to do, how much, when, and with which product. */
export function PlanView({ plan, id, created }: { plan: Plan; id: string; created: string }) {
  const t = useT();
  return (
    <div className="container-x max-w-4xl pb-16 pt-6">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-600">{t(PLAN_KIND_LABEL[plan.kind])}</p>
      <h1 className="mt-1 font-display text-3xl font-bold">{plan.title}</h1>
      <p className="mt-1 text-sm text-muted">{t("Saved")} {new Date(created).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</p>
      {plan.intro && <p className="mt-3 max-w-2xl text-muted">{plan.intro}</p>}
      <PlanTools plan={() => plan} savedId={id} compact className="mt-6" />
      {plan.sections.map((s, i) => (
        <section key={i} className="mt-8">
          <h2 className="text-xl font-semibold">{s.tag && <span className="me-2 text-sm font-bold uppercase tracking-wider text-brand-500">{s.tag}</span>}{s.title}</h2>
          {s.note && <p className="mt-1 text-sm text-muted">{s.note}</p>}
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {s.items.map((it, k) => (
              <li key={k} className="flex items-center gap-3 rounded-xl border border-line bg-white p-2.5">
                <PlanAnim anim={it.anim} size={68} label={it.name} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold leading-snug">{it.name}{it.optional && <span className="ms-1 text-xs font-normal text-muted">({t("optional")})</span>}</p>
                  {it.when && <p className="text-xs font-medium text-brand-700">{it.when}</p>}
                  {it.detail && <p className="text-xs text-muted">{it.detail}</p>}
                  {it.product && <Link href={`/products/${it.product.slug}/`} className="mt-0.5 block truncate text-xs font-semibold underline underline-offset-2">{it.product.brand} {it.product.name}</Link>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {plan.source && <p className="mt-8 text-sm"><Link href={plan.source} className="font-semibold underline">{t("Change it or build a new one")}</Link></p>}
      <p className="mt-6 text-xs text-muted">{plan.kind === "workout" ? t("General guidance for healthy adults, not medical advice. Check with your doctor before starting a new training programme or supplement.") : t("Beauty guidance, not a medical diagnosis. Patch-test new products and introduce one active at a time.")}</p>
    </div>
  );
}
