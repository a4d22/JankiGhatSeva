import { getBookingStore } from "../db";
import { parseChanges, settlement, type Booking, type Payment, type Refund, type ServiceRequest } from "../booking";
import {
  isAddOnId,
  isOtherNeedsStatus,
  isPackageId,
  isServiceKind,
  isTransportMode,
  type AddOnId,
  type OtherNeedsStatus,
  type PackageId,
  type ServiceStatus,
} from "../catalog";
import type { FamilyStatus, RefundView, TimelineEntry, TrackResult } from "../track";
import type { LogItem } from "../log/types";
import { bookingEvents, hashPhone, reasonFromData } from "./log-service";

const STATUS_FROM_BOOKING: Record<Booking["status"], FamilyStatus> = {
  NEW_PENDING_CALL: "RECEIVED",
  DISCUSSING_WITH_FAMILY: "DISCUSSING",
  CONFIRMED_ADVANCE_PAID: "CONFIRMED",
  ARRIVED_COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
};

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function num(value: unknown): number {
  return Number(value ?? 0);
}

/** Rebuilds one service request from a logged snapshot. */
function serviceFromData(data: LogItem["data"], status: ServiceStatus): ServiceRequest | null {
  if (!isServiceKind(data.kind)) return null;
  return {
    kind: data.kind,
    transportMode: isTransportMode(data.transportMode) ? data.transportMode : null,
    headcount: num(data.headcount),
    days: data.days === null || data.days === undefined ? null : num(data.days),
    pickupPoint: text(data.pickupPoint),
    dropPoint: text(data.dropPoint),
    preferredTime: text(data.preferredTime),
    status,
  };
}

/**
 * Replays the service events in order, so a removed booking shows what it currently holds.
 * Each SERVICE_* event stores a full snapshot, so the replay is simple.
 */
function replayServices(events: LogItem[]): ServiceRequest[] {
  let services: ServiceRequest[] = [];
  const upsert = (svc: ServiceRequest) => {
    services = [...services.filter((s) => s.kind !== svc.kind), svc];
  };
  for (const e of events) {
    switch (e.type) {
      case "SERVICE_REQUESTED":
      case "SERVICE_ADDED": {
        const svc = serviceFromData(e.data, "REQUESTED");
        if (svc) upsert(svc);
        break;
      }
      case "SERVICE_UPDATED": {
        const kind = e.data.kind;
        const current = services.find((s) => s.kind === kind);
        const svc = serviceFromData(e.data, current?.status ?? "REQUESTED");
        if (svc) upsert(svc);
        break;
      }
      case "SERVICE_REMOVED":
        services = services.filter((s) => s.kind !== e.data.kind);
        break;
      case "SERVICE_CONFIRMED":
      case "SERVICE_DECLINED": {
        const status: ServiceStatus = e.type === "SERVICE_CONFIRMED" ? "CONFIRMED" : "DECLINED";
        services = services.map((s) => (s.kind === e.data.kind ? { ...s, status } : s));
        break;
      }
      default:
        break;
    }
  }
  return services;
}

