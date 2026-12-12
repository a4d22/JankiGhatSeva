import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { decideService, removeService, replaceService } from "@/lib/server/booking-service";
import { jsonError, readJson } from "@/lib/server/http";
import { getBookingStore } from "@/lib/db";
import { serviceKindFromPath } from "@/lib/catalog";
import { parseServiceItem } from "@/lib/validation";

type Params = { params: Promise<{ id: string; kind: string }> };

/** POST  /api/admin/bookings/[id]/services/[kind]  { status: "CONFIRMED" | "DECLINED" }  — confirm or decline */
export async function POST(req: Request, { params }: Params) {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);

  const { id, kind } = await params;
  const serviceKind = serviceKindFromPath(kind);
  if (!serviceKind) return jsonError("INVALID_BODY", 400);

  const body = await readJson(req);
  if (!body || (body.status !== "CONFIRMED" && body.status !== "DECLINED")) return jsonError("INVALID_BODY", 400);

  const result = await decideService(id, serviceKind, body.status);
  if (result.status === "not_found") return jsonError("NOT_FOUND", 404);
  if (result.status === "no_service") return jsonError("NO_SERVICE_REQUEST", 409);
  if (result.status !== "ok") return jsonError("SERVICE_UNCHANGED", 409);
  return NextResponse.json({ booking: result.booking });
}

/**
 * PATCH /api/admin/bookings/[id]/services/[kind]
 * Body (any of): headcount, days, mode (transport), pickupPoint, dropPoint, preferredTime.
 * Fields not sent keep their current value. The status is kept.
 */
export async function PATCH(req: Request, { params }: Params) {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);

  const { id, kind } = await params;
  const serviceKind = serviceKindFromPath(kind);
  if (!serviceKind) return jsonError("INVALID_BODY", 400);

  const body = await readJson(req);
  if (!body) return jsonError("INVALID_BODY", 400);

  const booking = await getBookingStore().get(id);
  if (!booking) return jsonError("NOT_FOUND", 404);
  const current = booking.services.find((s) => s.kind === serviceKind);
  if (!current) return jsonError("NO_SERVICE_REQUEST", 409);

  const merged: Record<string, unknown> = {
    headcount: body.headcount ?? current.headcount,
    days: body.days ?? current.days,
    mode: body.mode ?? current.transportMode,
    pickupPoint: body.pickupPoint ?? current.pickupPoint,
    dropPoint: body.dropPoint ?? current.dropPoint,
    preferredTime: body.preferredTime ?? current.preferredTime,
  };
  const parsed = parseServiceItem(serviceKind, merged);
  if (!parsed.ok) return jsonError(parsed.code, 400);

  const result = await replaceService(id, serviceKind, parsed.value);
  if (result.status === "not_found") return jsonError("NOT_FOUND", 404);
  if (result.status === "no_service") return jsonError("NO_SERVICE_REQUEST", 409);
  if (result.status !== "ok") return jsonError("NO_CHANGE", 409);
  return NextResponse.json({ booking: result.booking });
}

/** DELETE /api/admin/bookings/[id]/services/[kind] — removes the request. The removal is logged. */
export async function DELETE(req: Request, { params }: Params) {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);

  const { id, kind } = await params;
  const serviceKind = serviceKindFromPath(kind);
  if (!serviceKind) return jsonError("INVALID_BODY", 400);

  const result = await removeService(id, serviceKind);
  if (result.status === "not_found") return jsonError("NOT_FOUND", 404);
  if (result.status !== "ok") return jsonError("NO_SERVICE_REQUEST", 409);
  return NextResponse.json({ booking: result.booking });
}
