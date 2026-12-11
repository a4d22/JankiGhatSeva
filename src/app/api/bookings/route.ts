import { NextResponse } from "next/server";
import { isValidIndianMobile, normalizeIndianMobile, validateBookingDraft } from "@/lib/validation";
import { parseOptionalEmail } from "@/lib/contact-validation";
import { verifyPhoneToken } from "@/lib/server/tokens";
import { createBooking } from "@/lib/server/booking-service";
import { isOtpRequired } from "@/lib/server/otp-mode";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { clientIp, jsonError, readJson } from "@/lib/server/http";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * POST /api/bookings
 *
 * REQUIRE_OTP=true (default): the phone number comes only from a verified token (/api/otp/verify).
 *
 * REQUIRE_OTP=false: no SMS check. The typed number is used and the booking is stored with
 * phoneVerified=false. Spam limits apply instead: a per-IP cap and a per-number daily cap.
 * The IP cap is generous because many families share one mobile-network IP (CGNAT).
 *
 * An email is optional. It is stored for later status updates and is not used yet.
 */
export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return jsonError("INVALID_BODY", 400);

  let phone: string;
  let phoneVerified: boolean;

  if (isOtpRequired()) {
    const verifiedPhone = await verifyPhoneToken(body.verificationToken);
    if (!verifiedPhone) return jsonError("VERIFICATION_REQUIRED", 401);
    phone = verifiedPhone;
    phoneVerified = true;
  } else {
    const typedPhone = normalizeIndianMobile(typeof body.phone === "string" ? body.phone : "");
    if (!isValidIndianMobile(typedPhone)) return jsonError("PHONE_INVALID", 400);

    const ipLimit = consumeRateLimit(`book-ip:${clientIp(req)}`, 30, HOUR_MS);
    if (!ipLimit.allowed) {
      return jsonError("BOOKING_RATE_LIMITED", 429, { retryAfterSeconds: ipLimit.retryAfterSeconds });
    }
    const phoneLimit = consumeRateLimit(`book-phone:${typedPhone}`, 3, DAY_MS);
    if (!phoneLimit.allowed) {
      return jsonError("BOOKING_RATE_LIMITED", 429, { retryAfterSeconds: phoneLimit.retryAfterSeconds });
    }

    phone = typedPhone;
    phoneVerified = false;
  }

  const email = parseOptionalEmail(body.email);
  if (!email.ok) return jsonError("EMAIL_INVALID", 400);

  const validation = validateBookingDraft(body);
  if (!validation.ok) return jsonError(validation.code, 400);

  try {
    const booking = await createBooking(phone, phoneVerified, validation.value, email.value);
    return NextResponse.json({ booking }, { status: 201 });
  } catch (err) {
    console.error("[bookings] create failed:", err instanceof Error ? err.message : err);
    return jsonError("CONFIG_MISSING", 500);
  }
}
