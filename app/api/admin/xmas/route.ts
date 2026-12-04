import { docRoute } from "@/lib/admin-doc";
import { xmasSchema } from "@/lib/xmas";
import { saveXmas } from "@/lib/xmas-store";

export const POST = docRoute(xmasSchema, saveXmas);
