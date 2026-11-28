import { MetaPolicyEditor } from "@/components/admin/MetaPolicyEditor";
import { getMetaPolicy, metaExcluded } from "@/lib/meta-policy";
import { DEFAULT_POLICY, POLICY_RULES } from "@/lib/meta-policy-rules";

export const dynamic = "force-dynamic";

export default async function MetaCatalogPage() {
  const policy = await getMetaPolicy();
  // Everything each rule would catch (rules all on, no hand-made exceptions), so a switched-off rule still shows what it covers.
  const [now, all] = await Promise.all([metaExcluded(policy), metaExcluded({ ...DEFAULT_POLICY, block: policy.block })]);
  const rules = POLICY_RULES.map(({ key, label, why, borderline }) => ({ key, label, why, borderline: !!borderline }));
  return <MetaPolicyEditor initial={policy} rules={rules} rows={now.rows} covered={all.rows} sent={now.sent} />;
}
