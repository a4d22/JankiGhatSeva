import { getBookingStore } from "../db";
import type { Booking, CancelRequest } from "../booking";
import type { BookingStatus, FamilyCancelReason } from "../catalog";
import { adminUpdateBooking } from "./booking-service";
import { logBookingEvent } from "./log-service";

const CANCELLABLE: readonly BookingStatus[] = ["NEW_PENDING_CALL", "CONFIRMED_ADVANCE_PAID"];

export type RequestCancellationResult = "ok" | "not_found" | "not_allowed" | "already_pending";

/**
 * A family asks to cancel. Nothing is cancelled yet: the coordinator must approve it, because an advance
 * may already have been paid. Returns "not_found" for a wrong ID or phone, so IDs cannot be probed.
 */
export async function requestCancellation(
  bookingId: string,
  phone: string,
  reason: FamilyCancelReason,
  note: string,
): Promise<RequestCancellationResult> {
  const store = getBookingStore();
  const booking = await store.get(bookingId);
  if (!booking || booking.phone !== phone) return "not_found";
  if (!CANCELLABLE.includes(booking.status)) return "not_allowed";
  if (booking.cancelRequest) return "already_pending";

  const at = new Date().toISOString();
  const cancelRequest: CancelRequest = { reason, note: reason === "OTHER" ? note : "", at };
  await store.update(bookingId, { cancelRequest, updatedAt: at });

  try {
    await logBookingEvent(bookingId, "CANCEL_REQUESTED", "system", { reason, note: cancelRequest.note || null }, phone);
  } catch (err) {
    console.error("[log] write failed:", err instanceof Error ? err.message : err);
  }
  return "ok";
}

export type DecideCancellationResult =
  | { status: "ok"; booking: Booking }
  | { status: "not_found" }
  | { status: "no_request" };

/** Coordinator decision. Approve cancels the booking (reason: requested by the family). Decline keeps it open. */
export async function decideCancellation(
  bookingId: string,
  decision: "approve" | "decline",
  note: string,
): Promise<DecideCancellationResult> {
  const store = getBookingStore();
  const booking = await store.get(bookingId);
  if (!booking) return { status: "not_found" };
  if (!booking.cancelRequest) return { status: "no_request" };

  if (decision === "approve") {
    await adminUpdateBooking(bookingId, {
      status: "CANCELLED",
      reason: "REQUESTED_BY_FAMILY",
    });
  } else {
    try {
      await logBookingEvent(bookingId, "CANCEL_DECLINED", "coordinator", { note: note || null }, booking.phone);
    } catch (err) {
      console.error("[log] write failed:", err instanceof Error ? err.message : err);
    }
  }

  const updated = await store.update(bookingId, { cancelRequest: null, updatedAt: new Date().toISOString() });
  if (!updated) return { status: "not_found" };
  return { status: "ok", booking: updated };
}
