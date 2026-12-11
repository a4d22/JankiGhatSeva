import { NextResponse } from "next/server";
import { isValidIndianMobile, normalizeIndianMobile } from "@/lib/validation";
import { isFamilyCancelReason } from "@/lib/catalog";
import { requestCancellation } from "@/lib/server/cancel-service";
import { adminDashboardUrl, publishStaffAlert } from "@/lib/server/notify-email";
import { jsonError, readJson } from "@/lib/server/http";

const BOOKING_ID_PATTERN = /^JGS-\d{4}-[A-Z0-9]{4}$/;
const MAX_NOTE_LENGTH = 500;

/**
 * POST /api/track/cancel-request  { bookingId, phone, reason, note? }
 * A family asks to cancel. The coordinator is emailed and decides in the dashboard.
 */
export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return jsonError("INVALID_BODY", 400);

  const bookingId = typeof body.bookingId === "string" ? body.bookingId.trim().toUpperCase() : "";
  const phone = normalizeIndianMobile(typeof body.phone === "string" ? body.phone : "");
  if (!BOOKING_ID_PATTERN.test(bookingId) || !isValidIndianMobile(phone)) return jsonError("TRACK_NOT_FOUND", 404);

  if (!isFamilyCancelReason(body.reason)) return jsonError("REASON_REQUIRED", 400);
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (note.length > MAX_NOTE_LENGTH) return jsonError("INVALID_BODY", 400);
  if (body.reason === "OTHER" && note.length === 0) return jsonError("REASON_REQUIRED", 400);

  const result = await requestCancellation(bookingId, phone, body.reason, note);
  if (result === "not_found") return jsonError("TRACK_NOT_FOUND", 404);
  if (result === "not_allowed") return jsonError("CANCEL_NOT_ALLOWED", 409);
  if (result === "already_pending") return jsonError("CANCEL_ALREADY_REQUESTED", 409);

  const link = adminDashboardUrl();
  await publishStaffAlert(
    `Cancellation request ${bookingId}`,
    [
      `The family has asked to cancel booking ${bookingId}.`,
      `Reason: ${body.reason}`,
      ...(note ? [`Note: ${note}`] : []),
      "",
      "Nothing is cancelled until you approve it in the dashboard (Approve or Decline).",
      ...(link ? [`Open the dashboard: ${link}`] : []),
    ].join("\n"),
    bookingId,
  );

  return NextResponse.json({ ok: true });
}
