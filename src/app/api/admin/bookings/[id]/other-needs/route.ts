import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { updateOtherNeeds } from "@/lib/server/booking-service";
import { jsonError, readJson } from "@/lib/server/http";
import { isOtherNeedsStatus } from "@/lib/catalog";
import { MAX_SPECIAL_REQUESTS } from "@/lib/validation";

const MAX_UPDATE_LENGTH = 500;

/**
 * PATCH /api/admin/bookings/[id]/other-needs
 * Body (any of): requestText (the family's request, corrected or added to), status (OPEN | ARRANGED | NOT_POSSIBLE),
 * coordinatorUpdate (what the family is told; shown on their Track page).
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);

  const { id } = await params;
  const body = await readJson(req);
  if (!body) return jsonError("INVALID_BODY", 400);

  const input: { requestText?: string; status?: "OPEN" | "ARRANGED" | "NOT_POSSIBLE"; coordinatorUpdate?: string } = {};

  if (body.requestText !== undefined) {
    if (typeof body.requestText !== "string" || body.requestText.trim().length > MAX_SPECIAL_REQUESTS) {
      return jsonError("INVALID_BODY", 400);
    }
    input.requestText = body.requestText.trim();
  }
  if (body.status !== undefined) {
    if (!isOtherNeedsStatus(body.status)) return jsonError("INVALID_BODY", 400);
    input.status = body.status;
  }
  if (body.coordinatorUpdate !== undefined) {
    if (typeof body.coordinatorUpdate !== "string" || body.coordinatorUpdate.trim().length > MAX_UPDATE_LENGTH) {
      return jsonError("INVALID_BODY", 400);
    }
    input.coordinatorUpdate = body.coordinatorUpdate.trim();
  }
  if (Object.keys(input).length === 0) return jsonError("INVALID_BODY", 400);

  const result = await updateOtherNeeds(id, input);
  if (result.status === "not_found") return jsonError("NOT_FOUND", 404);
  if (result.status !== "ok") return jsonError("NO_CHANGE", 409);
  return NextResponse.json({ booking: result.booking });
}
