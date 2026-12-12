import { NextResponse } from "next/server";
import { isValidIndianMobile, normalizeIndianMobile } from "@/lib/validation";
import { addFamilyComment, MAX_MESSAGE_LENGTH } from "@/lib/server/booking-service";
import { adminDashboardUrl, publishStaffAlert } from "@/lib/server/notify-email";
import { jsonError, readJson } from "@/lib/server/http";

const BOOKING_ID_PATTERN = /^JGS-\d{4}-[A-Z0-9]{4}$/;

/**
 * POST /api/track/comment  { bookingId, phone, text }
 * A family member comments on their booking: a question, or a change they want while it is being processed
 * or after it is done. Nothing is changed automatically; the coordinator reads it and replies or updates the booking.
 */
export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return jsonError("INVALID_BODY", 400);

  const bookingId = typeof body.bookingId === "string" ? body.bookingId.trim().toUpperCase() : "";
  const phone = normalizeIndianMobile(typeof body.phone === "string" ? body.phone : "");
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!BOOKING_ID_PATTERN.test(bookingId) || !isValidIndianMobile(phone)) return jsonError("TRACK_NOT_FOUND", 404);
  if (text.length === 0 || text.length > MAX_MESSAGE_LENGTH) return jsonError("MESSAGE_REQUIRED", 400);

  const booking = await addFamilyComment(bookingId, phone, text);
  if (!booking) return jsonError("TRACK_NOT_FOUND", 404);

  const link = adminDashboardUrl();
  await publishStaffAlert(
    `Message from family on booking ${bookingId}`,
    [
      `A family member sent a message on booking ${bookingId}:`,
      "",
      text,
      "",
      ...(link ? [`Open the dashboard to reply or update the booking: ${link}`] : []),
    ].join("\n"),
    bookingId,
  );
  return NextResponse.json({ ok: true }, { status: 201 });
}
