// Fast2SMS Smart OTP client.
// Endpoints per project spec: POST https://www.fast2sms.com/dev/otp/send and /dev/otp/verify.
// Auth: API key in the `authorization` header. Verify the exact request/response schema against
// docs.fast2sms.com before going live: the field names below are the documented ones we could
// confirm (send returns request_id; verify takes mobile + otp and returns return/status_code/message).

const BASE_URL = "https://www.fast2sms.com/dev/otp";
const TIMEOUT_MS = 10_000;

export const MOCK_OTP = "123456";

export class Fast2SmsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "Fast2SmsError";
  }
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Fast2SmsError(`${name} is not set`);
  return value;
}

/**
 * Mock mode skips Fast2SMS and accepts MOCK_OTP. It is refused on AWS/Amplify runtimes so a
 * forgotten OTP_MOCK_MODE=true in production can never let anyone book with 123456.
 */
export function isMockOtpEnabled(): boolean {
  if (process.env.AWS_EXECUTION_ENV) return false;
  return process.env.OTP_MOCK_MODE?.trim().toLowerCase() === "true";
}

export async function sendSmartOtp(mobile: string): Promise<{ requestId: string }> {
  const res = await fetch(`${BASE_URL}/send`, {
    method: "POST",
    headers: {
      authorization: requireEnv("FAST2SMS_API_KEY"),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ otp_id: requireEnv("FAST2SMS_OTP_ID"), mobile }),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = (await res.json().catch(() => null)) as { request_id?: unknown; message?: unknown } | null;
  if (!res.ok || !data?.request_id) {
    throw new Fast2SmsError(`send failed (HTTP ${res.status}): ${String(data?.message ?? "no message")}`);
  }
  return { requestId: String(data.request_id) };
}

export async function verifySmartOtp(mobile: string, otp: string): Promise<boolean> {
  const res = await fetch(`${BASE_URL}/verify`, {
    method: "POST",
    headers: {
      authorization: requireEnv("FAST2SMS_API_KEY"),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ mobile, otp }),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = (await res.json().catch(() => null)) as { return?: unknown } | null;
  // 5xx means the provider is unavailable; 4xx is treated as a wrong/expired OTP.
  if (res.status >= 500) throw new Fast2SmsError(`verify unavailable (HTTP ${res.status})`);
  return res.ok && data?.return === true;
}
