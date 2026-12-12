import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { bookingEvents } from "@/lib/server/log-service";
import { jsonError } from "@/lib/server/http";

/**
 * GET /api/admin/bookings/[id]/history
 * Every logged event for the booking, oldest first: changes, payments, refunds, service edits,
 * family comments and replies. Phone hashes are never returned.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);

  const { id } = await params;
  const events = await bookingEvents(id);
  return NextResponse.json({
    events: events.map((e) => ({ at: e.at, type: e.type, actor: e.actor, data: e.data })),
  });
}
