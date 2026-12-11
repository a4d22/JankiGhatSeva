import { NextResponse } from "next/server";
import { isValidIndianMobile, isValidOtp, normalizeIndianMobile } from "@/lib/validation";
import { isMockOtpEnabled, MOCK_OTP, verifySmartOtp } from "@/lib/server/fast2sms";
import { PHONE_TOKEN_TTL_SECONDS, signPhoneToken } from "@/lib/server/tokens";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { jsonError, readJson } from "@/lib/server/http";

const VERIFY_WINDOW_MS = 15 * 60 * 1000;
const VERIFY_MAX_ATTEMPTS_PER_PHONE = 10;

export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return jsonError("INVALID_BODY", 400);

  const phone = normalizeIndianMobile(typeof body.phone === "string" ? body.phone : "");
  const otp = typeof body.otp === "string" ? body.otp.trim() : "";
  if (!isValidIndianMobile(phone)) return jsonError("PHONE_INVALID", 400);
  if (!isValidOtp(otp)) return jsonError("OTP_INVALID", 401);

  // Brute-force guard on top of Fast2SMS's own attempt limits.
  const limit = consumeRateLimit(`otp-verify:${phone}`, VERIFY_MAX_ATTEMPTS_PER_PHONE, VERIFY_WINDOW_MS);
  if (!limit.allowed) {
    return jsonError("OTP_RATE_LIMITED", 429, { retryAfterSeconds: limit.retryAfterSeconds });
  }

  let verified: boolean;
  try {
    verified = isMockOtpEnabled() ? otp === MOCK_OTP : await verifySmartOtp(phone, otp);
  } catch (err) {
    console.error("[otp/verify] Fast2SMS error:", err instanceof Error ? err.message : err);
    return jsonError("OTP_VERIFY_FAILED", 502);
  }

  if (!verified) return jsonError("OTP_INVALID", 401);

  const verificationToken = await signPhoneToken(phone);
  return NextResponse.json({
    verified: true,
    verificationToken,
    expiresInSeconds: PHONE_TOKEN_TTL_SECONDS,
  });
}
