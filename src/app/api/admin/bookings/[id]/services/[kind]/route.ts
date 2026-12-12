import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { decideService } from "@/lib/server/booking-service";
import { jsonError, readJson } from "@/lib/server/http";
import { serviceKindFromPath } from "@/lib/catalog";

/** POST /api/admin/bookings/[id]/services/[kind]  { status: "CONFIRMED" | "DECLINED" }
 *  kind: seating | refreshment | temporary-stay | full-stay | transport */
export async function POST(req: Request, { params }: { params: Promise<{ id: string; kind: string }> }) {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);

  const { id, kind } = await params;
  const serviceKind = serviceKindFromPath(kind);
  if (!serviceKind) return jsonError("INVALID_BODY", 400);

  const body = await readJson(req);
  if (!body || (body.status !== "CONFIRMED" && body.status !== "DECLINED")) return jsonError("INVALID_BODY", 400);

  const result = await decideService(id, serviceKind, body.status);
  if (result.status === "not_found") return jsonError("NOT_FOUND", 404);
  if (result.status === "no_service") return jsonError("NO_SERVICE_REQUEST", 409);
  if (result.status === "unchanged") return jsonError("SERVICE_UNCHANGED", 409);
  return NextResponse.json({ booking: result.booking });
}
