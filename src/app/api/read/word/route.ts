import { getQuery } from "@/server/http";
import { readLookupSchema } from "@/types/api";
import { lookupWord } from "@/server/services";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = getQuery(readLookupSchema, (p) => ({ w: p.get("w") ?? "" }), lookupWord);
