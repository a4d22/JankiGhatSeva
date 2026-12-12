import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { addService } from "@/lib/server/booking-service";
import { jsonError, readJson } from "@/lib/server/http";
import { isServiceKind } from "@/lib/catalog";
import { parseServiceItem } from "@/lib/validation";

/**
 * POST /api/admin/bookings/[id]/services
 * Body: { kind: "SEATING" | "REFRESHMENT" | "TEMPORARY_STAY" | "FULL_STAY" | "TRANSPORT", headcount, days?, mode?, pickupPoint?, dropPoint?, preferredTime? }
 * Adds a service the family did not request at booking time, or one agreed after a call.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);

  const { id } = await params;
  const body = await readJson(req);
  if (!body || !isServiceKind(body.kind)) return jsonError("INVALID_BODY", 400);

  const parsed = parseServiceItem(body.kind, body);
  if (!parsed.ok) return jsonError(parsed.code, 400);

  const result = await addService(id, parsed.value);
  if (result.status === "not_found") return jsonError("NOT_FOUND", 404);
  if (result.status !== "ok") return jsonError("SERVICE_EXISTS", 409);
  return NextResponse.json({ booking: result.booking }, { status: 201 });
}
