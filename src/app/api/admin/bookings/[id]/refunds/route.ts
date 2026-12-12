import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { recordRefund } from "@/lib/server/booking-service";
import { jsonError, readJson } from "@/lib/server/http";
import { isRefundType } from "@/lib/catalog";

const MAX_AMOUNT = 10_000_000;
const MAX_REFERENCE_LENGTH = 120;
const MAX_NOTE_LENGTH = 500;

/**
 * POST /api/admin/bookings/[id]/refunds
 * Body: { type: "FULL" | "PARTIAL", amount? (PARTIAL only), reference (required), note? }
 * reference is the transaction number, UPI ID or similar detail of the payment made back to the family.
 * FULL refunds everything refundable. The non-refundable booking fee is never refunded.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);

  const { id } = await params;
  const body = await readJson(req);
  if (!body || !isRefundType(body.type)) return jsonError("INVALID_BODY", 400);

  const reference = typeof body.reference === "string" ? body.reference.trim() : "";
  if (reference.length === 0) return jsonError("REFERENCE_REQUIRED", 400);
  if (reference.length > MAX_REFERENCE_LENGTH) return jsonError("INVALID_BODY", 400);

  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (note.length > MAX_NOTE_LENGTH) return jsonError("INVALID_BODY", 400);

  let amount: number | null = null;
  if (body.type === "PARTIAL") {
    const n = Number(body.amount);
    if (!Number.isInteger(n) || n <= 0 || n > MAX_AMOUNT) return jsonError("AMOUNT_INVALID", 400);
    amount = n;
  }

  const result = await recordRefund(id, body.type, amount, reference, note);
  if (result.status === "not_found") return jsonError("NOT_FOUND", 404);
  if (result.status === "nothing_refundable") return jsonError("NOTHING_REFUNDABLE", 409);
  if (result.status === "too_much") {
    return jsonError("REFUND_TOO_LARGE", 409, { refundable: result.refundable });
  }
  return NextResponse.json({ booking: result.booking, amount: result.amount }, { status: 201 });
}
