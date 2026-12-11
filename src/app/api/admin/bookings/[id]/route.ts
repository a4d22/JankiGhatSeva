import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { deleteBooking, updateBooking } from "@/lib/server/booking-service";
import { jsonError, readJson } from "@/lib/server/http";
import { BOOKING_STATUSES, type BookingStatus } from "@/lib/catalog";

const MAX_ADVANCE_AMOUNT = 10_000_000;
const MAX_NOTES_LENGTH = 1000;

/**
 * PATCH /api/admin/bookings/[id]
 * Body (all optional, at least one required): status, advancePaid (rupees), coordinatorNotes.
 * Next.js 15+ passes dynamic route params as a Promise, so it is awaited.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);

  const { id } = await params;
  const body = await readJson(req);
  if (!body) return jsonError("INVALID_BODY", 400);

  const patch: { status?: BookingStatus; advancePaid?: number; coordinatorNotes?: string } = {};

  if (body.status !== undefined) {
    if (!(BOOKING_STATUSES as readonly unknown[]).includes(body.status)) return jsonError("INVALID_BODY", 400);
    patch.status = body.status as BookingStatus;
  }

  if (body.advancePaid !== undefined) {
    const amount = Number(body.advancePaid);
    if (!Number.isInteger(amount) || amount < 0 || amount > MAX_ADVANCE_AMOUNT) {
      return jsonError("INVALID_BODY", 400);
    }
    patch.advancePaid = amount;
  }

  if (body.coordinatorNotes !== undefined) {
    if (typeof body.coordinatorNotes !== "string" || body.coordinatorNotes.length > MAX_NOTES_LENGTH) {
      return jsonError("INVALID_BODY", 400);
    }
    patch.coordinatorNotes = body.coordinatorNotes.trim();
  }

  if (Object.keys(patch).length === 0) return jsonError("INVALID_BODY", 400);

  const booking = await updateBooking(id, patch);
  if (!booking) return jsonError("NOT_FOUND", 404);
  return NextResponse.json({ booking });
}

/** DELETE /api/admin/bookings/[id]: permanently removes a booking. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);

  const { id } = await params;
  const deleted = await deleteBooking(id);
  if (!deleted) return jsonError("NOT_FOUND", 404);
  return NextResponse.json({ ok: true, bookingId: id });
}