/** Turns log events into the timeline families see. Internal notes are never included. */
function timelineFromEvents(events: LogItem[]): TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  for (const e of events) {
    const service = isServiceKind(e.data.kind) ? e.data.kind : undefined;
    switch (e.type) {
      case "CREATED":
        entries.push({ at: e.at, kind: "RECEIVED" });
        break;
      case "STATUS": {
        const status = e.data.status;
        if (status === "DISCUSSING_WITH_FAMILY") entries.push({ at: e.at, kind: "DISCUSSING" });
        if (status === "CONFIRMED_ADVANCE_PAID") entries.push({ at: e.at, kind: "CONFIRMED" });
        if (status === "ARRIVED_COMPLETED") entries.push({ at: e.at, kind: "COMPLETED" });
        break;
      }
      case "PAYMENT":
      case "ADVANCE": // older name for the same event
        entries.push({ at: e.at, kind: "PAYMENT", amount: num(e.data.amount) });
        break;
      case "BOOKING_FEE":
        entries.push({ at: e.at, kind: "BOOKING_FEE", amount: num(e.data.amount) });
        break;
      case "PAYMENT_ADJUSTED":
        entries.push({ at: e.at, kind: "PAYMENT_ADJUSTED", amount: num(e.data.amount), note: text(e.data.note) || undefined });
        break;
      case "REFUND":
        entries.push({
          at: e.at,
          kind: "REFUND",
          amount: num(e.data.amount),
          reference: text(e.data.reference) || undefined,
          note: text(e.data.note) || undefined,
        });
        break;
      case "ESTIMATE_REVISED":
        entries.push({ at: e.at, kind: "ESTIMATE_REVISED", amount: num(e.data.to), note: text(e.data.note) || undefined });
        break;
      case "SERVICE_REQUESTED":
        entries.push({ at: e.at, kind: "SERVICE_REQUESTED", service });
        break;
      case "SERVICE_ADDED":
        entries.push({ at: e.at, kind: "SERVICE_ADDED", service });
        break;
      case "SERVICE_UPDATED":
        entries.push({ at: e.at, kind: "SERVICE_UPDATED", service, changes: parseChanges(e.data.changes) });
        break;
      case "SERVICE_REMOVED":
        entries.push({ at: e.at, kind: "SERVICE_REMOVED", service });
        break;
      case "SERVICE_CONFIRMED":
        entries.push({ at: e.at, kind: "SERVICE_CONFIRMED", service });
        break;
      case "SERVICE_DECLINED":
        entries.push({ at: e.at, kind: "SERVICE_DECLINED", service });
        break;
      case "FAMILY_COMMENT":
        entries.push({ at: e.at, kind: "FAMILY_COMMENT", note: text(e.data.text) || undefined });
        break;
      case "COORDINATOR_REPLY":
        entries.push({ at: e.at, kind: "COORDINATOR_REPLY", note: text(e.data.text) || undefined });
        break;
      case "OTHER_NEEDS_UPDATED":
        entries.push({ at: e.at, kind: "OTHER_NEEDS_UPDATED", note: text(e.data.update) || undefined });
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

function refundViews(refunds: readonly Refund[]): RefundView[] {
  return refunds.map((r) => ({ at: r.at, amount: r.amount, type: r.type, reference: r.reference }));
}

function fromBooking(booking: Booking, events: LogItem[]): TrackResult {
  const cancelled = events.filter((e) => e.type === "CANCELLED").pop();
  let timeline = timelineFromEvents(events);
  if (timeline.length === 0) {
    // Bookings made before the log existed: build a minimal timeline from the record itself.
    timeline = [{ at: booking.createdAt, kind: "RECEIVED" }];
    for (const p of booking.payments) timeline.push({ at: p.at, kind: "PAYMENT", amount: p.amount });
  }
  const status = STATUS_FROM_BOOKING[booking.status];
  const money = settlement(booking);
  return {
    bookingId: booking.bookingId,
    arrivalDate: booking.arrivalDate,
    arrivalSlot: booking.arrivalSlot,
    packageId: booking.packageId,
    addOns: booking.addOns,
    estimatedTotal: booking.estimatedTotal,
    currentEstimate: booking.currentEstimate,
    amountPaid: money.received,
    refunded: money.refunded,
    retained: money.retained,
    balance: money.balance,
    refundDue: money.refundDue,
    refunds: refundViews(booking.refunds),
    services: booking.services,
    specialRequests: booking.specialRequests,
    otherNeedsStatus: booking.otherNeedsStatus,
    coordinatorUpdate: booking.coordinatorUpdate,
    status,
    ...(status === "CANCELLED" && cancelled ? reasonFromData(cancelled.data) : {}),
    cancelRequestPending: Boolean(booking.cancelRequest),
    timeline,
  };
}

/** A removed booking is no longer in the table, so everything is rebuilt from the log. */
function fromLog(bookingId: string, events: LogItem[]): TrackResult | null {
  const created = events.find((e) => e.type === "CREATED");
  if (!created) return null;
  const removed = events.filter((e) => e.type === "REMOVED").pop();

  const estimatedTotal = num(created.data.estimatedTotal);
  const revisions = events.filter((e) => e.type === "ESTIMATE_REVISED");
  const currentEstimate = revisions.length > 0 ? num(revisions[revisions.length - 1].data.to) : estimatedTotal;

  const payments: Payment[] = events
    .filter((e) => e.type === "PAYMENT" || e.type === "PAYMENT_ADJUSTED" || e.type === "BOOKING_FEE" || e.type === "ADVANCE")
    .map((e) => ({
      amount: num(e.data.amount),
      at: e.at,
      note: text(e.data.note),
      nonRefundable: e.type === "BOOKING_FEE",
    }));
  const refunds: Refund[] = events
    .filter((e) => e.type === "REFUND")
    .map((e) => ({
      amount: num(e.data.amount),
      at: e.at,
      type: e.data.refundType === "FULL" ? "FULL" : "PARTIAL",
      reference: text(e.data.reference),
      note: text(e.data.note),
    }));
  const money = settlement({ status: "CANCELLED", currentEstimate, payments, refunds });

  const lastNeeds = events.filter((e) => e.type === "OTHER_NEEDS_UPDATED").pop();
  const needsStatus: OtherNeedsStatus = isOtherNeedsStatus(lastNeeds?.data.status) ? lastNeeds.data.status : "OPEN";
  const requestText = lastNeeds && typeof lastNeeds.data.requestText === "string" ? lastNeeds.data.requestText : null;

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
    amountPaid: money.received,
    refunded: money.refunded,
    retained: money.retained,
    balance: 0,
    refundDue: money.refundDue,
    refunds: refundViews(refunds),
    services: replayServices(events),
    specialRequests: requestText ?? text(created.data.specialRequests),
    otherNeedsStatus: needsStatus,
    coordinatorUpdate: lastNeeds ? text(lastNeeds.data.update) : "",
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
