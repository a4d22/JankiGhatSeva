import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { decideCancellation } from "@/lib/server/cancel-service";
import { jsonError, readJson } from "@/lib/server/http";

const MAX_NOTE_LENGTH = 500;

/** POST /api/admin/bookings/[id]/cancel-request  { decision: "approve" | "decline", note? } */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);

  const { id } = await params;
  const body = await readJson(req);
  if (!body || (body.decision !== "approve" && body.decision !== "decline")) return jsonError("INVALID_BODY", 400);

  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (note.length > MAX_NOTE_LENGTH) return jsonError("INVALID_BODY", 400);

  const result = await decideCancellation(id, body.decision, note);
  if (result.status === "not_found") return jsonError("NOT_FOUND", 404);
  if (result.status === "no_request") return jsonError("NO_CANCEL_REQUEST", 409);
  return NextResponse.json({ booking: result.booking });
}
