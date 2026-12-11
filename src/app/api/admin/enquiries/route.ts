import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { listEnquiries } from "@/lib/server/log-service";
import { jsonError } from "@/lib/server/http";

/** GET /api/admin/enquiries: the contact inbox, newest first. */
export async function GET() {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);
  const enquiries = await listEnquiries();
  return NextResponse.json({ enquiries });
}
