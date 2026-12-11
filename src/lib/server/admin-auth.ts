import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { verifyAdminSession, ADMIN_SESSION_TTL_SECONDS } from "./tokens";

export const ADMIN_COOKIE = "jgs_admin";

/** Constant-time comparison against ADMIN_PASSWORD. Hashing first keeps lengths equal. */
export function passwordMatches(input: string): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  const a = createHash("sha256").update(input, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

export function adminCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

/** Reads the HTTP-only admin cookie from the current request and verifies it. */
export async function isAdminRequest(): Promise<boolean> {
  const store = await cookies();
  return verifyAdminSession(store.get(ADMIN_COOKIE)?.value);
}

export { ADMIN_SESSION_TTL_SECONDS };
