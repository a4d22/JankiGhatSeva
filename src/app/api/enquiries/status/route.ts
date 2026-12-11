import { NextResponse } from "next/server";
import { getLogStore } from "@/lib/log";
import { jsonError, readJson } from "@/lib/server/http";
import type { EnquiryStatus } from "@/lib/catalog";

const ENQUIRY_ID_PATTERN = /^Q-[A-Z0-9]{6}$/;
const MAX_IDS = 30;

/**
 * POST /api/enquiries/status  { ids: ["Q-XXXXXX", ...] }
 * Returns only the status of each enquiry. No message or contact details are returned.
 */
export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body || !Array.isArray(body.ids) || body.ids.length > MAX_IDS) return jsonError("INVALID_BODY", 400);

  const ids = body.ids.filter((v): v is string => typeof v === "string" && ENQUIRY_ID_PATTERN.test(v));
  const store = getLogStore();
  const statuses: Record<string, EnquiryStatus | "UNKNOWN"> = {};

  for (const id of ids) {
    const events = await store.queryPk(`ENQ#${id}`);
    if (events.length === 0) {
      statuses[id] = "UNKNOWN";
      continue;
    }
    const latest = events.filter((e) => e.type === "ENQUIRY_STATUS").pop();
    statuses[id] = (latest?.data.status as EnquiryStatus | undefined) ?? "NEW";
  }

  return NextResponse.json({ statuses });
}
