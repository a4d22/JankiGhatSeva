import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { recordPayment } from "@/lib/server/booking-service";
import { jsonError, readJson } from "@/lib/server/http";

const MAX_AMOUNT = 10_000_000;
const MAX_NOTE_LENGTH = 500;

/**
 * POST /api/admin/bookings/[id]/payments  { amount, note? }
 * A positive amount records money received. A negative amount is a correction and needs a note.
 * Payments are appended to the record and the log. Nothing is edited or deleted.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);

  const { id } = await params;
  const body = await readJson(req);
  if (!body) return jsonError("INVALID_BODY", 400);

  const amount = Number(body.amount);
  if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > MAX_AMOUNT) {
    return jsonError("AMOUNT_INVALID", 400);
  }

  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (note.length > MAX_NOTE_LENGTH) return jsonError("INVALID_BODY", 400);
  if (amount < 0 && note.length === 0) return jsonError("NOTE_REQUIRED", 400);

  const booking = await recordPayment(id, amount, note);
  if (!booking) return jsonError("NOT_FOUND", 404);
  return NextResponse.json({ booking });
}
