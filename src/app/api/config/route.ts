import { connection, NextResponse } from "next/server";
import { isOtpRequired } from "@/lib/server/otp-mode";

/** Public, non-secret settings the booking page needs at runtime (e.g. whether OTP is required). */
export async function GET() {
  // Opt out of prerendering so the value is read from the environment on every request.
  await connection();
  return NextResponse.json({ otpRequired: isOtpRequired() });
}
