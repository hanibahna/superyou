import { TranslationsAdmin } from "@/components/admin/TranslationsAdmin";
import { aiOn } from "@/lib/translate";

export default async function TranslationsPage() {
  return <TranslationsAdmin aiReady={await aiOn()} />;
}
