import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { adminUpdateBooking } from "@/lib/server/booking-service";
import { jsonError, readJson } from "@/lib/server/http";
import { BOOKING_STATUSES, isReasonCode, type BookingStatus, type ReasonCode } from "@/lib/catalog";

const MAX_ADVANCE_AMOUNT = 10_000_000;
const MAX_NOTES_LENGTH = 1000;
const MAX_NOTE_LENGTH = 500;

/**
 * PATCH /api/admin/bookings/[id]
 * Body (at least one of): status, advancePaid (rupees), coordinatorNotes.
 * Setting status to CANCELLED also needs reason (a fixed code) and, for OTHER, a note.
 * Removing a booking is a separate endpoint: POST /api/admin/bookings/[id]/remove.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);

  const { id } = await params;
  const body = await readJson(req);
  if (!body) return jsonError("INVALID_BODY", 400);

  const input: {
    status?: BookingStatus;
    advancePaid?: number;
    coordinatorNotes?: string;
    reason?: ReasonCode;
    note?: string;
  } = {};

  if (body.status !== undefined) {
    if (!(BOOKING_STATUSES as readonly unknown[]).includes(body.status)) return jsonError("INVALID_BODY", 400);
    input.status = body.status as BookingStatus;
  }

  if (input.status === "CANCELLED") {
    if (!isReasonCode(body.reason)) return jsonError("REASON_REQUIRED", 400);
    const note = typeof body.note === "string" ? body.note.trim() : "";
    if (note.length > MAX_NOTE_LENGTH) return jsonError("INVALID_BODY", 400);
    if (body.reason === "OTHER" && note.length === 0) return jsonError("REASON_REQUIRED", 400);
    input.reason = body.reason;
    input.note = note;
  }

  if (body.advancePaid !== undefined) {
    const amount = Number(body.advancePaid);
    if (!Number.isInteger(amount) || amount < 0 || amount > MAX_ADVANCE_AMOUNT) {
      return jsonError("INVALID_BODY", 400);
    }
    input.advancePaid = amount;
  }

  if (body.coordinatorNotes !== undefined) {
    if (typeof body.coordinatorNotes !== "string" || body.coordinatorNotes.length > MAX_NOTES_LENGTH) {
      return jsonError("INVALID_BODY", 400);
    }
    input.coordinatorNotes = body.coordinatorNotes.trim();
  }

  if (Object.keys(input).length === 0) return jsonError("INVALID_BODY", 400);

  const booking = await adminUpdateBooking(id, input);
  if (!booking) return jsonError("NOT_FOUND", 404);
  return NextResponse.json({ booking });
}
