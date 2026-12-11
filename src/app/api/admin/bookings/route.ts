import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { getBookingStore } from "@/lib/db";
import { isValidYmd } from "@/lib/time";
import { jsonError } from "@/lib/server/http";
import type { Booking } from "@/lib/booking";
import { alertsEnabled } from "@/lib/server/notify-email";

/** GET /api/admin/bookings?date=YYYY-MM-DD|all&q=<booking id or phone> */
export async function GET(req: Request) {
  if (!(await isAdminRequest())) return jsonError("UNAUTHORIZED", 401);

  const { searchParams } = new URL(req.url);
  const date = searchParams.get("date") ?? "all";
  if (date !== "all" && !isValidYmd(date)) return jsonError("INVALID_BODY", 400);

  const store = getBookingStore();
  let bookings: Booking[] = date === "all" ? await store.listAll() : await store.listByDate(date);

  const query = (searchParams.get("q") ?? "").trim().toLowerCase();
  if (query) {
    const digits = query.replace(/\D/g, "");
    bookings = bookings.filter(
      (b) =>
        b.bookingId.toLowerCase().includes(query) ||
        (digits.length >= 4 && b.phone.includes(digits)),
    );
  }

  bookings.sort(
    (a, b) =>
      a.arrivalDate.localeCompare(b.arrivalDate) ||
      a.arrivalSlot.localeCompare(b.arrivalSlot) ||
      a.createdAt.localeCompare(b.createdAt),
  );

  return NextResponse.json({ bookings, storage: store.kind, alerts: alertsEnabled() });
}
