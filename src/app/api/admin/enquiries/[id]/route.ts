import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { setEnquiryStatus } from "@/lib/server/log-service";
import { jsonError, readJson } from "@/lib/server/http";
import { isEnquiryStatus } from "@/lib/catalog";

/** PATCH /api/admin/enquiries/[id]  { status: "NEW" | "REPLIED" | "CLOSED" } */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);

  const { id } = await params;
  const body = await readJson(req);
  if (!body || !isEnquiryStatus(body.status)) return jsonError("INVALID_BODY", 400);

  const ok = await setEnquiryStatus(id, body.status);
  if (!ok) return jsonError("NOT_FOUND", 404);
  return NextResponse.json({ ok: true, enquiryId: id, status: body.status });
}
