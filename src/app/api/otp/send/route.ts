import { NextResponse } from "next/server";
import { normalizeIndianMobile, isValidIndianMobile } from "@/lib/validation";
import { isMockOtpEnabled, sendSmartOtp } from "@/lib/server/fast2sms";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { clientIp, jsonError, readJson } from "@/lib/server/http";

const OTP_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const OTP_MAX_REQUESTS_PER_PHONE = 3;
const RESEND_AFTER_SECONDS = 60;

export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return jsonError("INVALID_BODY", 400);

  const phone = normalizeIndianMobile(typeof body.phone === "string" ? body.phone : "");
  if (!isValidIndianMobile(phone)) return jsonError("PHONE_INVALID", 400);

  const limit = consumeRateLimit(`otp-send:${phone}`, OTP_MAX_REQUESTS_PER_PHONE, OTP_WINDOW_MS);
  if (!limit.allowed) {
    return jsonError("OTP_RATE_LIMITED", 429, { retryAfterSeconds: limit.retryAfterSeconds });
  }

  // Per-IP guard so one client cannot spray many numbers.
  const ipLimit = consumeRateLimit(`otp-send-ip:${clientIp(req)}`, 20, OTP_WINDOW_MS);
  if (!ipLimit.allowed) {
    return jsonError("OTP_RATE_LIMITED", 429, { retryAfterSeconds: ipLimit.retryAfterSeconds });
  }

  const mock = isMockOtpEnabled();
  if (!mock) {
    try {
      await sendSmartOtp(phone);
    } catch (err) {
      console.error("[otp/send] Fast2SMS error:", err instanceof Error ? err.message : err);
      return jsonError("OTP_SEND_FAILED", 502);
    }
  }

  return NextResponse.json({ ok: true, resendAfterSeconds: RESEND_AFTER_SECONDS, mock });
}
