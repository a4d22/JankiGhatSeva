import { NextResponse } from "next/server";
import { isValidIndianMobile, normalizeIndianMobile } from "@/lib/validation";
import { trackBooking } from "@/lib/server/track-service";
import { jsonError, readJson } from "@/lib/server/http";

const BOOKING_ID_PATTERN = /^JGS-\d{4}-[A-Z0-9]{4}$/;

/**
 * POST /api/track  { bookingId, phone }
 * Returns the family's view of one booking. A wrong ID and a wrong phone both return the same
 * TRACK_NOT_FOUND, so the response cannot be used to find out which bookings exist.
 */
export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return jsonError("INVALID_BODY", 400);

  const bookingId = typeof body.bookingId === "string" ? body.bookingId.trim().toUpperCase() : "";
  const phone = normalizeIndianMobile(typeof body.phone === "string" ? body.phone : "");
  if (!BOOKING_ID_PATTERN.test(bookingId) || !isValidIndianMobile(phone)) {
    return jsonError("TRACK_NOT_FOUND", 404);
  }

  const result = await trackBooking(bookingId, phone);
  if (!result) return jsonError("TRACK_NOT_FOUND", 404);
  return NextResponse.json({ booking: result });
}
