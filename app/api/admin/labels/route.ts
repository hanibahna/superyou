import { docRoute } from "@/lib/admin-doc";
import { labelsSchema } from "@/lib/labels";
import { saveLabels } from "@/lib/site-store";

export const POST = docRoute(labelsSchema, saveLabels);
