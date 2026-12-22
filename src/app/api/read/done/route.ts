import { postJson } from "@/server/http";
import { readDoneSchema } from "@/types/api";
import { markRead } from "@/server/services";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = postJson(readDoneSchema, markRead);
