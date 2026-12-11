/**
 * REQUIRE_OTP controls whether a booking needs a verified mobile number.
 *   - unset or "true": OTP required (secure default; the phone is verified by SMS)
 *   - "false":         no OTP. The number is taken as typed and stored with phoneVerified=false.
 *                      Use this to launch and test end-to-end, and switch back to "true" if spam appears.
 */
export function isOtpRequired(): boolean {
  return process.env.REQUIRE_OTP?.trim().toLowerCase() !== "false";
}
