import { getBookingStore } from "../db";
import type { Booking } from "../booking";
import type { AddOnId, PackageId } from "../catalog";
import { isAddOnId, isPackageId } from "../catalog";
import type { FamilyStatus, TimelineEntry, TrackResult } from "../track";
import type { LogItem } from "../log/types";
import { bookingEvents, hashPhone, reasonFromData } from "./log-service";

const STATUS_FROM_BOOKING: Record<Booking["status"], FamilyStatus> = {
  NEW_PENDING_CALL: "RECEIVED",
  CONFIRMED_ADVANCE_PAID: "CONFIRMED",
  ARRIVED_COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
};

/** Turns log events into the timeline families see. Internal notes are never included. */
function timelineFromEvents(events: LogItem[]): TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  for (const e of events) {
    switch (e.type) {
      case "CREATED":
        entries.push({ at: e.at, kind: "RECEIVED" });
        break;
      case "STATUS": {
        const status = e.data.status;
        if (status === "CONFIRMED_ADVANCE_PAID") entries.push({ at: e.at, kind: "CONFIRMED" });
        if (status === "ARRIVED_COMPLETED") entries.push({ at: e.at, kind: "COMPLETED" });
        break;
      }
      case "ADVANCE":
        entries.push({ at: e.at, kind: "ADVANCE", amount: Number(e.data.amount ?? 0) });
        break;
      case "CANCELLED":
        entries.push({ at: e.at, kind: "CANCELLED", ...reasonFromData(e.data) });
        break;
      case "REMOVED":
        entries.push({ at: e.at, kind: "REMOVED", ...reasonFromData(e.data) });
        break;
      case "CANCEL_REQUESTED":
        entries.push({ at: e.at, kind: "CANCEL_REQUESTED" });
        break;
      case "CANCEL_DECLINED":
        entries.push({ at: e.at, kind: "CANCEL_DECLINED" });
        break;
      default:
        break;
    }
  }
  return entries;
}

function fromBooking(booking: Booking, events: LogItem[]): TrackResult {
  const cancelled = events.filter((e) => e.type === "CANCELLED").pop();
  let timeline = timelineFromEvents(events);
  if (timeline.length === 0) {
    // Bookings made before the log existed: build a minimal timeline from the record itself.
    timeline = [{ at: booking.createdAt, kind: "RECEIVED" }];
    if (booking.advancePaid > 0) timeline.push({ at: booking.updatedAt, kind: "ADVANCE", amount: booking.advancePaid });
  }
  const status = STATUS_FROM_BOOKING[booking.status];
  return {
    bookingId: booking.bookingId,
    arrivalDate: booking.arrivalDate,
    arrivalSlot: booking.arrivalSlot,
    packageId: booking.packageId,
    addOns: booking.addOns,
    estimatedTotal: booking.estimatedTotal,
    status,
    advancePaid: booking.advancePaid,
    ...(status === "CANCELLED" && cancelled ? reasonFromData(cancelled.data) : {}),
    cancelRequestPending: Boolean(booking.cancelRequest),
    timeline,
  };
}

function fromLog(bookingId: string, events: LogItem[]): TrackResult | null {
  const created = events.find((e) => e.type === "CREATED");
  if (!created) return null;
  const removed = events.filter((e) => e.type === "REMOVED").pop();
  const advances = events.filter((e) => e.type === "ADVANCE");
  const lastAdvance = advances.length > 0 ? Number(advances[advances.length - 1].data.amount ?? 0) : 0;

  const packageId = isPackageId(created.data.packageId) ? (created.data.packageId as PackageId) : "essential";
  const addOns = String(created.data.addOns ?? "")
    .split(",")
    .filter(Boolean)
    .filter(isAddOnId) as AddOnId[];

  return {
    bookingId,
    arrivalDate: String(created.data.arrivalDate ?? ""),
    arrivalSlot: String(created.data.arrivalSlot ?? ""),
    packageId,
    addOns,
    estimatedTotal: Number(created.data.estimatedTotal ?? 0),
    status: removed ? "REMOVED" : "CANCELLED",
    advancePaid: lastAdvance,
    ...(removed ? reasonFromData(removed.data) : {}),
    timeline: timelineFromEvents(events),
  };
}

/**
 * Looks up a booking for a family. Returns null for both a wrong booking ID and a wrong phone number,
 * so the response cannot be used to find out which booking IDs exist.
 */
export async function trackBooking(bookingId: string, phone: string): Promise<TrackResult | null> {
  const events = await bookingEvents(bookingId);
  const booking = await getBookingStore().get(bookingId);

  if (booking && booking.phone === phone) {
    return fromBooking(booking, events);
  }

  const phoneHash = hashPhone(phone);
  if (events.some((e) => e.phoneHash === phoneHash)) {
    return fromLog(bookingId, events);
  }
  return null;
}
