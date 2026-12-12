import { getBookingStore } from "../db";
import { amountPaid, balanceOf, type Booking, type ServiceRequest } from "../booking";
import {
  isAddOnId,
  isPackageId,
  isServiceKind,
  isSupportOption,
  isTransportMode,
  type AddOnId,
  type PackageId,
  type ServiceStatus,
  type SupportOption,
  type TransportMode,
} from "../catalog";
import type { FamilyStatus, TimelineEntry, TrackResult } from "../track";
import type { LogItem } from "../log/types";
import { bookingEvents, hashPhone, reasonFromData } from "./log-service";

const STATUS_FROM_BOOKING: Record<Booking["status"], FamilyStatus> = {
  NEW_PENDING_CALL: "RECEIVED",
  CONFIRMED_ADVANCE_PAID: "CONFIRMED",
  ARRIVED_COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
};

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function serviceRef(data: LogItem["data"]): TimelineEntry["service"] | undefined {
  if (!isServiceKind(data.kind)) return undefined;
  const option: SupportOption | TransportMode | null =
    data.kind === "SUPPORT"
      ? isSupportOption(data.option)
        ? data.option
        : null
      : isTransportMode(data.transportMode)
        ? data.transportMode
        : null;
  return { kind: data.kind, option };
}

/** Rebuilds one service request from its logged request details. */
function serviceFromData(data: LogItem["data"], status: ServiceStatus): ServiceRequest | null {
  if (!isServiceKind(data.kind)) return null;
  return {
    kind: data.kind,
    option: isSupportOption(data.option) ? data.option : null,
    transportMode: isTransportMode(data.transportMode) ? data.transportMode : null,
    headcount: Number(data.headcount ?? 0),
    days: data.days === null || data.days === undefined ? null : Number(data.days),
    pickupPoint: text(data.pickupPoint),
    dropPoint: text(data.dropPoint),
    preferredTime: text(data.preferredTime),
    status,
  };
}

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
      case "PAYMENT":
      case "ADVANCE": // older name for the same event
        entries.push({ at: e.at, kind: "PAYMENT", amount: Number(e.data.amount ?? 0) });
        break;
      case "PAYMENT_ADJUSTED":
        entries.push({ at: e.at, kind: "PAYMENT_ADJUSTED", amount: Number(e.data.amount ?? 0), note: text(e.data.note) || undefined });
        break;
      case "ESTIMATE_REVISED":
        entries.push({ at: e.at, kind: "ESTIMATE_REVISED", amount: Number(e.data.to ?? 0), note: text(e.data.note) || undefined });
        break;
      case "SERVICE_REQUESTED":
        entries.push({ at: e.at, kind: "SERVICE_REQUESTED", service: serviceRef(e.data) });
        break;
      case "SERVICE_CONFIRMED":
        entries.push({ at: e.at, kind: "SERVICE_CONFIRMED", service: { kind: isServiceKind(e.data.kind) ? e.data.kind : "SUPPORT", option: null } });
        break;
      case "SERVICE_DECLINED":
        entries.push({ at: e.at, kind: "SERVICE_DECLINED", service: { kind: isServiceKind(e.data.kind) ? e.data.kind : "SUPPORT", option: null } });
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

/** Service entries show the family's option. The service status comes from the booking record. */
function fromBooking(booking: Booking, events: LogItem[]): TrackResult {
  const cancelled = events.filter((e) => e.type === "CANCELLED").pop();
  let timeline = timelineFromEvents(events);
  if (timeline.length === 0) {
    // Bookings made before the log existed: build a minimal timeline from the record itself.
    timeline = [{ at: booking.createdAt, kind: "RECEIVED" }];
    for (const p of booking.payments) timeline.push({ at: p.at, kind: "PAYMENT", amount: p.amount });
  }
  const status = STATUS_FROM_BOOKING[booking.status];
  return {
    bookingId: booking.bookingId,
    arrivalDate: booking.arrivalDate,
    arrivalSlot: booking.arrivalSlot,
    packageId: booking.packageId,
    addOns: booking.addOns,
    estimatedTotal: booking.estimatedTotal,
    currentEstimate: booking.currentEstimate,
    amountPaid: amountPaid(booking.payments),
    balance: balanceOf(booking),
    services: booking.services,
    specialRequests: booking.specialRequests,
    status,
    ...(status === "CANCELLED" && cancelled ? reasonFromData(cancelled.data) : {}),
    cancelRequestPending: Boolean(booking.cancelRequest),
    timeline,
  };
}

/** A removed booking is no longer in the table, so its state is rebuilt from the log. */
function fromLog(bookingId: string, events: LogItem[]): TrackResult | null {
  const created = events.find((e) => e.type === "CREATED");
  if (!created) return null;
  const removed = events.filter((e) => e.type === "REMOVED").pop();

  const estimatedTotal = Number(created.data.estimatedTotal ?? 0);
  const revisions = events.filter((e) => e.type === "ESTIMATE_REVISED");
  const currentEstimate = revisions.length > 0 ? Number(revisions[revisions.length - 1].data.to ?? 0) : estimatedTotal;

  const paid = events
    .filter((e) => e.type === "PAYMENT" || e.type === "PAYMENT_ADJUSTED" || e.type === "ADVANCE")
    .reduce((sum, e) => sum + Number(e.data.amount ?? 0), 0);

  const services: ServiceRequest[] = [];
  for (const requested of events.filter((e) => e.type === "SERVICE_REQUESTED")) {
    const kind = requested.data.kind;
    if (!isServiceKind(kind)) continue;
    const decision = events
      .filter((e) => (e.type === "SERVICE_CONFIRMED" || e.type === "SERVICE_DECLINED") && e.data.kind === kind)
      .pop();
    const status: ServiceStatus = decision?.type === "SERVICE_CONFIRMED" ? "CONFIRMED" : decision ? "DECLINED" : "REQUESTED";
    const service = serviceFromData(requested.data, status);
    if (service) services.push(service);
  }

  const packageId: PackageId = isPackageId(created.data.packageId) ? created.data.packageId : "essential";
  const addOns = text(created.data.addOns)
    .split(",")
    .filter(Boolean)
    .filter(isAddOnId) as AddOnId[];

  return {
    bookingId,
    arrivalDate: text(created.data.arrivalDate),
    arrivalSlot: text(created.data.arrivalSlot),
    packageId,
    addOns,
    estimatedTotal,
    currentEstimate,
    amountPaid: paid,
    balance: currentEstimate - paid,
    services,
    specialRequests: text(created.data.specialRequests),
    status: removed ? "REMOVED" : "CANCELLED",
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
