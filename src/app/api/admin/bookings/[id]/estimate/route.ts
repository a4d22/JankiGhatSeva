import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { reviseEstimate } from "@/lib/server/booking-service";
import { jsonError, readJson } from "@/lib/server/http";

const MAX_AMOUNT = 10_000_000;
const MAX_NOTE_LENGTH = 500;

/**
 * POST /api/admin/bookings/[id]/estimate  { amount, note }
 * Changes the current estimate after discussion with the family. The note is required and is shown
 * to the family on their timeline. The original estimate is kept.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);

  const { id } = await params;
  const body = await readJson(req);
  if (!body) return jsonError("INVALID_BODY", 400);

  const amount = Number(body.amount);
  if (!Number.isInteger(amount) || amount < 0 || amount > MAX_AMOUNT) return jsonError("AMOUNT_INVALID", 400);

  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (note.length === 0) return jsonError("NOTE_REQUIRED", 400);
  if (note.length > MAX_NOTE_LENGTH) return jsonError("INVALID_BODY", 400);

  const result = await reviseEstimate(id, amount, note);
  if (result.status === "not_found") return jsonError("NOT_FOUND", 404);
  if (result.status === "unchanged") return jsonError("ESTIMATE_UNCHANGED", 409);
  return NextResponse.json({ booking: result.booking });
}
