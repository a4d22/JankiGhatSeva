import { NextResponse } from "next/server";
import { ADMIN_COOKIE, adminCookieOptions, passwordMatches } from "@/lib/server/admin-auth";
import { ADMIN_SESSION_TTL_SECONDS, signAdminSession } from "@/lib/server/tokens";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { clientIp, jsonError, readJson } from "@/lib/server/http";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 10;

export async function POST(req: Request) {
  if (!process.env.ADMIN_PASSWORD || !process.env.SESSION_SECRET) {
    return jsonError("CONFIG_MISSING", 500);
  }

  const limit = consumeRateLimit(`admin-login:${clientIp(req)}`, LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW_MS);
  if (!limit.allowed) {
    return jsonError("RATE_LIMITED", 429, { retryAfterSeconds: limit.retryAfterSeconds });
  }

  const body = await readJson(req);
  const password = typeof body?.password === "string" ? body.password : "";
  if (!password || !passwordMatches(password)) return jsonError("UNAUTHORIZED", 401);

  const token = await signAdminSession();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, token, adminCookieOptions(ADMIN_SESSION_TTL_SECONDS));
  return res;
}
