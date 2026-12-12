import {
  LEGACY_ROOM_ADDON,
  isAddOnId,
  type AddOnId,
  type BookingStatus,
  type FamilyCancelReason,
  type Gender,
  type OtherNeedsStatus,
  type PackageId,
  type RefundType,
  type ServiceKind,
  type ServiceStatus,
  type SlotId,
  type TransportMode,
} from "./catalog";

/** A family's request to cancel, waiting for the coordinator to approve or decline it. */
export interface CancelRequest {
  reason: FamilyCancelReason;
  note: string; // only meaningful when reason is OTHER
  at: string; // ISO timestamp
}

/**
 * Money received (positive) or a correction (negative, with a note). Never edited or deleted.
 * A non-refundable payment (the booking fee) is kept on cancellation and cannot be refunded.
 */
export interface Payment {
  amount: number; // rupees
  at: string; // ISO timestamp
  note: string;
  nonRefundable: boolean;
}

/** Money paid back to the family. The reference (transaction number, UPI ID or similar) is required. */
export interface Refund {
  amount: number; // rupees, always positive
  at: string; // ISO timestamp
  type: RefundType; // FULL = everything refundable, PARTIAL = the amount entered
  reference: string;
  note: string;
}

/**
 * A seating, refreshment, stay or transport request. Nothing here carries a price:
 * the coordinator discusses it with the family and sets any charge through the estimate.
 */
export interface ServiceRequest {
  kind: ServiceKind;
  transportMode: TransportMode | null; // TRANSPORT only
  headcount: number; // people who need the service or ride
  days: number | null; // FULL_STAY only
  pickupPoint: string; // TRANSPORT: PICKUP and BOTH
  dropPoint: string; // TRANSPORT: DROP and BOTH
  preferredTime: string; // TRANSPORT: free text, optional
  status: ServiceStatus;
}

