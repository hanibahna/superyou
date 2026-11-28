import { z } from "zod";
import { docRoute } from "@/lib/admin-doc";
import { saveMetaPolicy } from "@/lib/meta-policy";
const list = z.array(z.string().max(200)).max(5000).default([]);
export const POST = docRoute(z.object({ off: z.array(z.string().max(40)).max(50).default([]), allow: list, block: list }), saveMetaPolicy);
