import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { removeBooking } from "@/lib/server/booking-service";
import { jsonError, readJson } from "@/lib/server/http";
import { isReasonCode } from "@/lib/catalog";

const MAX_NOTE_LENGTH = 500;

/**
 * POST /api/admin/bookings/[id]/remove  { reason, note? }
 * Removes the booking from the working list. The removal, reason and note stay in the log.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);

  const { id } = await params;
  const body = await readJson(req);
  if (!body || !isReasonCode(body.reason)) return jsonError("REASON_REQUIRED", 400);

  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (note.length > MAX_NOTE_LENGTH) return jsonError("INVALID_BODY", 400);
  if (body.reason === "OTHER" && note.length === 0) return jsonError("REASON_REQUIRED", 400);

  const removed = await removeBooking(id, body.reason, note || null);
  if (!removed) return jsonError("NOT_FOUND", 404);
  return NextResponse.json({ ok: true, bookingId: id });
}