export interface Booking {
  bookingId: string; // JGS-YYYY-XXXX (partition key)
  status: BookingStatus;
  arrivalDate: string; // YYYY-MM-DD in IST (GSI partition key)
  arrivalSlot: SlotId; // (GSI sort key)
  bookerName: string;
  phone: string; // 10-digit Indian mobile
  phoneVerified: boolean; // true only when the number passed OTP verification
  email: string | null; // optional; stored for later status updates, not sent yet
  cancelRequest?: CancelRequest | null; // pending family request, if any
  deceasedName: string;
  deceasedAge: number;
  deceasedGender: Gender;
  packageId: PackageId;
  addOns: AddOnId[];
  estimatedTotal: number; // the estimate made at booking time. Never changed.
  currentEstimate: number; // the estimate now in use; the coordinator revises it after discussion
  payments: Payment[];
  refunds: Refund[];
  services: ServiceRequest[];
  specialRequests: string; // the family's own words about anything else they need
  otherNeedsStatus: OtherNeedsStatus; // coordinator's progress on the family's other needs
  coordinatorUpdate: string; // what the coordinator tells the family about those needs (shown to family)
  coordinatorNotes: string; // internal, never shown to families
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

/** Fields a coordinator may change through PATCH /api/admin/bookings/[id]. */
export interface BookingPatch {
  status?: BookingStatus;
  coordinatorNotes?: string;
  cancelRequest?: CancelRequest | null; // null clears a pending request
  currentEstimate?: number;
  payments?: Payment[];
  refunds?: Refund[];
  services?: ServiceRequest[];
  specialRequests?: string;
  otherNeedsStatus?: OtherNeedsStatus;
  coordinatorUpdate?: string;
  updatedAt: string;
}

/** Everything received, net of refunds, and what is still owed either way. */
export interface Settlement {
  received: number; // all payments, after corrections
  retained: number; // non-refundable amounts kept
  refunded: number; // paid back to the family
  netPaid: number; // received - refunded
  balance: number; // still to pay against the current estimate (0 when cancelled)
  refundDue: number; // owed back to the family and not yet refunded
}

export function sumAmounts(items: readonly { amount: number }[]): number {
  return items.reduce((sum, item) => sum + item.amount, 0);
}

/** Total received so far, counting corrections (before refunds). */
export function amountPaid(payments: readonly Payment[]): number {
  return sumAmounts(payments);
}

export function settlement(b: Pick<Booking, "status" | "currentEstimate" | "payments" | "refunds">): Settlement {
  const received = sumAmounts(b.payments);
  const retained = Math.min(received, sumAmounts(b.payments.filter((p) => p.nonRefundable)));
  const refunded = sumAmounts(b.refunds);
  const netPaid = received - refunded;
  // What could still be refunded: everything received except the non-refundable part and past refunds.
  const refundableLeft = Math.max(0, received - retained - refunded);

  if (b.status === "CANCELLED") {
    return { received, retained, refunded, netPaid, balance: 0, refundDue: refundableLeft };
  }
  return {
    received,
    retained,
    refunded,
    netPaid,
    balance: Math.max(0, b.currentEstimate - netPaid),
    refundDue: Math.min(Math.max(0, netPaid - b.currentEstimate), refundableLeft),
  };
}

/** Refund still allowed: everything received, less the non-refundable part and past refunds. */
export function refundableLeft(b: Pick<Booking, "payments" | "refunds">): number {
  const received = sumAmounts(b.payments);
  const retained = Math.min(received, sumAmounts(b.payments.filter((p) => p.nonRefundable)));
  return Math.max(0, received - retained - sumAmounts(b.refunds));
}

/** A booking as it may be stored by older versions of the app. */
export type StoredBooking = Omit<
  Booking,
  "payments" | "refunds" | "services" | "currentEstimate" | "specialRequests" | "addOns" | "otherNeedsStatus" | "coordinatorUpdate"
> & {
  addOns: string[];
  advancePaid?: number;
  payments?: (Omit<Payment, "nonRefundable"> & { nonRefundable?: boolean })[];
  refunds?: Refund[];
  services?: ServiceRequest[];
  currentEstimate?: number;
  specialRequests?: string;
  otherNeedsStatus?: OtherNeedsStatus;
  coordinatorUpdate?: string;
};

/**
 * Reads a stored booking into the current shape. Older records had one advance number and a room add-on.
 * Nothing is rewritten in storage: the change only applies when the record is read.
 */
export function normalizeBooking(raw: StoredBooking): Booking {
  const { advancePaid, ...rest } = raw;
  const addOns = raw.addOns.filter(isAddOnId);

  const payments: Payment[] = raw.payments
    ? raw.payments.map((p) => ({ ...p, nonRefundable: p.nonRefundable ?? false }))
    : advancePaid && advancePaid > 0
      ? [{ amount: advancePaid, at: raw.updatedAt, note: "Recorded before payment history", nonRefundable: false }]
      : [];

  const services: ServiceRequest[] = [...(raw.services ?? [])];
  if (raw.addOns.includes(LEGACY_ROOM_ADDON) && !services.some((s) => s.kind === "FULL_STAY")) {
    services.push({
      kind: "FULL_STAY",
      transportMode: null,
      headcount: 1,
      days: 1,
      pickupPoint: "",
      dropPoint: "",
      preferredTime: "",
      status: "REQUESTED",
    });
  }

  return {
    ...rest,
    addOns,
    payments,
    refunds: raw.refunds ?? [],
    services,
    currentEstimate: raw.currentEstimate ?? raw.estimatedTotal,
    specialRequests: raw.specialRequests ?? "",
    otherNeedsStatus: raw.otherNeedsStatus ?? "OPEN",
    coordinatorUpdate: raw.coordinatorUpdate ?? "",
  };
}

/** One field of a service request that the coordinator changed, with its old and new value. */
export interface ServiceChange {
  field: "headcount" | "days" | "mode" | "pickupPoint" | "dropPoint" | "preferredTime";
  from: string | number | null;
  to: string | number | null;
}

/** What changed between two versions of the same service request. */
export function diffService(before: ServiceRequest, after: ServiceRequest): ServiceChange[] {
  const pairs: ServiceChange[] = [
    { field: "headcount", from: before.headcount, to: after.headcount },
    { field: "days", from: before.days, to: after.days },
    { field: "mode", from: before.transportMode, to: after.transportMode },
    { field: "pickupPoint", from: before.pickupPoint || null, to: after.pickupPoint || null },
    { field: "dropPoint", from: before.dropPoint || null, to: after.dropPoint || null },
    { field: "preferredTime", from: before.preferredTime || null, to: after.preferredTime || null },
  ];
  return pairs.filter((c) => c.from !== c.to);
}

/** Reads the changes stored in a log entry (stored as JSON text). Anything unexpected is ignored. */
export function parseChanges(value: unknown): ServiceChange[] {
  if (typeof value !== "string" || !value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (c): c is ServiceChange => !!c && typeof c === "object" && typeof (c as ServiceChange).field === "string",
    );
  } catch {
    return [];
  }
}
