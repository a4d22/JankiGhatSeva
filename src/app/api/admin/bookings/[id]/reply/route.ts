import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { addCoordinatorReply, MAX_MESSAGE_LENGTH } from "@/lib/server/booking-service";
import { jsonError, readJson } from "@/lib/server/http";

/** POST /api/admin/bookings/[id]/reply  { text } — the coordinator's reply, shown to the family on their Track page. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);

  const { id } = await params;
  const body = await readJson(req);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (text.length === 0 || text.length > MAX_MESSAGE_LENGTH) return jsonError("MESSAGE_REQUIRED", 400);

  const ok = await addCoordinatorReply(id, text);
  if (!ok) return jsonError("NOT_FOUND", 404);
  return NextResponse.json({ ok: true }, { status: 201 });
}
