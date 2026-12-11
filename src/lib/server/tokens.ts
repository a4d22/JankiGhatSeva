// Signed, short-lived tokens (HS256 via jose) for two purposes:
//   - phone_verified: issued after a successful OTP, required to create a booking (30 min)
//   - admin session: stored in an HTTP-only cookie for the coordinator dashboard (12 h)
import { jwtVerify, SignJWT } from "jose";

export const PHONE_TOKEN_TTL_SECONDS = 30 * 60;
export const ADMIN_SESSION_TTL_SECONDS = 12 * 60 * 60;

function secretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be set to at least 32 characters in .env.local");
  }
  return new TextEncoder().encode(secret);
}

export async function signPhoneToken(phone: string): Promise<string> {
  return new SignJWT({ purpose: "phone_verified", phone })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${PHONE_TOKEN_TTL_SECONDS}s`)
    .sign(secretKey());
}

/** Returns the verified 10-digit phone number, or null if the token is missing, forged or expired. */
export async function verifyPhoneToken(token: unknown): Promise<string | null> {
  if (typeof token !== "string" || token.length === 0) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (payload.purpose !== "phone_verified" || typeof payload.phone !== "string") return null;
    return payload.phone;
  } catch {
    return null;
  }
}

export async function signAdminSession(): Promise<string> {
  return new SignJWT({ purpose: "admin_session", role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

export async function verifyAdminSession(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    return payload.purpose === "admin_session" && payload.role === "admin";
  } catch {
    return false;
  }
}
